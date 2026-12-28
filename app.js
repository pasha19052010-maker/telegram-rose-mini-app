(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d");
  const phrase = "для тебя · ";
  let width = 0, height = 0, dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function roseRadius(angle) {
    // A layered, softly scalloped rose silhouette, with a tight spiral at its center.
    const petal = Math.pow(Math.max(0, Math.cos(5 * angle + 0.35)), 2);
    const broad = 0.31 + 0.58 * petal;
    const wave = 0.055 * Math.sin(9 * angle + 0.7) + 0.025 * Math.cos(13 * angle);
    return broad + wave;
  }

  function draw() {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const cx = width / 2, cy = height / 2;
    const size = Math.min(width, height);
    const radius = size * 0.405;
    const fontSize = Math.max(7.2, Math.min(10.2, size * 0.023));
    ctx.font = `600 ${fontSize}px Arial, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    // Fill the flower with curved rows of repeated lettering, clipped to its petal outline.
    ctx.save();
    ctx.beginPath();
    const steps = 360;
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI * 2;
      const r = roseRadius(a) * radius;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();

    const lineGap = fontSize * 1.22;
    for (let y = cy - radius; y <= cy + radius; y += lineGap) {
      const dy = (y - cy) / radius;
      const half = Math.sqrt(Math.max(0, 1 - dy * dy)) * radius;
      const left = cx - half - 10;
      const right = cx + half + 10;
      const row = Math.round((y - (cy - radius)) / lineGap);
      const offset = row % 2 ? -fontSize * 1.8 : 0;
      let x = left + offset;
      let index = 0;
      while (x < right) {
        const t = (x - cx) / radius;
        const normalized = Math.min(1, Math.sqrt(t * t + dy * dy));
        const hue = 331 + Math.sin((x + y) * 0.018) * 9;
        const light = 46 + (1 - normalized) * 20 + Math.sin(row * 0.7 + index * 0.11) * 3;
        ctx.fillStyle = `hsl(${hue}, 63%, ${light}%)`;
        ctx.fillText(phrase, x, y);
        x += ctx.measureText(phrase).width;
        index++;
      }
    }
    ctx.restore();

    // Fine, understated outline to make the petal edge crisp against the dark background.
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI * 2;
      const r = roseRadius(a) * radius;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = "rgba(226, 105, 158, .24)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Small central spiral gives the bloom a recognizable rose-like heart.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = "rgba(255, 190, 218, .72)";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let i = 0; i <= 150; i++) {
      const t = i / 150 * Math.PI * 4.6;
      const r = 1.5 + i / 150 * radius * 0.17;
      const x = Math.cos(t) * r, y = Math.sin(t) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  window.addEventListener("resize", resize, { passive: true });
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#09050a");
    window.Telegram.WebApp.setBackgroundColor("#09050a");
  }
  resize();
})();