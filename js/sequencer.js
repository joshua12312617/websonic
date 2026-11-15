/* WebSonic — a 16-step sequencer with lookahead scheduling.
 * The classic "tale of two clocks" pattern: a coarse JS timer schedules notes
 * slightly ahead of time onto the precise audio clock, so timing never
 * depends on the main thread's jitter. */
(function (global) {
  "use strict";

  var STEPS = 16;
  var LOOKAHEAD_SECONDS = 0.12;
  var TICK_MS = 25;
  var NOTE_FRACTION = 0.9; // gate length as a fraction of the step

  function Sequencer(engine, options) {
    this.engine = engine;
    this.pattern = options.pattern;
    this.bpm = options.bpm;
    this.baseOctave = options.baseOctave;
    this.onStep = options.onStep || function () {};
    this.playing = false;
    this.step = 0;
    this.nextNoteTime = 0;
    this.timer = null;
  }

  Sequencer.prototype.toggle = function () {
    if (this.playing) this.stop();
    else this.start();
    return this.playing;
  };

  Sequencer.prototype.start = function () {
    if (this.playing) return;
    this.engine.ensureContext();
    this.playing = true;
    this.step = 0;
    this.nextNoteTime = this.engine.ctx.currentTime + 0.06;
    var self = this;
    this.timer = setInterval(function () { self._schedule(); }, TICK_MS);
    this.onStep(this.step, true);
  };

  Sequencer.prototype.stop = function () {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.engine.allNotesOff();
    this.onStep(-1, false);
  };

  Sequencer.prototype._stepDuration = function () {
    return 60 / this.bpm / 4; // 16th notes
  };

  Sequencer.prototype._schedule = function () {
    while (this.nextNoteTime < this.engine.ctx.currentTime + LOOKAHEAD_SECONDS) {
      this._playStep(this.step, this.nextNoteTime);
      this.nextNoteTime += this._stepDuration();
      this.step = (this.step + 1) % STEPS;
    }
  };

  Sequencer.prototype._playStep = function (step, time) {
    var self = this;
    var duration = this._stepDuration() * NOTE_FRACTION;
    this.pattern[step].forEach(function (active, row) {
      if (!active) return;
      var frequency = global.WebSonicTheory.midiToFrequency(
        (self.baseOctave + 1) * 12 + row
      );
      self.engine.noteOn(frequency, time, time + duration);
    });
    this.onStep(step, true);
  };

  Sequencer.prototype.setBpm = function (bpm) {
    this.bpm = bpm;
  };

  Sequencer.prototype.setPattern = function (pattern) {
    this.pattern = pattern;
  };

  Sequencer.prototype.setBaseOctave = function (octave) {
    this.baseOctave = octave;
  };

  global.Sequencer = Sequencer;
})(typeof window !== "undefined" ? window : globalThis);
