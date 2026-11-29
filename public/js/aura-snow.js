/**
 * AuraMusic Winter Snow Effect
 * High-performance, GPU-friendly snow canvas with touch-aware throttling
 */
(function() {
  function initSnowCanvas() {
    let canvas = document.getElementById('snow-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'snow-canvas';
      document.body.appendChild(canvas);
    }
    const ctx = canvas.getContext('2d', { alpha: true });
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }, { passive: true });

    // Lightweight particle set (18 flakes max) for 60-120fps smooth performance
    const FLAKE_COUNT = Math.min(18, Math.max(10, Math.floor(width / 24)));
    const flakes = [];

    for (let i = 0; i < FLAKE_COUNT; i++) {
      flakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2 + 1,
        speed: Math.random() * 0.7 + 0.35,
        opacity: Math.random() * 0.5 + 0.2,
        swing: Math.random() * 2
      });
    }

    // Scroll throttle: pause snow rendering while actively scrolling to guarantee instant touch response
    let isScrolling = false;
    let scrollTimer = null;
    window.addEventListener('scroll', () => {
      isScrolling = true;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => { isScrolling = false; }, 120);
    }, { passive: true });

    let angle = 0;
    function draw() {
      if (!isScrolling && document.visibilityState !== 'hidden') {
        ctx.clearRect(0, 0, width, height);
        angle += 0.01;

        // Batched path for single GPU draw call
        ctx.beginPath();
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          ctx.moveTo(f.x + f.r, f.y);
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2, true);

          f.y += f.speed;
          f.x += Math.sin(angle + f.swing) * 0.35;

          if (f.y > height) {
            f.y = -4;
            f.x = Math.random() * width;
          }
          if (f.x > width) f.x = 0;
          if (f.x < 0) f.x = width;
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  // Inject snow caps on mini-player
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
    }, { passive: true });
  } else {
    initSnowCanvas();
    injectSnowCaps();
  }
})();
