/**
 * AuraMusic Winter Snow Effect
 * Lightweight canvas snow falling + snow cap SVG decorations
 */
(function() {
  function initSnowCanvas() {
    let canvas = document.getElementById('snow-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'snow-canvas';
      document.body.appendChild(canvas);
    }
    const ctx = canvas.getContext('2d');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    const flakes = [];
    const FLAKE_COUNT = Math.min(50, Math.floor(width / 10));

    for (let i = 0; i < FLAKE_COUNT; i++) {
      flakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2.5 + 1.2,
        d: Math.random() * FLAKE_COUNT,
        speed: Math.random() * 0.8 + 0.4,
        opacity: Math.random() * 0.6 + 0.25,
        swing: Math.random() * 2
      });
    }

    let angle = 0;
    function draw() {
      ctx.clearRect(0, 0, width, height);
      angle += 0.01;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2, true);
        ctx.fill();

        // Update position
        f.y += f.speed;
        f.x += Math.sin(angle + f.swing) * 0.5;

        // Wrap around
        if (f.y > height) {
          f.y = -5;
          f.x = Math.random() * width;
        }
        if (f.x > width) f.x = 0;
        if (f.x < 0) f.x = width;
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  // Inject snow caps on mini-player and top header
  function injectSnowCaps() {
    const mini = document.getElementById('mini-player-bar');
    if (mini && !mini.querySelector('.mini-snow-cap')) {
      const cap = document.createElement('div');
      cap.className = 'mini-snow-cap';
      cap.innerHTML = `
        <svg viewBox="0 0 400 14" preserveAspectRatio="none" style="width:100%; height:14px; display:block; fill:#ffffff; filter:drop-shadow(0 2px 3px rgba(0,0,0,0.4));">
          <path d="M0,0 L400,0 L400,5 Q380,13 360,6 Q340,14 320,5 Q300,12 280,6 Q260,14 240,5 Q220,13 200,6 Q180,14 160,5 Q140,13 120,6 Q100,14 80,5 Q60,13 40,6 Q20,14 0,5 Z"></path>
        </svg>
      `;
      mini.style.position = 'relative';
      mini.appendChild(cap);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initSnowCanvas();
      injectSnowCaps();
    });
  } else {
    initSnowCanvas();
    injectSnowCaps();
  }
})();
