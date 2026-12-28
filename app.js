(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d", { alpha: true });
  const phrase = "для тебя · ";
  let width = 0, height = 0, dpr = 1, raf = 0, start = 0;

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (v) => {
    v = clamp(v);
    return v * v * (3 - 2 * v);
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // One curved, cupped petal. The lettering is clipped to this exact shape.
  function petalPath(length, halfWidth) {
    const w = halfWidth, l = length;
    ctx.beginPath();
    ctx.moveTo(-w * 0.10, 0);
    ctx.bezierCurveTo(-w * 0.78, -l * 0.17, -w * 0.61, -l * 0.76, -w * 0.07, -l);
    ctx.bezierCurveTo(w * 0.31, -l * 1.035, w * 0.72, -l * 0.48, w * 0.12, 0);
    ctx.quadraticCurveTo(0, l * 0.055, -w * 0.10, 0);
    ctx.closePath();
  }

  function drawPetal(spec, index, elapsed, fontSize) {
    const { angle, ring, count, length, width: petalWidth, base, delay, shade } = spec;
    const open = smooth((elapsed - delay) / 1.75);
    if (open <= 0.001) return;

    // Petals begin folded together, then fan out into their final positions.
    const spread = 0.12 + open * 0.88;
    const turn = angle * spread;
    const grow = 0.12 + open * 0.88;
    const len = length * grow;
    const half = petalWidth * grow;
    const breathing = 1 + Math.sin(elapsed * 1.05 + index * 0.7) * 0.008;
    const bx = Math.cos(turn) * base * open;
    const by = Math.sin(turn) * base * open;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(turn + Math.PI / 2 + (1 - open) * (angle * 0.3));
    ctx.scale(breathing, 1);

    // Soft shadow underneath each overlapping layer gives the flower depth.
    petalPath(len, half);
    ctx.shadowColor = "rgba(244, 35, 112, 0.22)";
    ctx.shadowBlur = 7;
    const gradient = ctx.createLinearGradient(-half, -len, half, 0);
    gradient.addColorStop(0, `rgba(65, 5, 30, ${0.48 + shade * 0.08})`);
    gradient.addColorStop(0.48, `rgba(155, 18, 69, ${0.28 + shade * 0.08})`);
    gradient.addColorStop(1, "rgba(35, 3, 19, 0.72)");
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Fine rows of words follow the curved body of each individual petal.
    ctx.save();
    petalPath(len, half);
    ctx.clip();
    ctx.font = `600 ${fontSize}px Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const step = fontSize * 1.08;
    let row = 0;
    for (let y = -len * 0.94; y < -len * 0.035; y += step) {
      const t = clamp((-y / len), 0, 1);
      const belly = Math.pow(Math.sin(Math.PI * t), 0.72);
      const span = half * 0.72 * belly;
      const curve = Math.sin(t * Math.PI) * half * 0.09;
      const n = Math.max(1, Math.floor((span * 2) / (fontSize * 2.9)));
      for (let j = 0; j <= n; j++) {
        const x = -span + (2 * span * j) / Math.max(1, n);
        const edge = Math.abs(x) / Math.max(1, span);
        const glow = 1 - edge * 0.42;
        const flicker = Math.sin(elapsed * 1.3 + row * 0.8 + j * 0.61) * 2;
        const light = 54 + glow * 17 + flicker;
        const hue = 332 + Math.sin(ring * 1.8 + j * 0.3) * 7;
        ctx.fillStyle = `hsla(${hue}, 76%, ${light}%, ${0.76 + open * 0.2})`;
        ctx.fillText(phrase, x + curve * (j / Math.max(1, n) - 0.5), y, fontSize * 5.2);
      }
      row++;
    }

    // A faint luminous rim catches the edge of the petal.
    petalPath(len, half);
    ctx.strokeStyle = `rgba(255, 156, 198, ${0.16 + open * 0.15})`;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function makePetals(radius) {
    const specs = [];
    const rings = [
      { count: 10, base: radius * 0.025, length: radius * 0.94, width: radius * 0.43, delay: 0.00, shade: 0.0 },
      { count: 9,  base: radius * 0.015, length: radius * 0.73, width: radius * 0.37, delay: 0.28, shade: 0.5 },
      { count: 8,  base: radius * 0.008, length: radius * 0.53, width: radius * 0.31, delay: 0.55, shade: 1.0 },
      { count: 7,  base: 0,              length: radius * 0.34, width: radius * 0.245,delay: 0.82, shade: 1.5 }
    ];
    let id = 0;
    rings.forEach((ring, ringIndex) => {
      for (let i = 0; i < ring.count; i++) {
        // Each inner ring is offset so the seams never line up like a wheel.
        const angle = (i / ring.count) * Math.PI * 2 + ringIndex * 0.37 + 0.12;
        specs.push({
          angle, ring: ringIndex, count: ring.count,
          length: ring.length, width: ring.width, base: ring.base,
          delay: ring.delay + (i % 3) * 0.055,
          shade: ring.shade, id: id++
        });
      }
    });
    return specs;
  }

  function draw(now) {
    if (!width || !height) return;
    if (!start) start = now;
    const elapsed = (now - start) / 1000;
    const cx = width / 2;
    const cy = height / 2;
    const size = Math.min(width, height);
    const radius = size * 0.34;
    const fontSize = clamp(size * 0.0205, 6.8, 9.2);
    const petals = makePetals(radius);

    ctx.clearRect(0, 0, width, height);

    // Deep, subtle rose-colored atmosphere behind the bloom.
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * 1.45);
    halo.addColorStop(0, "rgba(115, 9, 49, 0.15)");
    halo.addColorStop(0.62, "rgba(70, 5, 31, 0.075)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(elapsed * 0.22) * 0.008);

    // Draw the outside first; the smaller inner petals naturally overlap it.
    petals.sort((a, b) => b.ring - a.ring);
    petals.forEach((petal) => drawPetal(petal, petal.id, elapsed, fontSize));

    // The heart is a tight spiral of curled, text-covered strokes.
    const heartOpen = smooth((elapsed - 0.72) / 1.8);
    ctx.save();
    ctx.rotate(-0.48 + Math.sin(elapsed * 0.28) * 0.018);
    ctx.scale(0.2 + heartOpen * 0.8, 0.2 + heartOpen * 0.8);
    ctx.beginPath();
    const turns = 5.8 * Math.PI;
    for (let i = 0; i <= 260; i++) {
      const t = i / 260;
      const a = t * turns;
      const r = radius * (0.018 + t * 0.19);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.86;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255, 177, 211, 0.88)";
    ctx.lineWidth = fontSize * 0.95;
    ctx.shadowColor = "rgba(255, 47, 130, 0.42)";
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();

    // Dark curved folds between petals make the layered structure readable.
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2 + 0.18;
      const reach = radius * (0.48 + 0.13 * Math.sin(i * 2.1));
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.12, Math.sin(a) * radius * 0.12);
      ctx.quadraticCurveTo(
        Math.cos(a + 0.22) * reach * 0.62,
        Math.sin(a + 0.22) * reach * 0.62,
        Math.cos(a + 0.08) * reach,
        Math.sin(a + 0.08) * reach
      );
      ctx.strokeStyle = "rgba(15, 0, 8, 0.34)";
      ctx.stroke();
    }
    ctx.restore();

    // The final open flower gently breathes; it does not spin or wobble.
    raf = requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize, { passive: true });
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#09050a");
    window.Telegram.WebApp.setBackgroundColor("#09050a");
  }
  resize();
  raf = requestAnimationFrame(draw);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else raf = requestAnimationFrame(draw);
  });
})();