const app = require('./server.js');
const DB = require('./db.js');

const PORT = 3458;
const BASE_URL = `http://127.0.0.1:${PORT}/api/v1/auth`;

async function runTests() {
  console.log('--- STARTING DUAL AUTH SYSTEM AUTOMATED TESTS ---');
  const server = app.listen(PORT, async () => {
    try {
      const testEmail = `testuser_${Date.now()}@example.com`;
      const testPass = 'SecurePass123!';
      const testName = 'Test User';

      // 1. Test register send OTP
      console.log('1. Testing POST /api/v1/auth/register/send-otp');
      const res1 = await fetch(`${BASE_URL}/register/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: testName,
          email: testEmail,
          password: testPass,
          password_confirmation: testPass
        })
      });
      const data1 = await res1.json();
      console.log('   Response:', res1.status, data1.message, '| debugOtp:', data1.debugOtp);
      if (res1.status !== 200) throw new Error(`Send OTP failed: ${JSON.stringify(data1)}`);

      // Retrieve the generated OTP from DB
      const pending = DB.getPendingRegistration(testEmail);
      if (!pending) throw new Error('Pending registration record not saved in DB!');
      console.log('   Verified OTP in database.json matches:', pending.code);

      // 2. Test verify OTP & user creation
      console.log('2. Testing POST /api/v1/auth/register/verify-otp');
      const res2 = await fetch(`${BASE_URL}/register/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, code: pending.code })
      });
      const data2 = await res2.json();
      console.log('   Response:', res2.status, data2.message, '| Token:', !!data2.token, '| User:', data2.user && data2.user.email);
      if (res2.status !== 200 || !data2.token) throw new Error(`Verify OTP failed: ${JSON.stringify(data2)}`);

      const sessionToken = data2.token;

      // 3. Test GET /api/v1/auth/me with Bearer token
      console.log('3. Testing GET /api/v1/auth/me');
      const res3 = await fetch(`${BASE_URL}/me`, {
        headers: { Authorization: `Bearer ${sessionToken}` }
      });
      const data3 = await res3.json();
      console.log('   Response:', res3.status, '| Current user name:', data3.user && data3.user.name);
      if (res3.status !== 200 || !data3.user || data3.user.email !== testEmail) {
        throw new Error(`Auth me failed: ${JSON.stringify(data3)}`);
      }

      // 4. Test POST /api/v1/auth/login
      console.log('4. Testing POST /api/v1/auth/login');
      const res4 = await fetch(`${BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, password: testPass, rememberMe: true })
      });
      const data4 = await res4.json();
      console.log('   Response:', res4.status, data4.message, '| New token issued:', !!data4.token);
      if (res4.status !== 200 || !data4.token) throw new Error(`Login failed: ${JSON.stringify(data4)}`);

      // 5. Test Forgot Password send OTP
      console.log('5. Testing POST /api/v1/auth/forgot-password/send-otp');
      const res5 = await fetch(`${BASE_URL}/forgot-password/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail })
      });
      const data5 = await res5.json();
      console.log('   Response:', res5.status, data5.message, '| reset debugOtp:', data5.debugOtp);
      if (res5.status !== 200) throw new Error(`Forgot send OTP failed: ${JSON.stringify(data5)}`);

      const resetEntry = DB.getPasswordReset(testEmail);
      if (!resetEntry) throw new Error('Password reset entry not found in DB!');

      // 6. Test Forgot Password Reset
      console.log('6. Testing POST /api/v1/auth/forgot-password/reset');
      const newPass = 'BrandNewPassword99!';
      const res6 = await fetch(`${BASE_URL}/forgot-password/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, code: resetEntry.code, password: newPass })
      });
      const data6 = await res6.json();
      console.log('   Response:', res6.status, data6.message);
      if (res6.status !== 200) throw new Error(`Password reset failed: ${JSON.stringify(data6)}`);

      // 7. Verify login with NEW password
      console.log('7. Testing Login with New Password');
      const res7 = await fetch(`${BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, password: newPass })
      });
      const data7 = await res7.json();
      console.log('   Response:', res7.status, 'Login successful with updated password!');
      if (res7.status !== 200) throw new Error('Login with new password failed');

      // 8. Test Logout
      console.log('8. Testing POST /api/v1/auth/logout');
      const res8 = await fetch(`${BASE_URL}/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${data7.token}`
        }
      });
      const data8 = await res8.json();
      console.log('   Response:', res8.status, data8.message);
      if (res8.status !== 200) throw new Error('Logout failed');

      console.log('\n======================================================');
      console.log('🎉 ALL 8 DUAL AUTH SYSTEM TESTS PASSED SUCCESSFULLY! 🎉');
      console.log('======================================================\n');
    } catch (err) {
      console.error('\n*** TEST FAILED ***', err);
      process.exitCode = 1;
    } finally {
      server.close();
      process.exit();
    }
  });
}

runTests();
