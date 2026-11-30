import net from 'net';
import tls from 'tls';

/**
 * Production Brevo SMTP Socket Client (Zero-dependency, pure net + tls)
 * Handles EHLO -> STARTTLS -> AUTH LOGIN -> MAIL FROM -> RCPT TO -> DATA
 */
export function sendBrevoOtpEmail({
  host = process.env.SMTP_HOST || 'smtp-relay.brevo.com',
  port = Number(process.env.SMTP_PORT) || 587,
  user = process.env.SMTP_USERNAME || 'c33031001@smtp-brevo.com',
  pass = process.env.SMTP_PASSWORD || '',
  from = process.env.SMTP_FROM_EMAIL || 'ytpr621@gmail.com',
  to,
  otpCode,
  isPasswordReset = false,
  subject = null
}) {
  return new Promise((resolve, reject) => {
    if (!to || !otpCode) {
      return reject(new Error('Recipient email and OTP code are required.'));
    }

    let socket = net.createConnection(port, host, () => {
      console.log(`[BREVO SMTP] Connected to ${host}:${port}`);
    });

    socket.setEncoding('utf8');
    socket.setTimeout(20000);

    let state = 'INIT';

    function sendCommand(cmd) {
      socket.write(cmd + '\r\n');
    }

    function onData(data) {
      const lines = data.split('\r\n').filter(Boolean);
      const lastLine = lines[lines.length - 1] || '';
      const code = parseInt(lastLine.slice(0, 3), 10);

      const isComplete = lastLine.charAt(3) === ' ' || lastLine.length === 3;
      if (!isComplete) return;

      try {
        if (state === 'INIT' && code === 220) {
          state = 'EHLO_PLAIN';
          sendCommand('EHLO localhost');
        } else if (state === 'EHLO_PLAIN' && code === 250) {
          state = 'STARTTLS';
          sendCommand('STARTTLS');
        } else if (state === 'STARTTLS' && code === 220) {
          socket.removeAllListeners('data');
          socket.removeAllListeners('error');
          socket.removeAllListeners('timeout');

          const secureSocket = tls.connect({
            socket: socket,
            host: host,
            rejectUnauthorized: false
          }, () => {
            console.log('[BREVO SMTP] STARTTLS handshake successful');
            state = 'EHLO_TLS';
            secureSocket.write('EHLO localhost\r\n');
          });

          secureSocket.setEncoding('utf8');
          secureSocket.setTimeout(20000);
          socket = secureSocket;
          socket.on('data', onData);
          socket.on('error', (err) => {
            console.error('[BREVO SMTP TLS ERROR]:', err);
            reject(err);
          });
          socket.on('timeout', () => {
            socket.destroy();
            reject(new Error('Brevo SMTP timeout'));
          });
        } else if (state === 'EHLO_TLS' && code === 250) {
          state = 'AUTH_LOGIN';
          sendCommand('AUTH LOGIN');
        } else if (state === 'AUTH_LOGIN' && code === 334) {
          state = 'AUTH_USER';
          sendCommand(Buffer.from(user).toString('base64'));
        } else if (state === 'AUTH_USER' && code === 334) {
          state = 'AUTH_PASS';
          sendCommand(Buffer.from(pass).toString('base64'));
        } else if (state === 'AUTH_PASS' && code === 235) {
          console.log('[BREVO SMTP] Authentication successful!');
          state = 'MAIL_FROM';
          sendCommand(`MAIL FROM:<${from}>`);
        } else if (state === 'MAIL_FROM' && code === 250) {
          state = 'RCPT_TO';
          sendCommand(`RCPT TO:<${to}>`);
        } else if (state === 'RCPT_TO' && code === 250) {
          state = 'DATA';
          sendCommand('DATA');
        } else if (state === 'DATA' && code === 354) {
          state = 'SENDING_CONTENT';
          const emailSubject = subject || (isPasswordReset 
            ? `Your Non Stop Music Password Reset Code: ${otpCode}`
            : `Your Non Stop Music Verification Code: ${otpCode}`);

          const emailMessage = [
            `From: "Non Stop Music" <${from}>`,
            `To: <${to}>`,
            `Subject: ${emailSubject}`,
            `MIME-Version: 1.0`,
            `Content-Type: text/html; charset=UTF-8`,
            ``,
            `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #121316; padding: 40px 20px; color: #f2f2f2;">`,
            `  <div style="max-width: 480px; margin: 0 auto; background-color: #1c1d22; border-radius: 16px; padding: 36px 32px; box-shadow: 0 16px 40px rgba(0,0,0,0.7); text-align: center; border: 1px solid rgba(255,255,255,0.08);">`,
            `    <div style="margin-bottom: 20px;">`,
            `      <span style="display: inline-block; background: #fe4559; color: #fff; font-weight: 900; font-size: 18px; padding: 6px 14px; border-radius: 99px; letter-spacing: -0.5px;">Non Stop Music</span>`,
            `    </div>`,
            `    <h2 style="color: #ffffff; margin-top: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">${isPasswordReset ? 'Reset Your Password' : 'Verify Your Email'}</h2>`,
            `    <p style="color: #cbd5e1; font-size: 14px; margin: 16px 0 24px; line-height: 1.6;">`,
            `      ${isPasswordReset ? 'We received a request to reset your password. Use the 6-digit security code below to complete the reset:' : 'Thank you for choosing Non Stop Music. Enter the 6-digit confirmation code below to verify your account:'}`,
            `    </p>`,
            `    <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; color: #94a3b8; letter-spacing: 1px; margin-bottom: 8px;">6-Digit Security Code</div>`,
            `    <div style="background-color: #141518; border: 2px solid #fe4559; border-radius: 12px; padding: 18px 24px; font-size: 36px; font-weight: 800; letter-spacing: 10px; color: #fe4559; margin: 12px 0 24px; user-select: all; text-shadow: 0 0 15px rgba(254,69,89,0.3);">`,
            `      ${otpCode}`,
            `    </div>`,
            `    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin-bottom: 24px;">`,
            `      ⏱️ This code will expire in <b>10 minutes</b>.<br/>`,
            `      🔒 For your security, never share this code with anyone.`,
            `    </p>`,
            `    <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 20px; font-size: 12px; color: #64748b;">`,
            `      Non Stop Music • Ultra-Fast 320kbps Audio Streaming`,
            `    </div>`,
            `  </div>`,
            `</div>`,
            `.`
          ].join('\r\n');

          socket.write(emailMessage + '\r\n');
        } else if (state === 'SENDING_CONTENT' && code === 250) {
          state = 'QUIT';
          sendCommand('QUIT');
          console.log(`[BREVO SMTP] Email successfully delivered to ${to}! Message ID: ${lastLine}`);
          resolve({ success: true, response: lastLine });
        } else if (code >= 400) {
          console.error(`[BREVO SMTP ERROR CODE ${code}]:`, lastLine);
          reject(new Error(`SMTP Error (${code}): ${lastLine}`));
        }
      } catch (err) {
        reject(err);
      }
    }

    socket.on('data', onData);
    socket.on('error', (err) => {
      console.error('[BREVO SMTP SOCKET ERROR]:', err);
      reject(err);
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('Brevo SMTP connection timed out'));
    });
  });
}

export default { sendBrevoOtpEmail };
