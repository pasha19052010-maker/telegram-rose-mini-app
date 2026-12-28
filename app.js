(() => {
  "use strict";

  const canvas = document.getElementById("rose");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const TAU = Math.PI * 2;
  const phrase = "for you";
  const lineText = "for you   for you   for you";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = v => {
    v = clamp(v, 0, 1);
    return 1 - Math.pow(1 - v, 3);
  };

  // Six staggered tiers: 53 separate petals, with five curled petals in the core.
  const SPECS = [
    { count: 5,  radius: 0.015, length: 0.42, width: 0.43, phase: 0.00, curl: 0.70 },
    { count: 7,  radius: 0.070, length: 0.58, width: 0.55, phase: 0.39, curl: 0.48 },
    { count: 8,  radius: 0.150, length: 0.72, width: 0.68, phase: 0.18, curl: 0.34 },
    { count: 10, radius: 0.260, length: 0.84, width: 0.76, phase: 0.34, curl: 0.24 },
    { count: 11, radius: 0.380, length: 0.90, width: 0.82, phase: 0.14, curl: 0.16 },
    { count: 12, radius: 0.500, length: 0.94, width: 0.86, phase: 0.29, curl: 0.10 }
  ];

  const petals = [];
  let petalIndex = 0;
  SPECS.forEach((spec, layer) => {
    for (let i = 0; i < spec.count; i++) {
      const irregular = Math.sin(i * 2.399 + layer * 1.71) * 0.065;
      petals.push({
        index: petalIndex++,
        layer,
        angle: TAU * i / spec.count + spec.phase + layer * 0.19 + irregular,
        radius: spec.radius * (0.97 + 0.06 * Math.sin(i * 1.37 + layer)),
        length: spec.length * (0.96 + 0.07 * Math.sin(i * 1.73 + layer * 0.8)),
        width: spec.width * (0.94 + 0.08 * Math.cos(i * 2.17 + layer * 0.7)),
        curl: spec.curl,
        bend: Math.sin(i * 1.91 + layer * 2.17) * 0.22 + Math.cos(i * 0.83 - layer) * 0.06
      });
    }
  });

  let W = 0;
  let H = 0;
  let DPR = 1;
  let elapsed = 0;
  let lastFrame = 0;
  let lastRender = 0;
  let paused = false;
  let hidden = false;
  let zoom = 1;
  let userYaw = 0;
  let userPitch = 0;
  let yawVelocity = 0;
  let drag = null;
  let lastPointerAt = 0;
  let raf = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    const mobile = W < 700;
    DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.7);
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
  }

  function makePetalPath(halfWidth, length) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      -halfWidth * 0.28, -length * 0.16,
      -halfWidth * 1.04, -length * 0.42,
      -halfWidth * 0.73, -length * 0.78
    );
    ctx.quadraticCurveTo(-halfWidth * 0.52, -length * 1.08, 0, -length * 1.035);
    ctx.quadraticCurveTo(halfWidth * 0.57, -length * 1.08, halfWidth * 0.73, -length * 0.78);
    ctx.bezierCurveTo(
      halfWidth * 1.04, -length * 0.42,
      halfWidth * 0.28, -length * 0.16,
      0, 0
    );
    ctx.closePath();
  }

  function drawPetal(p, bloom, t, yaw, size, cx, cy) {
    // The core unfurls first; the outer petals follow a fraction later.
    const lag = p.layer * 0.055;
    const open = easeOut((bloom - lag) / (1 - lag * 0.15));
    if (open < 0.012) return;

    const length = size * p.length * (0.16 + 0.84 * open);
    const halfWidth = size * p.width * 0.5 * (0.14 + 0.86 * open);
    const rootRadius = size * p.radius * (0.34 + 0.66 * open);
    const curl = p.curl * (1 - open);
    const angle = p.angle + yaw + p.bend * Math.sin(open * Math.PI) + curl * 0.22;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.87 + p.layer * 0.016 + userPitch * 0.055);
    ctx.rotate(angle);
    ctx.translate(0, -rootRadius);

    makePetalPath(halfWidth, length);

    const gradient = ctx.createLinearGradient(0, 0, 0, -length);
    gradient.addColorStop(0, "#26020f");
    gradient.addColorStop(0.27, p.layer < 2 ? "#550822" : "#700a30");
    gradient.addColorStop(0.62, p.layer < 2 ? "#aa124e" : "#bd155b");
    gradient.addColorStop(0.88, "#e84487");
    gradient.addColorStop(1, "#ffb8d2");

    ctx.globalAlpha = clamp(0.72 + open * 0.28, 0, 1);
    ctx.shadowColor = "rgba(255, 34, 120, 0.24)";
    ctx.shadowBlur = size * 0.025;
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowBlur = 0;

    // The repeated lettering is clipped to this individual rounded petal,
    // so the words follow the petal instead of filling one generic oval.
    ctx.save();
    makePetalPath(halfWidth, length);
    ctx.clip();

    const fontSize = clamp(size * 0.073, 6, 9.5);
    const lineHeight = fontSize * 1.02;
    ctx.font = "700 " + fontSize.toFixed(2) + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.shadowColor = "rgba(255, 95, 160, 0.18)";
    ctx.shadowBlur = 1.2;

    let row = 0;
    for (let y = -lineHeight * 0.4; y > -length * 1.015; y -= lineHeight) {
      const offset = (row % 2 ? -fontSize * 1.65 : 0) + (p.index % 3) * fontSize * 0.22;
      ctx.fillStyle = row % 5 === 0
        ? "rgba(255, 235, 246, 0.96)"
        : "rgba(255, 142, 190, 0.96)";
      ctx.fillText(lineText, -halfWidth * 1.12 + offset, y);
      row++;
    }
    ctx.shadowBlur = 0;
    ctx.restore();

    // Fine dark rim and a soft central fold separate neighbouring petals.
    makePetalPath(halfWidth, length);
    ctx.lineWidth = Math.max(0.65, size * 0.0045);
    ctx.strokeStyle = "rgba(68, 3, 30, 0.88)";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-halfWidth * 0.34, -length * 0.13);
    ctx.quadraticCurveTo(-halfWidth * 0.12, -length * 0.58, 0, -length * 0.91);
    ctx.lineWidth = Math.max(0.45, size * 0.003);
    ctx.strokeStyle = "rgba(255, 194, 220, 0.28)";
    ctx.stroke();

    ctx.restore();
  }

  function drawRose(t) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const bloom = easeOut((t + 1.13) / 3.45);
    const size = Math.min(W, H) * 0.315 * zoom;
    const cx = W * 0.5;
    const cy = H * 0.505;
    const autoYaw = Math.sin(t * 0.16) * 0.045;
    const yaw = autoYaw + userYaw;

    // Back petals first, then the smaller inner tiers on top.
    for (let layer = SPECS.length - 1; layer >= 0; layer--) {
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        if (p.layer === layer) drawPetal(p, bloom, t, yaw, size, cx, cy);
      }
    }

    // A compact curled bud at the centre ties the five inner petals together.
    if (bloom > 0.04) {
      const bud = easeOut((bloom - 0.04) / 0.55);
      const r = size * 0.055 * bud;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.88 + userPitch * 0.055);
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate(i * TAU / 5 + t * 0.018);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.62, r * 0.40, r * 0.72, 0.18, 0, TAU);
        ctx.fillStyle = i % 2 ? "#d92b76" : "#ff9bc5";
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function render(now) {
    raf = requestAnimationFrame(render);
    if (!W || hidden) return;

    const frameGap = W < 700 ? 1000 / 30 : 1000 / 50;
    if (lastRender && now - lastRender < frameGap) return;
    lastRender = now;

    const dt = lastFrame ? Math.min(0.05, Math.max(0, (now - lastFrame) / 1000)) : 1 / 60;
    lastFrame = now;
    if (!paused) elapsed += dt;

    drawRose(elapsed);

    if (drag && now - lastPointerAt > 1800) {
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
    userPitch = clamp(drag.pitch + dy * 0.006, -0.5, 0.7);
    yawVelocity = dx * 0.0009;
    lastPointerAt = performance.now();
  }
  function onPointerUp() {
    drag = null;
  }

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
    lastRender = 0;
  });
  window.addEventListener("keydown", e => {
    const target = e.target;
    if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      paused = !paused;
    }
    if (e.key.toLowerCase() === "r") {
      elapsed = 0;
      userYaw = 0;
      userPitch = 0;
    }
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
    elapsed = 4;
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
  }
  resize();
  // Paint a partially opened flower immediately; the animation then finishes opening it.
  drawRose(1.13);
  raf = requestAnimationFrame(render);
})();