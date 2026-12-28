(() => {
  "use strict";

  const canvas = document.getElementById("rose");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const glowCanvas = document.createElement("canvas");
  const glowCtx = glowCanvas.getContext("2d", { alpha: true });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const easeOut = v => 1 - Math.pow(1 - clamp(v, 0, 1), 3);
  const fract = v => v - Math.floor(v);

  const phrase = "for you";
  const chars = Array.from(phrase);
  const TAU = Math.PI * 2;
  const LAYERS = [
    // Inner spiral core, then five overlapping rose tiers (53 petals total).
    { k: 5,  length: 0.42, width: 0.43, tilt: 0.10, curl: 1.48, radial: 0.012, phase: 0.00, wrap: 1.62 },
    { k: 7,  length: 0.58, width: 0.55, tilt: 0.32, curl: 1.12, radial: 0.060, phase: 0.39, wrap: 1.12 },
    { k: 8,  length: 0.72, width: 0.68, tilt: 0.54, curl: 0.90, radial: 0.140, phase: 0.18, wrap: 0.78 },
    { k: 10, length: 0.84, width: 0.76, tilt: 0.78, curl: 0.72, radial: 0.240, phase: 0.34, wrap: 0.54 },
    { k: 11, length: 0.90, width: 0.82, tilt: 0.96, curl: 0.60, radial: 0.360, phase: 0.14, wrap: 0.36 },
    { k: 12, length: 0.94, width: 0.86, tilt: 1.12, curl: 0.52, radial: 0.480, phase: 0.29, wrap: 0.24 }
  ];

  const paletteStops = [
    [0.00, [54, 4, 22]],
    [0.28, [142, 10, 58]],
    [0.58, [230, 32, 118]],
    [0.82, [255, 132, 190]],
    [1.00, [255, 246, 250]]
  ];
  const LUT = new Array(256);
  function buildPalette() {
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let a = paletteStops[0], b = paletteStops[paletteStops.length - 1];
      for (let s = 0; s < paletteStops.length - 1; s++) {
        if (t >= paletteStops[s][0] && t <= paletteStops[s + 1][0]) {
          a = paletteStops[s];
          b = paletteStops[s + 1];
          break;
        }
      }
      const q = (t - a[0]) / Math.max(0.0001, b[0] - a[0]);
      const rgb = a[1].map((v, n) => Math.round(mix(v, b[1][n], q)));
      LUT[i] = "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")";
    }
  }
  buildPalette();

  function hash2D(x, y) {
    let n = Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return fract(((n ^ (n >>> 16)) >>> 0) / 4294967296);
  }

  let W = 0, H = 0, DPR = 1, scale = 1;
  let cellW = 5, cellH = 7, fontSize = 7;
  let cols = 0, rows = 0, total = 0;
  let zbuf, occBuf, shadeBuf, charBuf, alphaBuf;
  let petals = [];
  let startTime = performance.now();
  let elapsed = 0, lastFrame = 0, lastRenderAt = 0, raf = 0;
  let paused = false, hidden = false;
  let userYaw = 0, userPitch = 0, yawVelocity = 0;
  let pitch = 0.24, zoom = 1;
  let drag = null, lastPointerAt = 0;
  let cycleNumber = -1, scatteredCycle = -1, scatterOrigin = 9.2;
  let forceScatter = false, fps = 0, fpsFrames = 0, fpsAt = 0;

  const MAX_PARTICLES = 12000;
  const particles = {
    x: new Float32Array(MAX_PARTICLES),
    y: new Float32Array(MAX_PARTICLES),
    vx: new Float32Array(MAX_PARTICLES),
    vy: new Float32Array(MAX_PARTICLES),
    phase: new Float32Array(MAX_PARTICLES),
    delay: new Float32Array(MAX_PARTICLES),
    life: new Float32Array(MAX_PARTICLES),
    maxLife: new Float32Array(MAX_PARTICLES),
    char: new Uint16Array(MAX_PARTICLES),
    shade: new Uint8Array(MAX_PARTICLES)
  };
  let particleCount = 0;

  function buildFlower() {
    petals = [];
    let index = 0;
    for (let layer = 0; layer < LAYERS.length; layer++) {
      const spec = LAYERS[layer];
      for (let i = 0; i < spec.k; i++) {
        const step = TAU * i / spec.k;
        // A small alternating phase offset prevents stamped, spoke-like rings.
        const organic = Math.sin(i * 2.399 + layer * 1.71) * 0.035;
        petals.push({
          index: index++,
          layer,
          angle: step + spec.phase + layer * 0.11 + organic,
          length: spec.length * (0.96 + 0.06 * Math.sin(i * 1.73 + layer)),
          width: spec.width * (0.94 + 0.08 * Math.cos(i * 2.17 + layer * 0.7)),
          tilt: spec.tilt,
          curl: spec.curl,
          radial: spec.radial + (i % 2 ? 0.012 : -0.006),
          phase: spec.phase,
          wrap: spec.wrap,
          curve: Math.sin(i * 1.91 + layer * 2.17) * 0.20 + Math.cos(i * 0.83 - layer) * 0.055
        });
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    const mobile = W < 700;
    DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.7);
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    fontSize = clamp(Math.min(W, H) * (mobile ? 0.022 : 0.021), 6.4, 10.2);
    cellW = fontSize * 0.62;
    cellH = fontSize * 1.04;
    cols = Math.max(1, Math.floor(W / cellW));
    rows = Math.max(1, Math.floor(H / cellH));
    total = cols * rows;
    zbuf = new Float32Array(total);
    occBuf = new Uint8Array(total);
    shadeBuf = new Uint8Array(total);
    charBuf = new Uint16Array(total);
    alphaBuf = new Float32Array(total);

    glowCanvas.width = Math.max(1, Math.floor(W * 0.5));
    glowCanvas.height = Math.max(1, Math.floor(H * 0.5));
    glowCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    buildFlower();
  }

  // Petal mesh in the flower's FRONT plane: angle rotates around the
  // viewing axis, not around the vertical axis. This is the key orientation
  // correction: the old mapping put the bloom edge-on, so it read as a disk.
  function petalPoint(p, u, v, bloom, time, yaw, camPitch, size) {
    const layerLag = p.layer * 0.075;
    const layerBloom = easeOut((bloom - layerLag) / Math.max(0.25, 1 - layerLag * 0.16));
    const breath = Math.sin(time * 1.35 + p.layer * 0.63 + p.index * 0.09) * 0.012 * layerBloom;
    const tilt = mix(0.035, p.tilt, layerBloom) + breath;
    const curl = p.curl * layerBloom;

    const vc = v * 2 - 1;
    // Each petal narrows at its attachment, broadens into a shoulder,
    // then closes into a rounded tip. The old almost-constant width merged
    // every tier into one featureless ball.
    const baseOpen = smooth(u / 0.16);
    const ovalProfile = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.86))), 0.72);
    const shoulder = 0.86 + 0.14 * Math.sin(Math.PI * u);
    const halfWidth = baseOpen * ovalProfile * shoulder * p.width * 0.33;
    const cup = 1 - vc * vc;
    const cupDepth = cup * (0.105 + 0.11 * u);
    const lipT = smooth((u - 0.66) / 0.34);
    const lipRipple = Math.sin(vc * Math.PI * 2.2 + p.index * 1.37) * 0.018 * lipT;
    const edgeRoll = Math.pow(Math.abs(vc), 2.1) * (0.035 + 0.045 * curl) * smooth((u - 0.50) / 0.50);
    const centralRidge = 0.018 * Math.cos(vc * Math.PI) * Math.sin(Math.PI * u);
    const asymmetry = Math.sin(u * 5.2 + p.index * 0.71) * 0.012 * Math.abs(vc);

    // The inner five petals spiral tightly; outer tiers overlap in a broad rosette.
    const spiralTurn = p.wrap * (1 - u) * (0.72 + 0.28 * Math.sin(Math.PI * u));
    const sweep = p.curve * Math.sin(Math.PI * u) * (0.35 + 0.65 * u);
    const phi = p.angle + yaw + spiralTurn + sweep;
    const radial = p.radial + u * p.length + Math.sin(Math.PI * u) * p.curve * 0.035;
    const across = vc * halfWidth + lipRipple * 0.18;

    // Local XY is the visible flower face. Z carries the cup, folded lip,
    // and tier depth, so the z-buffer can correctly hide rear petals.
    const wx = Math.sin(phi) * radial + Math.cos(phi) * across;
    const faceY = Math.cos(phi) * radial - Math.sin(phi) * across;
    const depth = p.layer * 0.052
      + Math.sin(tilt + curl * Math.pow(u, 1.42)) * u * p.length * 0.24
      - cupDepth * 0.34
      + edgeRoll
      + lipRipple * 0.20
      + centralRidge * 0.25
      + asymmetry;

    const py = faceY * Math.cos(camPitch) - depth * Math.sin(camPitch);
    const pz = faceY * Math.sin(camPitch) + depth * Math.cos(camPitch);
    const perspective = 4.8 / Math.max(2.2, 4.8 - pz);
    return {
      x: W * 0.5 + wx * size * perspective,
      y: H * 0.53 - py * size * perspective,
      z: pz,
      wx, wy: py, wz: pz
    };
  }

  function surfaceNormal(p, u, v, bloom, time, yaw, camPitch, size, center) {
    const eps = 0.012;
    const pu = petalPoint(p, Math.min(0.995, u + eps), v, bloom, time, yaw, camPitch, size);
    const pv = petalPoint(p, u, Math.min(0.995, v + eps), bloom, time, yaw, camPitch, size);
    let ax = pu.wx - center.wx, ay = pu.wy - center.wy, az = pu.wz - center.wz;
    let bx = pv.wx - center.wx, by = pv.wy - center.wy, bz = pv.wz - center.wz;
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    return [nx, ny, nz];
  }

  function shadeSurface(n, depth, u, v) {
    const lx = -0.48, ly = -0.62, lz = 0.62;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    const dot = (n[0] * lx + n[1] * ly + n[2] * lz) / ll;
    // Two-sided light keeps front-facing petals bright regardless of mesh winding.
    const diffuse = Math.abs(dot);
    const rim = Math.pow(1 - Math.abs(n[2]), 2.0) * 0.48;
    const hx = lx / ll, hy = (ly / ll) + 0.18, hz = (lz / ll) + 1;
    const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
    const spec = Math.pow(Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hl), 12) * 0.36;
    const centerRidge = 0.12 * Math.sin(Math.PI * u) * (1 - Math.abs(2 * v - 1) * 0.55);
    const edgeFold = 0.16 * Math.pow(Math.abs(2 * v - 1), 3.2);
    const depthBias = clamp(depth * 0.045, -0.08, 0.10);
    return Math.round(clamp(0.30 + 0.58 * diffuse + rim + spec + centerRidge - edgeFold + depthBias, 0, 1) * 255);
  }

  // Rasterize each curved petal mesh into the character-cell grid.
  // This fills triangles continuously and interpolates UV coordinates, instead
  // of stamping isolated sample points into a screen-space blob.
  function rasterizePetalTriangle(p, a, b, c, bloom, time, yaw, camPitch, size, layerBloom) {
    const ax = a.x / cellW, ay = a.y / cellH;
    const bx = b.x / cellW, by = b.y / cellH;
    const cx = c.x / cellW, cy = c.y / cellH;
    const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denom) < 1e-7) return;

    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(cols - 1, Math.ceil(Math.max(ax, bx, cx)) - 1);
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(rows - 1, Math.ceil(Math.max(ay, by, cy)) - 1);
    if (minX > maxX || minY > maxY) return;

    for (let gy = minY; gy <= maxY; gy++) {
      const py = gy + 0.5;
      for (let gx = minX; gx <= maxX; gx++) {
        const px = gx + 0.5;
        const wa = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom;
        const wb = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom;
        const wc = 1 - wa - wb;
        if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;

        const depth = wa * a.z + wb * b.z + wc * c.z;
        const idx = gy * cols + gx;
        if (depth <= zbuf[idx]) continue;

        const u = clamp(wa * a.u + wb * b.u + wc * c.u, 0, 1);
        const v = clamp(wa * a.v + wb * b.v + wc * c.v, 0, 1);
        const point = petalPoint(p, u, v, bloom, time, yaw, camPitch, size);
        const normal = surfaceNormal(p, u, v, bloom, time, yaw, camPitch, size, point);
        const shade = shadeSurface(normal, depth, u, v);

        zbuf[idx] = depth;
        occBuf[idx] = 1;
        shadeBuf[idx] = shade;
        // Repeat "for you" along the petal surface, following its own UV axes.
        const along = Math.floor(u * 34);
        const across = Math.floor(v * 14);
        charBuf[idx] = (along + across * 3 + p.index * 2) % chars.length;
        alphaBuf[idx] = clamp(layerBloom * (0.74 + shade / 1150), 0, 1);
      }
    }
  }

  function fillZBuffer(t, bloom, yaw, camPitch, size) {
    zbuf.fill(-1e9);
    occBuf.fill(0);
    const mobile = W < 700;
    const uSteps = mobile ? 12 : 18;
    const vSteps = mobile ? 10 : 14;

    for (let pi = 0; pi < petals.length; pi++) {
      const p = petals[pi];
      const layerLag = p.layer * 0.075;
      const layerBloom = easeOut((bloom - layerLag) / Math.max(0.25, 1 - layerLag * 0.16));
      if (layerBloom < 0.008) continue;

      const mesh = new Array(uSteps + 1);
      for (let ui = 0; ui <= uSteps; ui++) {
        const u = ui / uSteps;
        const row = new Array(vSteps + 1);
        for (let vi = 0; vi <= vSteps; vi++) {
          const v = vi / vSteps;
          row[vi] = { ...petalPoint(p, u, v, bloom, t, yaw, camPitch, size), u, v };
        }
        mesh[ui] = row;
      }

      for (let ui = 0; ui < uSteps; ui++) {
        for (let vi = 0; vi < vSteps; vi++) {
          const p00 = mesh[ui][vi];
          const p10 = mesh[ui + 1][vi];
          const p01 = mesh[ui][vi + 1];
          const p11 = mesh[ui + 1][vi + 1];
          rasterizePetalTriangle(p, p00, p10, p01, bloom, t, yaw, camPitch, size, layerBloom);
          rasterizePetalTriangle(p, p10, p11, p01, bloom, t, yaw, camPitch, size, layerBloom);
        }
      }
    }
  }

  function drawCellLayer(scatterElapsed, drawGlow) {
    ctx.font = "700 " + fontSize.toFixed(2) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let lastShade = -1;
    const mobile = W < 700;
    if (drawGlow) {
      glowCtx.clearRect(0, 0, W, H);
      glowCtx.font = "700 " + fontSize.toFixed(2) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      glowCtx.textAlign = "center";
      glowCtx.textBaseline = "middle";
      glowCtx.fillStyle = "#ff8fc4";
    }

    for (let idx = 0; idx < total; idx++) {
      if (!occBuf[idx]) continue;
      const gx = idx % cols;
      const gy = (idx / cols) | 0;
      const detachedDelay = scatterElapsed >= 0
        ? (1 - gx / cols) * 1.15 + hash2D(gx, gy) * 0.45
        : Infinity;
      if (scatterElapsed >= detachedDelay) continue;

      const ch = chars[charBuf[idx]];
      if (ch === " ") continue;
      const s = shadeBuf[idx];
      if (s !== lastShade) {
        ctx.fillStyle = LUT[s];
        lastShade = s;
      }
      const x = gx * cellW + cellW * 0.5;
      const y = gy * cellH + cellH * 0.5;
      ctx.globalAlpha = alphaBuf[idx];
      ctx.fillText(ch, x, y);
      if (drawGlow && s > 176 && (!mobile || (idx % 3 === 0))) {
        glowCtx.globalAlpha = 0.20 + (s - 176) / 420;
        glowCtx.fillText(ch, x, y);
      }
    }
    ctx.globalAlpha = 1;
    if (drawGlow) glowCtx.globalAlpha = 1;
  }

  function snapshotParticles() {
    particleCount = 0;
    for (let idx = 0; idx < total && particleCount < MAX_PARTICLES; idx++) {
      if (!occBuf[idx]) continue;
      const gx = idx % cols;
      const gy = (idx / cols) | 0;
      const n = particleCount++;
      const h1 = hash2D(gx, gy);
      const h2 = hash2D(gy, gx);
      particles.x[n] = gx * cellW + cellW * 0.5;
      particles.y[n] = gy * cellH + cellH * 0.5;
      particles.vx[n] = 12 + h1 * 35;
      particles.vy[n] = -18 + h2 * 36;
      particles.phase[n] = hash2D(gx + 11, gy + 7) * TAU;
      particles.delay[n] = (1 - gx / cols) * 1.15 + h1 * 0.45;
      particles.maxLife[n] = 1.8 + hash2D(gx * 3, gy * 5) * 1.2;
      particles.life[n] = 0;
      particles.char[n] = charBuf[idx];
      particles.shade[n] = shadeBuf[idx];
    }
  }

  function drawParticles(scatterElapsed, dt) {
    ctx.font = "700 " + fontSize.toFixed(2) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let lastShade = -1;
    for (let i = 0; i < particleCount; i++) {
      const age = scatterElapsed - particles.delay[i];
      if (age < 0 || age > particles.maxLife[i]) continue;
      const ratio = clamp(age / particles.maxLife[i], 0, 1);
      const x = particles.x[i] + particles.vx[i] * age + 27 * age * age;
      const y = particles.y[i] + particles.vy[i] * age
        + Math.sin(scatterElapsed * 3 + particles.phase[i]) * 22 * age;
      const shade = particles.shade[i];
      if (shade !== lastShade) {
        ctx.fillStyle = LUT[shade];
        lastShade = shade;
      }
      ctx.globalAlpha = Math.pow(1 - ratio, 1.5);
      ctx.fillText(chars[particles.char[i]], x, y);
    }
    ctx.globalAlpha = 1;
  }

  function resetCycle(cycle) {
    cycleNumber = cycle;
    scatteredCycle = -1;
    particleCount = 0;
    forceScatter = false;
    scatterOrigin = 9.2;
  }

  function render(now) {
    raf = requestAnimationFrame(render);
    if (!W || hidden) return;
    const frameGap = W < 700 ? 1000 / 30 : 1000 / 60;
    if (lastRenderAt && now - lastRenderAt < frameGap) return;
    lastRenderAt = now;

    const rawDt = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    lastFrame = now;
    if (!paused) elapsed += dt;

    fpsFrames++;
    if (now - fpsAt > 500) {
      fps = Math.round(fpsFrames * 1000 / Math.max(1, now - fpsAt));
      fpsFrames = 0;
      fpsAt = now;
    }
    // Open once and stay open. The old 15-second loop automatically scattered
    // the flower and left it invisible for several seconds, which looked broken.
    const t = elapsed;
    const cycle = 0;
    if (cycleNumber !== cycle) resetCycle(cycle);

    const bloom = easeOut((t - 0.15) / 3.5);
    const fadeIn = clamp(t / 0.35, 0, 1);
    const autoYaw = Math.sin(t * 0.18) * 0.06;
    const yaw = autoYaw + userYaw;
    const camPitch = clamp(pitch + userPitch, -0.2, 1.35);
    const baseSize = Math.min(W, H) * 0.305 * zoom;
    const breathing = 1 + Math.sin(t * 1.4) * 0.009;
    const size = baseSize * breathing;

    if (forceScatter && scatteredCycle !== cycleNumber) {
      scatterOrigin = t;
      forceScatter = false;
      fillZBuffer(t, bloom, yaw, camPitch, size);
      snapshotParticles();
      scatteredCycle = cycleNumber;
    }
    const scatterElapsed = scatteredCycle === cycleNumber
      ? Math.max(0, t - scatterOrigin)
      : -1;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    fillZBuffer(t, bloom, yaw, camPitch, size);
    drawCellLayer(scatterElapsed, true);

    if (scatterElapsed >= 0 && scatteredCycle === cycleNumber) {
      drawParticles(scatterElapsed, dt);
    }

    // Low-resolution bloom pass keeps the glyph edges crisp on top of the aura.
    if (W >= 380) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = W < 700 ? 0.22 : 0.34;
      ctx.filter = W < 700 ? "blur(4px)" : "blur(6px)";
      ctx.drawImage(glowCanvas, 0, 0, W, H);
      ctx.restore();
      ctx.filter = "none";
    }

    ctx.globalAlpha = fadeIn;
    // The title and surrounding UI are outside the canvas; only the rose fades.
    ctx.globalAlpha = 1;

    if (drag && now - lastPointerAt > 2000) {
      userYaw *= 0.985;
      userPitch *= 0.985;
    }
    if (!drag) {
      userYaw += yawVelocity * dt;
      yawVelocity *= Math.pow(0.08, dt);
    }
  }

  function onPointerDown(e) {
    drag = { x: e.clientX, y: e.clientY, yaw: userYaw, pitch: userPitch };
    lastPointerAt = performance.now();
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    userYaw = drag.yaw + dx * 0.008;
    userPitch = clamp(drag.pitch + dy * 0.006, -0.45, 0.75);
    yawVelocity = dx * 0.0009;
    lastPointerAt = performance.now();
  }
  function onPointerUp() { drag = null; }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    zoom = clamp(zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.68, 1.45);
  }, { passive: false });

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    hidden = document.hidden;
    lastFrame = 0;
    lastRenderAt = 0;
  });

  window.addEventListener("keydown", e => {
    const target = e.target;
    if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
    if (e.code === "Space") { e.preventDefault(); paused = !paused; }
    if (e.key.toLowerCase() === "r") { elapsed = 0; resetCycle(0); }
    if (e.key.toLowerCase() === "e") { scatteredCycle = -1; forceScatter = true; }
    if (e.key.toLowerCase() === "f") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    }
  });

  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    window.Telegram.WebApp.setHeaderColor("#000000");
    window.Telegram.WebApp.setBackgroundColor("#000000");
  }

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    paused = true;
    elapsed = 6.5;
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }
  resize();
  raf = requestAnimationFrame(render);
})();