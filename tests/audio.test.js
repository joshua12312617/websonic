const test = require("node:test");
const assert = require("node:assert/strict");
const theory = require("../js/theory.js");
const { SynthEngine, envelopeAt } = require("../js/audio-engine.js");
const { Sequencer, playStep, stepDuration } = require("../js/sequencer.js");
const { wavBytes } = require("../js/export.js");

// A deterministic audio clock with a record of the scheduled automation.
function makeContext() {
  function param() {
    return {
      ramps: [],
      setValueAtTime(value, time) { this.ramps.push([value, time]); },
      linearRampToValueAtTime(value, time) { this.ramps.push([value, time]); },
      cancelScheduledValues(time) { this.ramps = this.ramps.filter(point => point[1] < time); },
      setTargetAtTime(value) { this.value = value; }
    };
  }
  function node() {
    return {
      connect(next) { return next; },
      disconnect() { this.disconnected = true; },
      start(time) { this.startTime = time; },
      stop(time) { this.stopTime = time; },
      gain: param(), frequency: param(), Q: param(), delayTime: param(),
      threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}
    };
  }
  return {
    state: "running", currentTime: 0, destination: {},
    createAnalyser: node, createGain: node, createDelay: node,
    createBiquadFilter: node, createOscillator: node, createDynamicsCompressor: node
  };
}

test("release starts at the scheduled level during attack, decay and sustain", () => {
  const engine = new SynthEngine({ attack: 1, decay: 1, sustain: 0.5, release: 1 }, undefined, makeContext());
  assert.equal(envelopeAt(0.5, 1, 1, 0.5), 0.5);
  assert.equal(envelopeAt(1.5, 1, 1, 0.5), 0.75);
  assert.equal(envelopeAt(3, 1, 1, 0.5), 0.5);
  const peak = engine.noteOn(440, 1).gain.gain.ramps[1][0];
  for (const [age, level] of [[0.5, 0.5], [1.5, 0.75], [3, 0.5]]) {
    const voice = engine.noteOn(440, 1, 1 + age);
    assert.deepEqual(voice.gain.gain.ramps.slice(-2), [[peak * level, 1 + age], [0, 2 + age]]);
  }
});

test("retriggering during release creates an independent voice at the same pitch", () => {
  const ctx = makeContext();
  const engine = new SynthEngine({}, undefined, ctx);
  const one = engine.noteOn(440);
  ctx.currentTime = 0.1;
  engine.noteOff(one);
  const two = engine.noteOn(440);
  assert.equal(engine.voices.size, 2);
  one.osc.onended();
  assert.ok(one.filter.disconnected && one.gain.disconnected);
  assert.ok(engine.voices.has(two));
  assert.equal(two.osc.stopTime, undefined);
});

test("stopping the sequencer cancels queued notes and leaves held piano keys alone", () => {
  const ctx = makeContext();
  const engine = new SynthEngine({}, undefined, ctx);
  const hand = engine.noteOn(220);
  const sounding = engine.noteOn(220, 0, 0.2);
  const queued = engine.noteOn(220, 0.25, 0.45);
  ctx.currentTime = 0.15;
  engine.stopNotes(true);
  assert.equal(hand.osc.stopTime, undefined);
  assert.ok(sounding.osc.stopTime < 0.2);
  assert.ok(queued.osc.stopTime < queued.osc.startTime);
  engine.stopNotes();
  assert.ok(hand.osc.stopTime < 0.2);
});

test("loop length spaces progression chords one, two or four beats apart", () => {
  assert.equal(stepDuration(120), 0.125);
  for (const bars of [1, 2, 4]) {
    const engine = new SynthEngine({}, undefined, makeContext());
    const state = { bpm: 120, bars, baseOctave: 4, pattern: theory.PATTERN_PRESETS.Pop };
    const seq = new Sequencer(engine, state, () => {});
    seq.playing = true;
    seq.step = 0;
    seq.nextTime = 0;
    for (let step = 0; step < 16; step++) {
      engine.ctx.currentTime = step * bars / 8;
      seq.schedule();
    }
    const times = [...engine.voices].map(voice => voice.time);
    assert.deepEqual(times, [0, 0.5, 1, 1.5].flatMap(beat => Array(3).fill(beat * bars)));
    assert.equal(seq.nextTime, 2 * bars);
    assert.equal(seq.step, 0);
  }
});

test("a step uses the selected octave, with simultaneous attacks for a chord", () => {
  const events = [];
  const notes = theory.patternFromCells([[0, 0], [0, 9]])[0];
  playStep({ noteOn: (...args) => events.push(args) }, notes, 3, 1, stepDuration(120));
  assert.deepEqual(events, [[theory.midiToFrequency(48), 1, 1.1125], [220, 1, 1.1125]]);
});

test("playhead waits for audio time and skips missed steps after a stall", t => {
  const ctx = makeContext();
  const engine = new SynthEngine({}, undefined, ctx);
  const state = { bpm: 120, baseOctave: 4, pattern: theory.PATTERN_PRESETS.Pulse };
  const steps = [];
  const seq = new Sequencer(engine, state, step => steps.push(step));
  let frame;
  global.requestAnimationFrame = cb => { frame = cb; return 1; };
  global.cancelAnimationFrame = () => { frame = null; };
  t.after(() => {
    seq.stop();
    delete global.requestAnimationFrame;
    delete global.cancelAnimationFrame;
  });
  seq.start();
  assert.equal(engine.voices.size, 2);
  assert.deepEqual(steps, []);
  ctx.currentTime = 0.026;
  frame();
  assert.deepEqual(steps, [0]);
  ctx.currentTime = 4.51;
  seq.schedule();
  assert.equal(seq.queue.length, 1);
  assert.equal(seq.queue[0].step, 4);
  assert.equal(engine.voices.size, 3);
  ctx.currentTime = 4.53;
  frame();
  assert.deepEqual(steps, [0, 4]);
  seq.stop();
  assert.equal(frame, null);
  assert.deepEqual(steps, [0, 4, -1]);
});

test("WAV header describes mono 16-bit PCM and samples saturate safely", () => {
  const file = Buffer.from(wavBytes(new Float32Array([-2, -0.5, 0, 0.5, 2]), 44100));
  assert.equal(file.toString("ascii", 0, 4), "RIFF");
  assert.equal(file.readUInt32LE(4), file.length - 8);
  assert.equal(file.toString("ascii", 8, 16), "WAVEfmt ");
  assert.equal(file.readUInt16LE(20), 1);
  assert.equal(file.readUInt16LE(22), 1);
  assert.equal(file.readUInt32LE(24), 44100);
  assert.equal(file.readUInt16LE(34), 16);
  assert.equal(file.toString("ascii", 36, 40), "data");
  assert.equal(file.readUInt32LE(40), 10);
  assert.deepEqual([44, 46, 48, 50, 52].map(i => file.readInt16LE(i)), [-32768, -16384, 0, 16384, 32767]);
});
