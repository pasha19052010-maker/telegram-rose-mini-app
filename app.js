(() => {
  const canvas = document.getElementById("rose");
  const ctx = canvas.getContext("2d", { alpha: true });
  const phrase = "для тебя · ";
  const letters = Array.from(phrase);
  let w = 0, h = 0, dpr = 1, raf = 0, started = 0, lastFrame = 0;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width; h = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // A petal is a curved 3D surface. We draw tiny letters on the surface itself,
  // not inside a pre-drawn flower silhouette.
  function buildPetals(R) {
    const rings = [
      { n: 7,  start: .025, len: .48, wide: .28, lift: .17, delay: .05 },
      { n: 9,  start: .035, len: .66, wide: .32, lift: .13, delay: .42 },
      { n: 11, start: .045, len: .82, wide: .34, lift: .09, delay: .82 },
      { n: 13, start: .055, len: .98, wide: .31, lift: .055, delay: 1.22 }
    ];
    const out = [];
    rings.forEach((ring, ri) => {
      for (let i = 0; i < ring.n; i++) {
        out.push({
          ring: ri, i, n: ring.n,
          angle: i / ring.n * Math.PI * 2 + ri * .31 + .14,
          start: ring.start * R, len: ring.len * R,
          wide: ring.wide * R, lift: ring.lift * R,
          delay: ring.delay + (i % 4) * .075
        });
      }
    });
    return out;
  }

  function surfacePoint(p, u, v, open, R, time) {
    const unfold = ease((open - p.delay) / 2.35);
    const reach = .12 + .88 * unfold;
    const fan = .12 + .88 * unfold;
    const a = p.angle + (1 - fan) * (Math.PI * .5 + p.ring * .12);
    const radial = p.start + p.len * reach * u;
    const petalWidth = p.wide * Math.pow(Math.sin(Math.PI * u), .72) * (.28 + .72 * unfold);
    const curl = (1 - u) * (1 - unfold) * .28 + Math.sin(u * Math.PI) * .12;
    const side = v * petalWidth;
    const twist = a + curl * v;
    const x = Math.cos(twist) * radial - Math.sin(twist) * side;
    const y = Math.sin(twist) * radial + Math.cos(twist) * side;
    const cup = p.lift * Math.sin(Math.PI * u) * (1 - v * v);
    const fold = .045 * R * Math.cos(v * Math.PI) * Math.sin(u * Math.PI);
    const z = cup + fold + (3 - p.ring) * .012 * R;
    return { x, y, z, unfold, a };
  }

  function project(pt, R, cx, cy) {
    const perspective = 1 + pt.z / (R * 3.8);
    return {
      x: cx + pt.x * perspective,
      y: cy + pt.y * .78 * perspective - pt.z * .34,
      z: pt.z
    };
  }

  function drawLetter(ch, x, y, size, hue, light, alpha, rotation, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.font = `700 ${size}px Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = `hsla(${hue}, 92%, ${light}%, ${alpha})`;
    if (glow > 0) {
      ctx.shadowColor = `hsla(${hue}, 100%, 65%, ${glow})`;
      ctx.shadowBlur = size * 1.7;
    }
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (!w || !h || now - lastFrame < 30) return;
    lastFrame = now;
    if (!started) started = now;
    const t = (now - started) / 1000;
    const R = Math.min(w, h) * .355;
    const cx = w / 2, cy = h / 2;
    const petals = buildPetals(R);
    ctx.clearRect(0, 0, w, h);

    const atmosphere = ctx.createRadialGradient(cx, cy, R * .04, cx, cy, R * 1.55);
    atmosphere.addColorStop(0, "rgba(113, 4, 48, .20)");
    atmosphere.addColorStop(.55, "rgba(65, 2, 29, .09)");
    atmosphere.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = atmosphere;
    ctx.fillRect(0, 0, w, h);

    const points = [];
    const stepU = .105, stepV = .29;
    petals.forEach((p, pi) => {
      for (let u = .075; u < .985; u += stepU) {
        for (let v = -.92; v <= .921; v += stepV) {
          const pt = surfacePoint(p, u, v, t, R, t);
          if (pt.unfold < .012) continue;
          const screen = project(pt, R, cx, cy);
          const edge = Math.abs(v);
          const depthLight = clamp(.52 + pt.z / (R * .38) - edge * .16, .18, .95);
          const hue = 333 + p.ring * 2.1 + Math.sin(p.i * 1.7 + u * 5) * 4;
          const charIndex = (Math.floor(u * 91) + Math.floor((v + 1) * 13) + pi * 3) % letters.length;
          const tangent = p.angle + Math.sin(u * Math.PI) * .18;
          points.push({
            x: screen.x, y: screen.y, z: pt.z,
            ch: letters[charIndex], hue,
            light: 24 + depthLight * 54,
            alpha: (.42 + depthLight * .48) * pt.unfold,
            size: clamp(R * .021 * (.82 + depthLight * .25), 3.2, 7.2),
            rotation: tangent + Math.sin(v * 2) * .08,
            glow: depthLight > .72 ? .24 : .06,
            ring: p.ring
          });
        }
      }
    });

    // Paint back folds first; the brighter front-facing lettering sits on top.
    points.sort((a, b) => a.z - b.z);
    for (const p of points) {
      drawLetter(p.ch, p.x, p.y, p.size, p.hue, p.light, p.alpha, p.rotation, p.glow);
    }

    // A tightly curled, raised centre made from the same tiny lettering.
    const centreOpen = ease((t - 1.05) / 2.2);
    if (centreOpen > 0) {
      const chars = Array.from("для тебя · ");
      for (let i = 0; i < 230; i++) {
        const q = i / 229;
        const a = q * Math.PI * 9.5 - t * .025;
        const r = R * (.012 + q * .205) * centreOpen;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * .79 - Math.sin(q * Math.PI) * R * .035;
        const pulse = .5 + .5 * Math.sin(t * 2 + i * .17);
        drawLetter(chars[i % chars.length], x, y, clamp(R * .019, 3.2, 6.5),
          333, 48 + pulse * 35, .45 + pulse * .5, a + Math.PI / 2, .3);
      }
    }

    // A few restrained glints appear only as the outer petals finish opening.
    const glints = 18;
    for (let i = 0; i < glints; i++) {
      const phase = (t - 2.9 - i * .07);
      if (phase < 0) continue;
      const a = i * 2.399;
      const r = R * (.82 + .22 * Math.sin(i * 7.1));
      const flicker = Math.max(0, Math.sin(phase * 2.4 + i));
      if (flicker < .82) continue;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .78;
      ctx.fillStyle = `rgba(255, 170, 211, ${(flicker - .82) * .65})`;
      ctx.beginPath(); ctx.arc(x, y, 1.1 + flicker, 0, Math.PI * 2); ctx.fill();
    }
  }

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { lastFrame = 0; raf = requestAnimationFrame(draw); }
  });
  if (window.Telegram?.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#050207");
    window.Telegram.WebApp.setBackgroundColor("#050207");
  }
  resize();
  raf = requestAnimationFrame(draw);
})();