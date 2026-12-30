/* Unit tests for the pure music-logic module (no DOM, no AudioContext). */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const theory = require("../js/theory.js");

test("midiToFrequency follows equal temperament", () => {
  assert.ok(Math.abs(theory.midiToFrequency(69) - 440) < 1e-9); // A4
  assert.ok(Math.abs(theory.midiToFrequency(81) - 880) < 1e-9); // A5, +1 octave
  assert.ok(Math.abs(theory.midiToFrequency(57) - 220) < 1e-9); // A3, -1 octave
  assert.ok(Math.abs(theory.midiToFrequency(60) - 261.6255653006) < 1e-6); // C4
});

test("noteNameToMidi maps names within an octave", () => {
  assert.equal(theory.noteNameToMidi("C", 4), 60);
  assert.equal(theory.noteNameToMidi("A", 4), 69);
  assert.equal(theory.noteNameToMidi("F#", 3), 54);
  assert.equal(theory.noteNameToMidi("H", 4), null);
});

test("keyToMidi maps the computer keyboard", () => {
  assert.equal(theory.keyToMidi("a", 4), 60);   // C4
  assert.equal(theory.keyToMidi("w", 4), 61);   // C#4
  assert.equal(theory.keyToMidi("k", 4), 72);   // C5
  assert.equal(theory.keyToMidi(";", 4), 76);   // E5
  assert.equal(theory.keyToMidi("Z", 4), null); // octave shift, not a note
  assert.equal(theory.keyToMidi("A", 3), 48);   // case-insensitive: C3
});

test("emptyPattern has the right shape and is all false", () => {
  const pattern = theory.emptyPattern(16, 12);
  assert.equal(pattern.length, 16);
  assert.equal(pattern[0].length, 12);
  assert.ok(pattern.every((row) => row.every((cell) => cell === false)));
});

test("patternFromCells sets only the given cells", () => {
  const pattern = theory.patternFromCells([[0, 0], [15, 11]]);
  assert.equal(pattern[0][0], true);
  assert.equal(pattern[15][11], true);
  assert.equal(pattern[1][0], false);
  assert.equal(pattern[0][1], false);
});

test("serialize/parse round-trips a pattern", () => {
  const pattern = theory.patternFromCells([[2, 3], [9, 7]]);
  const restored = theory.parsePattern(theory.serializePattern(pattern));
  assert.deepEqual(restored, pattern);
});

test("parsePattern rejects garbage and recovers gracefully", () => {
  assert.equal(theory.parsePattern("not json"), null);
  assert.equal(theory.parsePattern("42"), null);
  assert.deepEqual(theory.parsePattern("{\"x\":1}"), null);
  const clamped = theory.parsePattern("[[true]]", 16, 12); // too small
  assert.equal(clamped[0][0], true);
  assert.equal(clamped.length, 16);
});

test("preset patterns are well-formed and musical", () => {
  Object.entries(theory.PATTERN_PRESETS).forEach(([name, pattern]) => {
    assert.equal(pattern.length, 16, name);
    pattern.forEach((row) => assert.equal(row.length, 12, name));
    assert.ok(pattern.some((row) => row.some(Boolean)), name + " is not empty");
  });
  const pulse = theory.PATTERN_PRESETS.Pulse;
  [0, 4, 8, 12].forEach((step) => assert.equal(pulse[step][0], true, "kick at " + step));
});

test("each progression has four chord strikes and a unique, restorable grid", () => {
  const patterns = Object.values(theory.PATTERN_PRESETS).map(theory.serializePattern);
  assert.equal(new Set(patterns).size, patterns.length);
  for (const [name, chords] of Object.entries(theory.PROGRESSIONS)) {
    const pattern = theory.PATTERN_PRESETS[name];
    assert.equal(chords.length, 4, name);
    pattern.forEach((column, step) => {
      const chord = chords[Math.floor(step / 4)];
      const size = chord.endsWith("7") ? 4 : 3;
      assert.equal(column.filter(Boolean).length, step % 4 === 0 ? size : 0, name + " step " + step);
    });
  }
});

test("pop triads and jazz sevenths use the right pitches within one octave", () => {
  const pitches = name => theory.PATTERN_PRESETS[name]
    .filter(column => column.some(Boolean))
    .map(column => theory.NOTE_NAMES.filter((note, row) => column[row]).join(" "));
  assert.deepEqual(pitches("Pop"), ["C E G", "D G B", "C E A", "C F A"]);
  assert.deepEqual(pitches("Turnaround"), ["C E G B", "C# E G A", "C D F A", "D F G B"]);
});

test("synth presets contain the keys the engine consumes", () => {
  const required = ["waveform", "attack", "decay", "sustain", "release",
                    "cutoff", "resonance", "delayTime", "delayFeedback", "delayMix"];
  Object.entries(theory.SYNTH_PRESETS).forEach(([name, preset]) => {
    required.forEach((key) => assert.ok(key in preset, name + " missing " + key));
    assert.ok(theory.WAVEFORMS.includes(preset.waveform), name + " waveform");
  });
});

test("randomPattern respects the grid size and density", () => {
  let calls = 0;
  const rng = () => { calls += 1; return 0.1; };
  const pattern = theory.randomPattern(rng);
  assert.equal(pattern.length, 16);
  assert.equal(pattern[0].length, 12);
  assert.ok(calls > 0);
});

test("every piano key from C4 to E5 has a matching pitch label", () => {
  const keys = Object.keys(theory.KEY_TO_SEMITONE);
  assert.equal(keys.length, 17);
  keys.forEach((key, offset) => {
    assert.equal(theory.keyToMidi(key, 4), 60 + offset);
    assert.equal(theory.keyHint(key), theory.NOTE_NAMES[offset % 12]);
  });
});

test("randomizing never leaves an empty pattern", () => {
  assert.ok(theory.randomPattern(() => 0.999).some(col => col.some(Boolean)));
});
