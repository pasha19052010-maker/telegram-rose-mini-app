(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d", { alpha: true });
  const phrase = "для тебя · ";
  let width = 0, height = 0, dpr = 1, frame = 0;
  let startedAt = 0;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const easeOut = (v) => 1 - Math.pow(1 - clamp(v, 0, 1), 3);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Rounded, overlapping lobes create the silhouette of a layered rose bud.
  function roseRadius(angle, layer = 0) {
    const petals = 1 + layer * 0.035;
    const broad = 0.73 + 0.16 * Math.cos(7 * angle + 0.28) +
      0.055 * Math.cos(14 * angle - 0.55);
    const softEdge = 0.025 * Math.sin(19 * angle + layer * 0.6);
    return (broad + softEdge) * petals;
  }

  function traceRose(cx, cy, radius, layer, time, scale = 1) {
    const steps = 300;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI * 2;
      const r = roseRadius(a, layer) * radius * scale;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.96;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function draw(now) {
    if (!width || !height) return;
    if (!startedAt) startedAt = now;
    const elapsed = (now - startedAt) / 1000;
    const bloom = easeOut(elapsed / 1.65);
    const breathe = 1 + Math.sin(elapsed * 1.15) * 0.012;
    const rotation = Math.sin(elapsed * 0.34) * 0.018;
    const cx = width / 2, cy = height / 2;
    const size = Math.min(width, height);
    const radius = size * 0.365;
    const fontSize = Math.max(7.1, Math.min(10.2, size * 0.0225));

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.scale(0.88 + bloom * 0.12, 0.88 + bloom * 0.12);

    // The bloom is assembled from softly offset petal layers.
    const petals = [
      { scale: 1.015, alpha: 0.12, color: "255, 112, 174" },
      { scale: 0.91, alpha: 0.10, color: "255, 154, 196" },
      { scale: 0.79, alpha: 0.08, color: "255, 190, 216" }
    ];
    petals.forEach((petal, i) => {
      ctx.save();
      ctx.translate(0, 0);
      ctx.rotate((i - 1) * 0.12 + Math.sin(elapsed * 0.5 + i) * 0.012);
      traceRose(0, 0, radius, i, elapsed, petal.scale * breathe);
      ctx.fillStyle = `rgba(${petal.color}, ${petal.alpha})`;
      ctx.fill();
      ctx.restore();
    });

    // Repeated lettering fills the actual flower silhouette, not a geometric star.
    ctx.save();
    traceRose(0, 0, radius, 0, elapsed, breathe);
    ctx.clip();
    ctx.font = `600 ${fontSize}px Arial, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const lineGap = fontSize * 1.18;
    const rowCount = Math.ceil(radius * 2 / lineGap);
    for (let row = -rowCount; row <= rowCount; row++) {
      const y = row * lineGap;
      const dy = y / (radius * 1.03);
      const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * radius * 1.02;
      const rowWave = Math.sin(elapsed * 1.25 + row * 0.22) * fontSize * 0.22;
      const offset = row % 2 ? -fontSize * 1.65 : 0;
      let x = -half - 20 + offset;
      let index = 0;
      while (x < half + 20) {
        const distance = Math.sqrt((x / radius) ** 2 + dy ** 2);
        const shimmer = Math.sin(elapsed * 1.7 - row * 0.18 + index * 0.08);
        const light = 43 + (1 - clamp(distance, 0, 1)) * 22 + shimmer * 3;
        const hue = 333 + Math.sin(row * 0.16 + index * 0.025) * 8;
        ctx.fillStyle = `hsla(${hue}, 68%, ${light}%, 0.96)`;
        ctx.fillText(phrase, x + rowWave, y + Math.sin(elapsed + index * 0.1) * 0.35);
        x += ctx.measureText(phrase).width;
        index++;
      }
    }
    ctx.restore();

    // Fine curved seams separate the overlapping petals.
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(i * 2.094 + 0.2);
      traceRose(0, 0, radius, i, elapsed, 0.98 - i * 0.085);
      ctx.strokeStyle = `rgba(255, 174, 207, ${0.17 - i * 0.025})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // A slowly drawing inner spiral gives the center a curled-petal feel.
    ctx.save();
    ctx.rotate(-0.55 + Math.sin(elapsed * 0.35) * 0.025);
    ctx.beginPath();
    const spiralProgress = clamp(elapsed / 1.9, 0, 1);
    for (let i = 0; i <= 190 * spiralProgress; i++) {
      const t = i / 190 * Math.PI * 5.2;
      const r = 1.2 + i / 190 * radius * 0.205;
      const x = Math.cos(t) * r;
      const y = Math.sin(t) * r * 0.9;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255, 204, 225, 0.78)";
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // A few restrained glints drift around the flower.
    for (let i = 0; i < 7; i++) {
      const orbit = radius * (1.12 + (i % 3) * 0.09);
      const a = elapsed * (0.12 + i * 0.008) + i * 0.897;
      const x = cx + Math.cos(a) * orbit;
      const y = cy + Math.sin(a) * orbit * 0.8;
      const pulse = 0.35 + (Math.sin(elapsed * 1.8 + i * 1.7) + 1) * 0.28;
      ctx.fillStyle = `rgba(255, 188, 216, ${pulse})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 1.35 : 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    frame = requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize, { passive: true });
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#09050a");
    window.Telegram.WebApp.setBackgroundColor("#09050a");
  }
  resize();
  frame = requestAnimationFrame(draw);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
    } else {
      frame = requestAnimationFrame(draw);
    }
  });
})();