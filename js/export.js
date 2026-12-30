/* Render one loop using the instrument's own signal chain. No mic or uploads. */
(function (global) {
  "use strict";

  function wavBytes(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const text = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    text(0, "RIFF");
    view.setUint32(4, buffer.byteLength - 8, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((sample, i) => {
      const value = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
    });
    return buffer;
  }

  async function renderLoop(state) {
    const Offline = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!Offline) throw new Error("Offline rendering is unavailable in this browser.");
    const rate = 44100;
    const duration = global.stepDuration(state.bpm, state.bars);
    const frames = Math.round(rate * duration * 16);
    // Let previous releases and delay feed into the first step of the loop.
    const leadLoops = Math.ceil(4 / (16 * duration));
    const offset = leadLoops * frames;
    const ctx = new Offline(1, offset + frames, rate);
    const engine = new global.SynthEngine(state, undefined, ctx);
    for (let loop = 0; loop <= leadLoops; loop++) {
      state.pattern.forEach((notes, step) => {
        const time = (loop + step / 16) * frames / rate;
        global.playStep(engine, notes, state.baseOctave, time, duration);
      });
    }
    const audio = await ctx.startRendering();
    return wavBytes(audio.getChannelData(0).subarray(offset), rate);
  }

  global.renderLoop = renderLoop;
  if (typeof module !== "undefined") module.exports = { wavBytes };
})(typeof window !== "undefined" ? window : globalThis);
