/* WebSonic — the synthesizer engine built on the Web Audio API.
 * One oscillator + ADSR gain + lowpass filter per voice, a shared feedback
 * delay, and an analyser feeding the oscilloscope. */
(function (global) {
  "use strict";

  var DEFAULT_SETTINGS = {
    waveform: "sawtooth",
    attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.4,
    cutoff: 1800, resonance: 1.5,
    delayTime: 0.3, delayFeedback: 0.3, delayMix: 0.2,
    volume: 0.7,
  };

  function SynthEngine() {
    this.ctx = null;
    this.voices = new Map(); // frequency -> {osc, gain, filter}
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.nodes = null;
  }

  SynthEngine.prototype.ensureContext = function () {
    if (!this.ctx) {
      var AudioContextClass = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Web Audio API is not available in this browser.");
      this.ctx = new AudioContextClass();
      this._buildGraph();
      this._applySettings();
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  };

  SynthEngine.prototype._buildGraph = function () {
    var ctx = this.ctx;
    var master = ctx.createGain();
    master.gain.value = this.settings.volume;

    var analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.72;

    var delay = ctx.createDelay(1.0);
    delay.delayTime.value = this.settings.delayTime;
    var feedback = ctx.createGain();
    feedback.gain.value = this.settings.delayFeedback;
    var mix = ctx.createGain();
    mix.gain.value = this.settings.delayMix;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(mix);
    mix.connect(master);

    var voiceBus = ctx.createGain();
    voiceBus.connect(master);   // dry
    voiceBus.connect(delay);    // send

    master.connect(analyser);
    analyser.connect(ctx.destination);

    this.nodes = { master: master, analyser: analyser, delay: delay,
                   feedback: feedback, mix: mix, voiceBus: voiceBus };
  };

  SynthEngine.prototype.updateSettings = function (patch) {
    Object.assign(this.settings, patch);
    if (this.nodes) this._applySettings();
  };

  SynthEngine.prototype._applySettings = function () {
    var nodes = this.nodes;
    var settings = this.settings;
    if (!nodes) return;
    nodes.master.gain.setTargetAtTime(settings.volume, this.ctx.currentTime, 0.03);
    nodes.delay.delayTime.setTargetAtTime(settings.delayTime, this.ctx.currentTime, 0.03);
    nodes.feedback.gain.setTargetAtTime(settings.delayFeedback, this.ctx.currentTime, 0.03);
    nodes.mix.gain.setTargetAtTime(settings.delayMix, this.ctx.currentTime, 0.03);
  };

  /* Start a voice. If `offTime` is given the release is scheduled in advance
   * (used by the sequencer so notes have a fixed length). */
  SynthEngine.prototype.noteOn = function (frequency, time, offTime) {
    this.ensureContext();
    if (this.voices.has(frequency)) return; // same note already sounding
    var ctx = this.ctx;
    var settings = this.settings;
    time = time || ctx.currentTime;

    var osc = ctx.createOscillator();
    osc.type = settings.waveform;
    osc.frequency.value = frequency;

    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = settings.cutoff;
    filter.Q.value = settings.resonance;

    var gain = ctx.createGain();
    var peak = Math.max(0.2, 0.28); // per-voice headroom so chords do not clip
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.max(settings.attack, 0.003));
    gain.gain.setTargetAtTime(peak * settings.sustain,
                              time + Math.max(settings.attack, 0.003) + Math.max(settings.decay, 0.003),
                              Math.max(settings.decay, 0.01) / 3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.nodes.voiceBus);
    osc.start(time);

    this.voices.set(frequency, { osc: osc, gain: gain, filter: filter });
    if (offTime !== undefined && offTime !== null) this.noteOff(frequency, offTime);
  };

  SynthEngine.prototype.noteOff = function (frequency, time) {
    var voice = this.voices.get(frequency);
    if (!voice) return;
    var ctx = this.ctx;
    time = time || ctx.currentTime;
    var release = Math.max(this.settings.release, 0.01);
    var gainParam = voice.gain.gain;
    gainParam.cancelScheduledValues(time);
    gainParam.setValueAtTime(gainParam.value, time);
    gainParam.linearRampToValueAtTime(0.0001, time + release);
    voice.osc.stop(time + release + 0.05);
    var self = this;
    voice.osc.onended = function () { self.voices.delete(frequency); };
  };

  SynthEngine.prototype.allNotesOff = function () {
    var now = this.ctx ? this.ctx.currentTime : 0;
    this.voices.forEach(function (voice, frequency) {
      this.noteOff(frequency, now);
    }, this);
  };

  SynthEngine.prototype.getAnalyser = function () {
    return this.nodes ? this.nodes.analyser : null;
  };

  global.SynthEngine = SynthEngine;
})(typeof window !== "undefined" ? window : globalThis);
