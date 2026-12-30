/* WebSonic — pure music logic: notes, frequencies, patterns, presets.
 * Browser-global + CommonJS dual export so Node's test runner can exercise
 * this module without a DOM or an AudioContext. */
(function (global) {
  "use strict";

  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  /* Computer-keyboard → semitone offset within the current octave. */
  var KEY_TO_SEMITONE = {
    a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
    k: 12, o: 13, l: 14, p: 15, ";": 16,
  };

  var WAVEFORMS = ["sawtooth", "square", "triangle", "sine"];

  var SYNTH_PRESETS = {
    "Warm Pad": {
      waveform: "sawtooth", attack: 0.25, decay: 0.4, sustain: 0.7, release: 1.2,
      cutoff: 1200, resonance: 1.5, delayTime: 0.45, delayFeedback: 0.42, delayMix: 0.35,
    },
    "Retro Lead": {
      waveform: "square", attack: 0.01, decay: 0.15, sustain: 0.5, release: 0.25,
      cutoff: 3200, resonance: 3.5, delayTime: 0.3, delayFeedback: 0.3, delayMix: 0.25,
    },
    Pluck: {
      waveform: "triangle", attack: 0.005, decay: 0.25, sustain: 0.0, release: 0.45,
      cutoff: 2100, resonance: 8.0, delayTime: 0.25, delayFeedback: 0.32, delayMix: 0.3,
    },
    "Sub Bass": {
      waveform: "sine", attack: 0.005, decay: 0.3, sustain: 0.4, release: 0.3,
      cutoff: 600, resonance: 1.0, delayTime: 0.25, delayFeedback: 0.0, delayMix: 0.0,
    },
    "Soft Keys": {
      waveform: "triangle", attack: 0.01, decay: 0.48, sustain: 0.32, release: 0.38,
      cutoff: 2400, resonance: 1.2, delayTime: 0.28, delayFeedback: 0.16, delayMix: 0.1,
    },
    "Jazz Organ": {
      waveform: "square", attack: 0.015, decay: 0.08, sustain: 0.82, release: 0.12,
      cutoff: 1050, resonance: 0.8, delayTime: 0.18, delayFeedback: 0, delayMix: 0,
    },
    "Glass Bell": {
      waveform: "sine", attack: 0.005, decay: 0.85, sustain: 0.05, release: 0.78,
      cutoff: 4600, resonance: 1, delayTime: 0.36, delayFeedback: 0.34, delayMix: 0.22,
    },
    "Synth Brass": {
      waveform: "sawtooth", attack: 0.055, decay: 0.18, sustain: 0.65, release: 0.22,
      cutoff: 1850, resonance: 3.2, delayTime: 0.15, delayFeedback: 0.12, delayMix: 0.08,
    },
  };

  function midiToFrequency(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function noteNameToMidi(name, octave) {
    var index = NOTE_NAMES.indexOf(name);
    if (index === -1) return null;
    return (octave + 1) * 12 + index; // C4 = MIDI 60
  }

  function midiToNoteName(midi) {
    return NOTE_NAMES[((midi % 12) + 12) % 12];
  }

  function keyToMidi(key, baseOctave) {
    var semitone = KEY_TO_SEMITONE[String(key).toLowerCase()];
    if (semitone === undefined) return null;
    return (baseOctave + 1) * 12 + semitone;
  }

  function keyHint(key) {
    return NOTE_NAMES[KEY_TO_SEMITONE[String(key).toLowerCase()] % 12] || "";
  }

  /* ------------------------------------------------------------------ pattern */

  function emptyPattern(steps, rows) {
    steps = steps || 16;
    rows = rows || 12;
    var pattern = new Array(steps);
    for (var i = 0; i < steps; i++) pattern[i] = new Array(rows).fill(false);
    return pattern;
  }

  function patternFromCells(cells, steps, rows) {
    steps = steps || 16;
    rows = rows || 12;
    var pattern = emptyPattern(steps, rows);
    cells.forEach(function (cell) {
      if (cell[0] < steps && cell[1] < rows) pattern[cell[0]][cell[1]] = true;
    });
    return pattern;
  }

  var PATTERN_PRESETS = {
    Pulse: patternFromCells([
      [0, 0], [4, 0], [8, 0], [12, 0],              // kick on every beat
      [2, 2], [6, 2], [10, 2], [14, 2],             // offbeat hats
      [0, 7], [3, 7], [6, 7], [10, 7], [12, 7],     // bass line
    ]),
    Arpeggio: patternFromCells([
      [0, 0], [1, 4], [2, 7], [3, 9], [4, 0], [5, 4], [6, 7], [7, 9],
      [8, 2], [9, 5], [10, 7], [11, 11], [12, 2], [13, 5], [14, 7], [15, 11],
    ]),
    Drift: patternFromCells([
      [1, 3], [3, 5], [6, 7], [8, 2], [10, 8], [12, 4], [14, 10], [15, 0],
    ]),
  };

  var PROGRESSIONS = {
    Pop: ["C", "G", "Am", "F"],
    "Minor Pop": ["Am", "F", "C", "G"],
    "Doo-wop": ["C", "Am", "F", "G"],
    Folk: ["G", "C", "D", "G"],
    Country: ["D", "G", "D", "A"],
    "Classic Rock": ["D", "C", "G", "D"],
    "Minor Rock": ["Am", "G", "F", "G"],
    Andalusian: ["Am", "G", "F", "E"],
    "Royal Road": ["F", "G", "Em", "Am"],
    Soul: ["Fmaj7", "Em7", "Dm7", "Cmaj7"],
    "Jazz ii–V–I": ["Dm7", "G7", "Cmaj7", "Cmaj7"],
    Turnaround: ["Cmaj7", "A7", "Dm7", "G7"],
  };

  // Strike each chord at the start of a four-step group. Fold the notes
  // into the grid's single octave so every voice remains editable.
  var intervals = {
    "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10],
    m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  };
  Object.entries(PROGRESSIONS).forEach(function ([name, chords]) {
    var pattern = emptyPattern();
    chords.forEach(function (chord, index) {
      var root = chord.match(/^[A-G]#?/)[0];
      var row = NOTE_NAMES.indexOf(root);
      intervals[chord.slice(root.length)].forEach(function (interval) {
        pattern[index * 4][(row + interval) % 12] = true;
      });
    });
    PATTERN_PRESETS[name] = pattern;
  });

  function randomPattern(rng) {
    var random = rng || Math.random;
    var pattern = emptyPattern();
    for (var step = 0; step < 16; step++) {
      var density = step % 4 === 0 ? 0.6 : 0.25;
      for (var row = 0; row < 12; row++) {
        pattern[step][row] = random() < density / 12;
      }
    }
    if (!pattern.some(column => column.some(Boolean))) pattern[0][0] = true;
    return pattern;
  }

  function serializePattern(pattern) {
    return JSON.stringify(pattern);
  }

  function parsePattern(text, steps, rows) {
    steps = steps || 16;
    rows = rows || 12;
    try {
      var parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) return null;
      var pattern = emptyPattern(steps, rows);
      for (var step = 0; step < Math.min(parsed.length, steps); step++) {
        var rowArray = parsed[step];
        if (!Array.isArray(rowArray)) continue;
        for (var row = 0; row < Math.min(rowArray.length, rows); row++) {
          pattern[step][row] = Boolean(rowArray[row]);
        }
      }
      return pattern;
    } catch (error) {
      return null;
    }
  }

  var theory = {
    NOTE_NAMES: NOTE_NAMES,
    KEY_TO_SEMITONE: KEY_TO_SEMITONE,
    WAVEFORMS: WAVEFORMS,
    SYNTH_PRESETS: SYNTH_PRESETS,
    PATTERN_PRESETS: PATTERN_PRESETS,
    PROGRESSIONS: PROGRESSIONS,
    midiToFrequency: midiToFrequency,
    noteNameToMidi: noteNameToMidi,
    midiToNoteName: midiToNoteName,
    keyToMidi: keyToMidi,
    keyHint: keyHint,
    emptyPattern: emptyPattern,
    patternFromCells: patternFromCells,
    randomPattern: randomPattern,
    serializePattern: serializePattern,
    parsePattern: parsePattern,
  };

  global.WebSonicTheory = theory;
  if (typeof module !== "undefined" && module.exports) module.exports = theory;
})(typeof window !== "undefined" ? window : globalThis);
