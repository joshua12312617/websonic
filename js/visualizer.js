/* A static illustration while idle and a triggered scope when audio is present. */
window.createVisualizer = function (canvas, engine) {
  "use strict";
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const samples = new Float32Array(2048);
  let width, height, previousPreview;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const grid = document.createElement("canvas");
  const gridCtx = grid.getContext("2d");

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = grid.width = width * ratio;
    canvas.height = grid.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    gridCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const spacing = width / (width < 400 ? 10 : 16);
    gridCtx.fillStyle = "#7ef4ca12";
    for (let i = 1; i * spacing < width; i++) gridCtx.fillRect(Math.round(i * spacing), 0, 1, height);
    for (let i = 1; i < 8; i++) gridCtx.fillRect(0, Math.round(i * height / 8), width, 1);
    gridCtx.fillStyle = "#a5ffe237";
    gridCtx.fillRect(0, height / 2, width, 1);
    for (let x = 0; x < width; x += spacing / 4) gridCtx.fillRect(Math.round(x), height / 2 - 2, 1, 5);
    previousPreview = null;
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  function preview(wave, phase) {
    const fundamental = Math.sin(phase);
    if (wave === "square") return Math.tanh(4 * fundamental);
    if (wave === "triangle") return 2 / Math.PI * Math.asin(fundamental);
    if (wave === "sine") return fundamental;
    // Low-pass sawtooth illustration using its first few harmonics.
    return (fundamental - 0.5 * Math.sin(2 * phase) + 0.33 * Math.sin(3 * phase)
      - 0.25 * Math.sin(4 * phase) + 0.2 * Math.sin(5 * phase)) / 1.6;
  }

  function draw() {
    const analyser = engine.getAnalyser();
    let peak = 0, start = 0;
    if (analyser && engine.ctx.state === "running") {
      analyser.getFloatTimeDomainData(samples);
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    }
    const live = peak > 0.0002;
    const wave = engine.settings.waveform;
    if (!live && previousPreview === wave) return;
    previousPreview = live ? null : wave;
    canvas.classList.toggle("preview", !live);
    if (live) {
      // Trigger at the first rising zero crossing to steady sustained tones.
      while (start < 1024 && !(samples[start] <= 0 && samples[start + 1] > 0)) start++;
    }
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(grid, 0, 0, width, height);
    const mid = height / 2;
    const span = Math.min(1023, Math.round((engine.ctx?.sampleRate || 44100) * 0.016));
    const trace = new Path2D();
    for (let x = 0; x <= width; x++) {
      const progress = x / width;
      const sample = live ? samples[start + Math.round(progress * span)] / Math.max(peak, 0.035)
        : preview(wave, (progress * 4 - 0.05) * Math.PI * 2);
      trace.lineTo(x, mid - height * 0.29 * sample);
    }
    ctx.strokeStyle = "#73ffca";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#30f6aa";
    ctx.shadowBlur = 8;
    ctx.stroke(trace);
    ctx.shadowBlur = 0;
    trace.lineTo(width, mid);
    trace.lineTo(0, mid);
    const fill = ctx.createLinearGradient(0, 0, 0, height);
    fill.addColorStop(0, "#5dffba55");
    fill.addColorStop(0.5, "#5dffba02");
    fill.addColorStop(1, "#5dffba55");
    ctx.fillStyle = fill;
    ctx.fill(trace);
  }
  function tick() {
    if (!document.hidden) draw();
    setTimeout(() => requestAnimationFrame(tick), reducedMotion.matches ? 180 : engine.getAnalyser() ? 20 : 100);
  }
  tick();
};
