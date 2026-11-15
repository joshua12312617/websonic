/* WebSonic — oscilloscope rendering on a canvas. */
(function (global) {
  "use strict";

  function createVisualizer(canvas, engine) {
    var frame = 0;
    var running = false;

    function sizeCanvas() {
      var dpr = global.devicePixelRatio || 1;
      var rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    }

    function drawGrid(ctx, width, height) {
      ctx.strokeStyle = "rgba(139,148,158,0.09)";
      ctx.lineWidth = 1;
      for (var x = 0; x <= width; x += Math.round(width / 12)) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height); ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, height / 2 + 0.5);
      ctx.lineTo(width, height / 2 + 0.5);
      ctx.stroke();
    }

    function drawFrame() {
      frame += 1;
      if (!running) return;
      global.requestAnimationFrame(drawFrame);

      var ctx = canvas.getContext("2d");
      var analyser = engine.getAnalyser();
      var width = canvas.width;
      var height = canvas.height;
      ctx.clearRect(0, 0, width, height);
      drawGrid(ctx, width, height);

      if (!analyser) return;
      var buffer = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(buffer);

      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(74,222,128,0.95)";
      ctx.shadowColor = "rgba(74,222,128,0.55)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      var slice = Math.floor(buffer.length / width) || 1;
      for (var x = 0; x < width; x++) {
        var value = buffer[x * slice] / 128.0 - 1.0; // -1..1
        var y = height / 2 + value * height * 0.42;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    function start() {
      if (running) return;
      running = true;
      sizeCanvas();
      global.addEventListener("resize", sizeCanvas);
      drawFrame();
    }

    function stop() {
      running = false;
      global.removeEventListener("resize", sizeCanvas);
    }

    return { start: start, stop: stop };
  }

  global.createVisualizer = createVisualizer;
})(typeof window !== "undefined" ? window : globalThis);
