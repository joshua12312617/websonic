/* Shared synthesis graph for the live instrument and offline WAV rendering. */
(function (global) {
  "use strict";

  const defaults = {
    waveform: "sawtooth", attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.4,
    cutoff: 1800, resonance: 1.5, delayTime: 0.3, delayFeedback: 0.3, delayMix: 0.2,
    volume: 0.7,
  };
  const peak = 0.19;

  // Evaluate the scheduled envelope at note-off. AudioParam.value is the value
  // *now*, which is usually zero when scheduling an entire step ahead of time.
  function envelopeAt(age, attack, decay, sustain) {
    if (age < attack) return Math.max(0, age / attack);
    return 1 - Math.min(1, (age - attack) / decay) * (1 - sustain);
  }

  class SynthEngine {
    constructor(settings = {}, onState = () => {}, context = null) {
      this.settings = { ...defaults, ...settings };
      this.onState = onState;
      this.voices = new Set();
      this.ctx = context;
      if (context) this.buildGraph();
    }

    ensureContext() {
      if (!this.ctx || this.ctx.state === "closed") {
        const Audio = global.AudioContext || global.webkitAudioContext;
        if (!Audio) throw new Error("Web Audio is unavailable. Try a current browser.");
        const ctx = this.ctx = new Audio({ latencyHint: "interactive" });
        this.buildGraph();
        ctx.onstatechange = () => this.onState(ctx.state);
      }
      const ctx = this.ctx;
      if (ctx.state !== "running") {
        ctx.resume().then(() => this.onState(ctx.state), () => this.onState("blocked"));
      }
      this.onState(ctx.state);
      return ctx;
    }

    buildGraph() {
      const ctx = this.ctx;
      const input = ctx.createGain();
      const delay = ctx.createDelay(1);
      const feedback = ctx.createGain();
      const mix = ctx.createGain();
      const master = ctx.createGain();
      const analyser = ctx.createAnalyser();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 8;
      compressor.ratio.value = 12;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      analyser.fftSize = 2048;
      delay.delayTime.value = this.settings.delayTime;
      feedback.gain.value = this.settings.delayFeedback;
      mix.gain.value = this.settings.delayMix;
      master.gain.value = this.settings.volume;
      input.connect(compressor);
      input.connect(delay).connect(feedback).connect(delay);
      delay.connect(mix).connect(compressor);
      compressor.connect(master).connect(analyser).connect(ctx.destination);
      this.nodes = { input, delay, feedback, mix, master, analyser };
    }

    updateSettings(patch) {
      Object.assign(this.settings, patch);
      if (!this.nodes) return;
      const { master, delay, feedback, mix } = this.nodes;
      const now = this.ctx.currentTime;
      const smooth = (param, value) => {
        param.cancelScheduledValues(now);
        param.setTargetAtTime(value, now, 0.015);
      };
      if ("volume" in patch) smooth(master.gain, patch.volume);
      if ("delayTime" in patch) smooth(delay.delayTime, patch.delayTime);
      if ("delayFeedback" in patch) smooth(feedback.gain, patch.delayFeedback);
      if ("delayMix" in patch) smooth(mix.gain, patch.delayMix);
      for (const { filter, osc } of this.voices) {
        if ("cutoff" in patch) smooth(filter.frequency, patch.cutoff);
        if ("resonance" in patch) smooth(filter.Q, patch.resonance);
        if ("waveform" in patch) osc.type = patch.waveform;
      }
    }

    // A handle identifies one strike, even when the piano and the sequencer
    // play the same pitch or when a previous release is still fading out.
    noteOn(frequency, time = this.ctx.currentTime, offTime) {
      const ctx = this.ctx;
      const settings = this.settings;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = settings.waveform;
      osc.frequency.value = frequency;
      filter.type = "lowpass";
      filter.frequency.value = settings.cutoff;
      filter.Q.value = settings.resonance;
      const attack = Math.max(settings.attack, 0.003);
      const decay = Math.max(settings.decay, 0.003);
      const sustain = settings.sustain;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(peak, time + attack);
      gain.gain.linearRampToValueAtTime(peak * sustain, time + attack + decay);
      osc.connect(filter).connect(gain).connect(this.nodes.input);
      const voice = { osc, gain, filter, attack, decay, sustain, time, scheduled: offTime != null };
      this.voices.add(voice);
      osc.onended = () => {
        this.voices.delete(voice);
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      osc.start(time);
      if (voice.scheduled) this.noteOff(voice, offTime);
      return voice;
    }

    noteOff(voice, time = this.ctx.currentTime, release = this.settings.release) {
      if (!this.voices.has(voice)) return;
      const { osc, gain, attack, decay, sustain } = voice;
      const param = gain.gain;
      if (time <= voice.time) {
        param.cancelScheduledValues(time);
        param.setValueAtTime(0, time);
        osc.stop(time);
        return;
      }
      let level = peak * envelopeAt(time - voice.time, attack, decay, sustain);
      if (voice.releasedAt != null && time >= voice.releasedAt) {
        if (time + release >= voice.end) return;
        level = voice.releaseLevel * (voice.end - time) / (voice.end - voice.releasedAt);
      }
      // Preserve the part of the current ramp before the release point.
      param.cancelScheduledValues(time);
      param.linearRampToValueAtTime(level, time);
      voice.releasedAt = time;
      voice.releaseLevel = level;
      voice.end = time + Math.max(0.008, release);
      param.linearRampToValueAtTime(0, voice.end);
      osc.stop(voice.end + 0.005);
    }

    stopNotes(sequenceOnly = false) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const voice of this.voices) {
        if (!sequenceOnly || voice.scheduled) this.noteOff(voice, now, 0.012);
      }
    }

    getAnalyser() { return this.nodes?.analyser; }
  }

  global.SynthEngine = SynthEngine;
  if (typeof module !== "undefined") module.exports = { SynthEngine, envelopeAt };
})(typeof window !== "undefined" ? window : globalThis);
