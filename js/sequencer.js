/* Schedule sounds on the audio clock. Paint the playhead only when the
 * corresponding note is due, never at the start of the lookahead window. */
(function (global) {
  "use strict";

  // Spread the same 16 steps over the chosen number of 4/4 bars.
  const stepDuration = (bpm, bars = 1) => 60 / bpm * bars / 4;
  function playStep(engine, notes, octave, time, duration) {
    notes.forEach((active, row) => {
      if (!active) return;
      const midi = (octave + 1) * 12 + row;
      engine.noteOn(global.WebSonicTheory.midiToFrequency(midi), time, time + duration * 0.9);
    });
  }

  class Sequencer {
    constructor(engine, state, onStep) {
      this.engine = engine;
      this.state = state;
      this.onStep = onStep;
      this.playing = false;
      this.queue = [];
    }

    start() {
      if (this.playing) return;
      const ctx = this.engine.ensureContext();
      this.playing = true;
      this.step = 0;
      this.nextTime = ctx.currentTime + 0.025;
      this.schedule();
      this.timer = setInterval(() => this.schedule(), 20);
      this.paint();
    }

    stop() {
      this.playing = false;
      clearInterval(this.timer);
      global.cancelAnimationFrame(this.frame);
      this.queue.length = 0;
      this.engine.stopNotes(true);
      this.onStep(-1);
    }

    schedule() {
      if (!this.playing) return;
      const now = this.engine.ctx.currentTime;
      const duration = stepDuration(this.state.bpm, this.state.bars);
      // A stalled background tab must not fire a backlog of simultaneous notes.
      if (this.nextTime < now - 0.025) {
        const missed = Math.ceil((now - this.nextTime) / duration);
        this.step = (this.step + missed) % 16;
        this.nextTime += missed * duration;
      }
      while (this.nextTime < now + 0.075) {
        playStep(this.engine, this.state.pattern[this.step], this.state.baseOctave, this.nextTime, duration);
        this.queue.push({ step: this.step, time: this.nextTime });
        this.nextTime += duration;
        this.step = (this.step + 1) % 16;
      }
    }

    paint() {
      if (!this.playing) return;
      const now = this.engine.ctx.currentTime;
      let due;
      while (this.queue.length && this.queue[0].time <= now) due = this.queue.shift();
      if (due) this.onStep(due.step);
      this.frame = global.requestAnimationFrame(() => this.paint());
    }
  }

  global.Sequencer = Sequencer;
  global.playStep = playStep;
  global.stepDuration = stepDuration;
  if (typeof module !== "undefined") module.exports = { Sequencer, playStep, stepDuration };
})(typeof window !== "undefined" ? window : globalThis);
