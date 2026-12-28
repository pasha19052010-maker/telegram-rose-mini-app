(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d", { alpha: true });
  const phrase = Array.from("для тебя  ");
  let width = 0, height = 0, dpr = 1, raf = 0, start = 0, last = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = r.width; height = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Each petal is a real curved surface in 3D space. Text is sampled across
  // that surface in rows, so the lettering follows the folds of the flower.
  function makePetals(R) {
    const layers = [
      { count: 5, radius: .025, length: .43, span: .40, lift: .22, tilt: -.10, delay: .10 },
      { count: 7, radius: .10, length: .57, span: .39, lift: .17, tilt: -.02, delay: .40 },
      { count: 9, radius: .20, length: .67, span: .34, lift: .12, tilt: .07, delay: .72 },
      { count: 11, radius: .28, length: .70, span: .30, lift: .08, tilt: .13, delay: 1.02 }
    ];
    const petals = [];
    layers.forEach((layer, li) => {
      for (let i = 0; i < layer.count; i++) {
        petals.push({
          layer: li, index: i, count: layer.count,
          angle: i * Math.PI * 2 / layer.count + li * .29 + .12,
          radius: layer.radius * R, length: layer.length * R,
          span: layer.span * R, lift: layer.lift * R,
          tilt: layer.tilt, delay: layer.delay + (i % 3) * .055
        });
      }
    });
    return petals;
  }

  function petalPoint(p, u, v, opening, R, spin) {
    const open = smooth((opening - p.delay) / 1.9);
    const reach = .12 + .88 * open;
    const angle = p.angle + spin + (1 - open) * (p.layer % 2 ? -.20 : .20);
    const along = p.radius + p.length * reach * u;
    const widthAt = p.span * Math.pow(Math.sin(Math.PI * u), .72) * (.16 + .84 * open);
    const side = v * widthAt;
    const twist = angle + v * (.12 + .12 * (1 - u));
    const x = Math.cos(twist) * along - Math.sin(twist) * side;
    const y = Math.sin(twist) * along + Math.cos(twist) * side;
    const cup = p.lift * Math.sin(Math.PI * u) * (1 - v * v);
    const rim = Math.pow(Math.abs(v), 2.2) * Math.sin(Math.PI * u) * R * .10;
    const curl = Math.sin(u * Math.PI * 1.2 + p.tilt) * R * .035;
    const z = cup - rim + curl + (3 - p.layer) * R * .018;
    return { x, y, z, open, angle };
  }

  function project(pt, R, cx, cy, rot) {
    const x = pt.x * Math.cos(rot) - pt.y * Math.sin(rot);
    const y = pt.x * Math.sin(rot) + pt.y * Math.cos(rot);
    const perspective = 1 + pt.z / (R * 4.5);
    return {
      x: cx + x * perspective,
      y: cy + y * .76 * perspective - pt.z * .23,
      z: pt.z
    };
  }

  function glyph(ch, x, y, size, hue, light, alpha, rotation, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.font = `700 ${size}px ui-monospace, "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = `hsla(${hue}, 96%, ${light}%, ${alpha})`;
    if (glow > .1) {
      ctx.shadowColor = `hsla(${hue}, 100%, 68%, ${glow})`;
      ctx.shadowBlur = size * 1.25;
    }
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (!width || !height || now - last < 33) return;
    last = now;
    if (!start) start = now;
    const t = (now - start) / 1000;
    const R = Math.min(width, height) * .37;
    const cx = width / 2, cy = height / 2;
    const opening = Math.max(0, t - .12);
    const spin = Math.sin(t * .12) * .035;
    ctx.clearRect(0, 0, width, height);

    const haze = ctx.createRadialGradient(cx, cy, R * .05, cx, cy, R * 1.35);
    haze.addColorStop(0, "rgba(160, 9, 76, .17)");
    haze.addColorStop(.55, "rgba(91, 4, 43, .075)");
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);

    const petals = makePetals(R);
    const marks = [];
    petals.forEach((p, pi) => {
      const open = smooth((opening - p.delay) / 1.9);
      if (open < .015) return;
      const rows = 10;
      for (let ri = 0; ri < rows; ri++) {
        const u = .055 + ri * .088;
        const columns = 15;
        for (let ci = 0; ci < columns; ci++) {
          const v = -.94 + ci * .134;
          const pt = petalPoint(p, u, v, opening, R, spin);
          const s = project(pt, R, cx, cy, -.12);
          const edge = Math.abs(v);
          const facing = clamp(.60 + pt.z / (R * .40) - edge * .24 + Math.sin(u * 5 + p.index) * .05, .12, 1);
          const ch = phrase[(ci + ri * 3 + pi * 5) % phrase.length];
          const hue = 330 + p.layer * 2 + Math.sin(pi * 1.7 + u * 4) * 4;
          const alpha = open * (.43 + facing * .55);
          const size = clamp(R * (.022 + facing * .002), 3.1, 7.1);
          const tangent = p.angle + spin + Math.sin(u * Math.PI) * .13;
          marks.push({
            x: s.x, y: s.y, z: s.z, ch, hue,
            light: 37 + facing * 48, alpha, size,
            rotation: tangent + .02 * Math.sin(v * 4),
            glow: facing > .72 ? .24 : .07
          });
        }
      }
    });

    // A dense curled text core gives the centre its layered rose-bud shape.
    const core = smooth((opening - .48) / 1.45);
    for (let i = 0; i < 170; i++) {
      const q = i / 169;
      const a = q * Math.PI * 11.5 - spin * 2;
      const r = R * (.012 + q * .205) * core;
      const z = R * (.10 + .08 * Math.sin(q * Math.PI * 5));
      const s = project({ x: Math.cos(a) * r, y: Math.sin(a) * r, z }, R, cx, cy, -.12);
      const pulse = .5 + .5 * Math.sin(t * 1.7 + i * .13);
      marks.push({
        x: s.x, y: s.y, z: s.z + .08 * R, ch: phrase[i % phrase.length],
        hue: 333, light: 43 + pulse * 42, alpha: core * (.55 + pulse * .4),
        size: clamp(R * .022, 3.2, 6.6), rotation: a + Math.PI / 2, glow: .28
      });
    }

    marks.sort((a, b) => a.z - b.z);
    for (const m of marks) glyph(m.ch, m.x, m.y, m.size, m.hue, m.light, m.alpha, m.rotation, m.glow);

    // A brief cloud of letters gathers into the flower before the petals open.
    const gather = 1 - smooth((opening - 2.65) / .65);
    if (gather > .01) {
      for (let i = 0; i < 58; i++) {
        const a = i * 2.399 + t * .12;
        const r = R * (.30 + (i % 7) * .12) * gather;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * .76;
        glyph(phrase[i % phrase.length], x, y, 4.2, 332, 68, gather * .55, a, .18);
      }
    }
  }

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { last = 0; raf = requestAnimationFrame(draw); }
  });
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#050207");
    window.Telegram.WebApp.setBackgroundColor("#050207");
  }
  resize();
  raf = requestAnimationFrame(draw);
})();