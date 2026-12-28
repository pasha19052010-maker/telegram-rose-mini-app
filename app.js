(() => {
  const canvas = document.getElementById("rose");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const phrase = "for you";
  const chars = Array.from(phrase);
  let W = 0, H = 0, DPR = 1, raf = 0, last = 0, start = 0;
  let petals = [];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const ease = v => { v = clamp(v, 0, 1); return 1 - Math.pow(1 - v, 3); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    DPR = Math.min(window.devicePixelRatio || 1, W < 700 ? 0.95 : 1.15);
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    buildFlower();
  }

  // Spiral phyllotaxis: many individually curved, overlapping petals form one
  // compact rose head instead of separate flat rings.
  function buildFlower() {
    const specs = [
      { n: 9,  base: .018, len: .255, width: .205, z: .20, delay: .10, curl: 1.22 },
      { n: 11, base: .075, len: .315, width: .225, z: .12, delay: .27, curl: 1.08 },
      { n: 13, base: .145, len: .355, width: .235, z: .035, delay: .45, curl: .94 },
      { n: 15, base: .215, len: .365, width: .220, z: -.055, delay: .63, curl: .82 },
      { n: 17, base: .270, len: .315, width: .195, z: -.12, delay: .80, curl: .72 }
    ];
    petals = [];
    let index = 0;
    specs.forEach((s, layer) => {
      for (let i = 0; i < s.n; i++) {
        const a = i * Math.PI * 2 / s.n + layer * .37 + (i % 2) * .10;
        petals.push({
          layer, index: index++, angle: a,
          base: s.base, len: s.len, width: s.width,
          z: s.z, delay: s.delay + (i / s.n) * .075,
          curl: s.curl, twist: (i % 2 ? 1 : -1) * (.12 + layer * .018)
        });
      }
    });
  }

  function surface(p, u, v, bloom, R, time) {
    const open = ease((bloom - p.delay) / 1.55);
    const spread = .16 + .84 * open;
    const length = p.len * spread;
    const base = p.base * (0.7 + .3 * open);
    const a = p.angle + p.twist * (1 - open) + Math.sin(time * .38 + p.index) * .009;
    const radial = base + length * u;
    const halfWidth = p.width * Math.pow(Math.sin(Math.PI * u), .62) * (.26 + .74 * open);
    const lateral = v * halfWidth;
    // The cross-section is a shallow bowl; its rim rolls back toward the viewer.
    const bowl = .115 * Math.sin(Math.PI * u) * (1 - v * v);
    const rim = .105 * Math.pow(Math.abs(v), 2.5) * Math.sin(Math.PI * u) * p.curl;
    const ridge = .025 * Math.cos(v * Math.PI * 1.4) * Math.sin(Math.PI * u);
    const fold = .018 * Math.sin(u * 7 + p.index * .7) * (1 - Math.abs(v));
    const x = Math.cos(a) * radial - Math.sin(a) * lateral;
    const y = Math.sin(a) * radial + Math.cos(a) * lateral;
    const z = p.z + bowl - rim + ridge + fold + .018 * Math.sin(u * Math.PI);
    return { x: x * R, y: y * R, z: z * R, open };
  }

  function project(p, R, cx, cy, yaw, pitch) {
    const x = p.x * Math.cos(yaw) - p.y * Math.sin(yaw);
    const y0 = p.x * Math.sin(yaw) + p.y * Math.cos(yaw);
    const y = y0 * Math.cos(pitch) - p.z * Math.sin(pitch);
    const z = y0 * Math.sin(pitch) + p.z * Math.cos(pitch);
    const k = 1.0 + z / (R * 4.8);
    return { x: cx + x * k, y: cy + y * k, z, k };
  }

  function drawGlyph(m) {
    // Undo the local transform instead of save()/restore() for every character.
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);
    ctx.font = '700 ' + m.size + 'px ui-monospace, "Courier New", monospace';
    ctx.fillStyle = 'hsla(' + m.hue + ', 78%, ' + m.light + '%, ' + m.alpha + ')';
    ctx.shadowBlur = 0;
    ctx.fillText(m.ch, 0, 0);
    ctx.rotate(-m.rot);
    ctx.translate(-m.x, -m.y);
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const frameInterval = W < 700 ? 45 : 33;
    if (!W || !H || now - last < frameInterval) return;
    last = now;
    if (!start) start = now;
    const t = (now - start) / 1000;
    const R = Math.min(W, H) * .405;
    const cx = W * .5, cy = H * .49;
    const bloom = Math.max(0, t - .18);
    const yaw = Math.sin(t * .20) * .075 + t * .025;
    const pitch = -.16 + Math.sin(t * .16) * .012;
    const breathe = 1 + Math.sin(t * 1.15) * .012;
    ctx.clearRect(0, 0, W, H);

    const aura = ctx.createRadialGradient(cx, cy, R * .04, cx, cy, R * 1.2);
    aura.addColorStop(0, "rgba(154, 8, 66, .18)");
    aura.addColorStop(.48, "rgba(99, 4, 42, .085)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    const marks = [];
    petals.forEach((p) => {
      const opened = ease((bloom - p.delay) / 1.55);
      if (opened < .012) return;
      const mobile = W < 700;
      const rows = mobile ? 5 : 8, cols = mobile ? 8 : 13;
      for (let ri = 0; ri < rows; ri++) {
        const u = .08 + ri * (mobile ? .18 : .115);
        for (let ci = 0; ci < cols; ci++) {
          const v = mobile ? -.84 + ci * .24 : -.90 + ci * .15;
          const pt = surface(p, u, v, bloom, R * breathe, t);
          const s = project(pt, R, cx, cy, yaw, pitch);
          const edge = Math.abs(v);
          const front = clamp(.58 + s.z / (R * .34) - edge * .20, .12, 1);
          const shade = clamp(.35 + front * .63 + (p.layer * -.025), .18, 1);
          const rowText = (ri * 2 + p.index * 3 + ci) % chars.length;
          const ch = chars[rowText];
          const tangent = p.angle + yaw + Math.atan2(.15 * Math.cos(u * Math.PI), 1);
          const depthScale = clamp(s.k, .78, 1.15);
          marks.push({
            x: s.x, y: s.y, z: s.z,
            ch, rot: tangent + v * .075,
            size: clamp(R * .023 * depthScale, 3.2, 8.1),
            hue: 337 - p.layer * 1.4,
            light: 36 + shade * 48,
            alpha: opened * (.52 + front * .43),
            glow: front > .76 && W >= 700 ? .10 : 0
          });
        }
      }
    });

    // Tight, curled inner petals: this is the spiral heart, not a floating ring.
    const heart = ease((bloom - .22) / 1.15);
    for (let i = 0; i < 11; i++) {
      const a0 = i / 11 * Math.PI * 2 + t * .045;
      const radius = R * (.018 + (i / 15) * .125) * heart;
      const petalLen = R * (.095 + .025 * Math.sin(i * 2.1));
      for (let j = 0; j < 5; j++) {
        const u = .18 + j * .15;
        const a = a0 + u * 1.45;
        const r = radius + petalLen * u;
        const z = R * (.18 + .045 * Math.sin(u * Math.PI * 2 + i));
        const s = project({ x: Math.cos(a) * r, y: Math.sin(a) * r, z }, R, cx, cy, yaw, pitch);
        const pulse = .5 + .5 * Math.sin(t * 1.3 + i * .7 + j);
        marks.push({
          x: s.x, y: s.y, z: s.z + R * .08,
          ch: chars[(i + j * 3) % chars.length],
          rot: a + Math.PI / 2, size: clamp(R * .022, 3.1, 7.3),
          hue: 338, light: 48 + pulse * 35,
          alpha: heart * (.66 + pulse * .28), glow: W >= 700 ? .12 : 0
        });
      }
    }

    // Depth ordering makes rear petals disappear behind the nearer petal surfaces.
    marks.sort((a, b) => a.z - b.z);
    for (const m of marks) drawGlyph(m);

    // Opening is staged: a compact bud first, then the outer petals unfurl.
    const gather = 1 - ease((bloom - 2.15) / .7);
    if (gather > .01) {
      for (let i = 0; i < 42; i++) {
        const a = i * 2.399 + t * .16;
        const orbit = R * (.34 + (i % 6) * .105) * gather;
        const x = cx + Math.cos(a) * orbit;
        const y = cy + Math.sin(a) * orbit * .72;
        drawGlyph({
          x, y, rot: a, ch: chars[i % chars.length],
          size: 4.2, hue: 337, light: 74,
          alpha: gather * .48, glow: .12
        });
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