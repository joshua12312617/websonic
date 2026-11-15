/* WebSonic — UI wiring: state, controls, piano, sequencer grid, persistence. */
(function () {
  "use strict";

  var theory = window.WebSonicTheory;
  var STORAGE_KEY = "websonic.v1";
  var STEPS = 16;
  var ROWS = 12;

  var DEFAULTS = {
    waveform: "sawtooth",
    attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.4,
    cutoff: 1800, resonance: 1.5,
    delayTime: 0.3, delayFeedback: 0.3, delayMix: 0.2,
    volume: 0.7, bpm: 112, baseOctave: 4,
    pattern: theory.emptyPattern(STEPS, ROWS),
  };

  function loadState() {
    var parsed = null;
    try {
      parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) { parsed = null; }
    if (!parsed || typeof parsed !== "object") return Object.assign({}, DEFAULTS);
    var state = Object.assign({}, DEFAULTS, parsed);
    var pattern = theory.parsePattern(
      JSON.stringify(state.pattern), STEPS, ROWS
    );
    state.pattern = pattern || theory.emptyPattern(STEPS, ROWS);
    return state;
  }

  var state = loadState();
  var engine = new window.SynthEngine();
  engine.updateSettings(state);

  var sequencer = new window.Sequencer(engine, {
    pattern: state.pattern,
    bpm: state.bpm,
    baseOctave: state.baseOctave,
    onStep: highlightStep,
  });

  var saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) { /* storage unavailable — ignore */ }
    }, 200);
  }

  /* ------------------------------------------------------------- DOM helpers */

  function $(id) { return document.getElementById(id); }

  var sliderSpecs = {
    envelopeSliders: [
      ["attack", "Attack", 0, 2, 0.01, "s"],
      ["decay", "Decay", 0, 2, 0.01, "s"],
      ["sustain", "Sustain", 0, 1, 0.01, ""],
      ["release", "Release", 0.01, 3, 0.01, "s"],
    ],
    filterSliders: [
      ["cutoff", "Cutoff", 100, 8000, 10, "Hz"],
      ["resonance", "Resonance", 0.1, 20, 0.1, "Q"],
    ],
    fxSliders: [
      ["delayTime", "Delay time", 0.05, 0.8, 0.01, "s"],
      ["delayFeedback", "Feedback", 0, 0.9, 0.01, ""],
      ["delayMix", "Delay mix", 0, 1, 0.01, ""],
      ["volume", "Volume", 0, 1, 0.01, ""],
    ],
  };

  function makeSlider(field, spec) {
    var key = spec[0], label = spec[1], min = spec[2], max = spec[3],
        step = spec[4], unit = spec[5];
    var wrap = document.createElement("div");
    wrap.className = "slider-field";
    var labelEl = document.createElement("label");
    labelEl.innerHTML = "<span>" + label + "</span><output id=\"" + key + "Value\"></output>";
    var input = document.createElement("input");
    input.type = "range";
    input.id = key;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(state[key]);
    input.setAttribute("aria-label", label);
    wrap.appendChild(labelEl);
    wrap.appendChild(input);
    field.appendChild(wrap);
    var output = labelEl.querySelector("output");
    function refresh() {
      var value = parseFloat(input.value);
      state[key] = value;
      output.textContent = key === "cutoff"
        ? Math.round(value) + unit
        : value.toFixed(2) + (unit ? " " + unit : "");
      engine.updateSettings(state);
      persist();
    }
    input.addEventListener("input", refresh);
    refresh();
  }

  function buildSliders() {
    Object.keys(sliderSpecs).forEach(function (containerId) {
      var container = $(containerId);
      sliderSpecs[containerId].forEach(function (spec) {
        makeSlider(container, spec);
      });
    });
    var bpmInput = $("bpm");
    bpmInput.value = String(state.bpm);
    function refreshBpm() {
      state.bpm = parseFloat(bpmInput.value);
      $("bpmValue").textContent = String(state.bpm);
      sequencer.setBpm(state.bpm);
      persist();
    }
    bpmInput.addEventListener("input", refreshBpm);
    refreshBpm();
  }

  /* -------------------------------------------------------------------- piano */

  var pressedKeys = new Set();
  var heldNotes = new Map(); // computer key -> midi note currently sounding

  function renderPiano() {
    var piano = $("piano");
    piano.replaceChildren();
    var semitones = 13; // one octave plus the closing C
    for (var i = 0; i < semitones; i++) {
      var midi = (state.baseOctave + 1) * 12 + i;
      var name = theory.midiToNoteName(midi);
      var isBlack = name.indexOf("#") !== -1;
      var key = document.createElement("button");
      key.className = "piano-key" + (isBlack ? " black" : "");
      key.type = "button";
      key.dataset.midi = String(midi);
      key.setAttribute("aria-label", "Play " + name + (state.baseOctave + Math.floor(i / 12)));
      var label = document.createElement("span");
      label.className = "key-label";
      label.textContent = name + (state.baseOctave + Math.floor(i / 12));
      key.appendChild(label);
      var down = function () {
        key.classList.add("pressed");
        engine.noteOn(theory.midiToFrequency(midi));
      };
      var up = function () {
        key.classList.remove("pressed");
        engine.noteOff(theory.midiToFrequency(midi));
      };
      key.addEventListener("pointerdown", function (event) {
        event.preventDefault();
        key.setPointerCapture(event.pointerId);
        down();
      });
      key.addEventListener("pointerup", up);
      key.addEventListener("pointercancel", up);
      key.addEventListener("pointerleave", function (event) {
        if (event.buttons === 0) up();
      });
      piano.appendChild(key);
    }
    $("octaveLabel").textContent = "C" + state.baseOctave;
  }

  function setOctave(delta) {
    state.baseOctave = Math.min(6, Math.max(2, state.baseOctave + delta));
    sequencer.setBaseOctave(state.baseOctave);
    renderPiano();
    persist();
  }

  /* --------------------------------------------------------------- keyboard */

  function computerKeyDown(event) {
    if (event.repeat) return;
    var key = event.key.toLowerCase();
    if (key === "z") { setOctave(-1); event.preventDefault(); return; }
    if (key === "x") { setOctave(1); event.preventDefault(); return; }
    if (event.code === "Space") { toggleTransport(); event.preventDefault(); return; }
    var midi = theory.keyToMidi(key, state.baseOctave);
    if (midi === null) return;
    event.preventDefault();
    var frequency = theory.midiToFrequency(midi);
    pressedKeys.add(key);
    heldNotes.set(key, midi);
    highlightComputerKey(key, true);
    engine.noteOn(frequency);
  }

  function computerKeyUp(event) {
    var key = event.key.toLowerCase();
    if (!pressedKeys.has(key)) return;
    pressedKeys.delete(key);
    var midi = heldNotes.get(key);
    heldNotes.delete(key);
    highlightComputerKey(key, false);
    engine.noteOff(theory.midiToFrequency(midi));
  }

  function highlightComputerKey(key, on) {
    var midi = theory.keyToMidi(key, state.baseOctave);
    if (midi === null) return;
    var element = document.querySelector(
      '.piano-key[data-midi="' + midi + '"]'
    );
    if (element) element.classList.toggle("pressed", on);
  }

  /* -------------------------------------------------------------- sequencer */

  var seqCells = [];
  var stepCells = new Array(STEPS); // step -> array of 12 row cells

  function buildGrid() {
    var grid = $("seqGrid");
    grid.replaceChildren();
    seqCells = [];
    for (var step = 0; step < STEPS; step++) stepCells[step] = new Array(ROWS);
    for (var row = 0; row < ROWS; row++) {
      var label = document.createElement("div");
      label.className = "seq-row-label";
      label.textContent = theory.NOTE_NAMES[row];
      grid.appendChild(label);
      for (var step = 0; step < STEPS; step++) {
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "seq-cell";
        if (step % 4 === 0) cell.classList.add("beat-" + ((step / 4) % 4 + 1));
        cell.dataset.step = String(step);
        cell.dataset.row = String(row);
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", "Step " + (step + 1) + ", note " + theory.NOTE_NAMES[row]);
        cell.addEventListener("click", function () {
          var s = Number(this.dataset.step);
          var r = Number(this.dataset.row);
          state.pattern[s][r] = !state.pattern[s][r];
          this.classList.toggle("on", state.pattern[s][r]);
          sequencer.setPattern(state.pattern);
          persist();
        });
        grid.appendChild(cell);
        seqCells.push(cell);
        stepCells[step][row] = cell;
      }
    }
    refreshGrid();
  }

  function refreshGrid() {
    seqCells.forEach(function (cell) {
      var active = state.pattern[Number(cell.dataset.step)][Number(cell.dataset.row)];
      cell.classList.toggle("on", active);
    });
  }

  var lastStep = -1;
  function highlightStep(step, playing) {
    if (step === lastStep) return;
    if (lastStep >= 0) {
      for (var row = 0; row < ROWS; row++) {
        stepCells[lastStep][row].classList.remove("playing");
      }
    }
    lastStep = step;
    if (step >= 0 && playing) {
      for (var r = 0; r < ROWS; r++) {
        stepCells[step][r].classList.add("playing");
      }
    }
  }

  function toggleTransport() {
    var playing = sequencer.toggle();
    $("playButton").classList.toggle("playing", playing);
    $("playIcon").textContent = playing ? "■" : "▶";
    $("playText").textContent = playing ? "Stop" : "Play pattern";
    updateAudioState();
  }

  /* ------------------------------------------------------- presets & buttons */

  function buildPresetChips() {
    var container = $("presetChips");
    Object.keys(theory.SYNTH_PRESETS).forEach(function (name) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = name;
      chip.addEventListener("click", function () { applySynthPreset(name); });
      container.appendChild(chip);
    });
    var patternContainer = $("patternChips");
    Object.keys(theory.PATTERN_PRESETS).forEach(function (name) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = name;
      chip.addEventListener("click", function () { applyPatternPreset(name); });
      patternContainer.appendChild(chip);
    });
  }

  function applySynthPreset(name) {
    var preset = theory.SYNTH_PRESETS[name];
    Object.keys(preset).forEach(function (key) {
      state[key] = preset[key];
      var input = $(key);
      if (input) {
        input.value = String(preset[key]);
        input.dispatchEvent(new Event("input"));
      }
    });
    document.querySelectorAll(".wave-button").forEach(function (button) {
      button.classList.toggle("active", button.dataset.wave === state.waveform);
    });
    engine.updateSettings(state);
    persist();
  }

  function applyPatternPreset(name) {
    state.pattern = theory.PATTERN_PRESETS[name].map(function (row) {
      return row.slice();
    });
    sequencer.setPattern(state.pattern);
    refreshGrid();
    persist();
  }

  function updateAudioState() {
    var live = Boolean(engine.ctx);
    $("audioState").classList.toggle("live", live);
    $("audioStateText").textContent = live ? "audio live" : "audio sleeping";
  }

  /* ------------------------------------------------------------------- init */

  function init() {
    buildSliders();
    buildPresetChips();
    renderPiano();
    buildGrid();
    updateAudioState();

    $("octaveDown").addEventListener("click", function () { setOctave(-1); });
    $("octaveUp").addEventListener("click", function () { setOctave(1); });
    $("playButton").addEventListener("click", toggleTransport);
    $("randomize").addEventListener("click", function () {
      state.pattern = theory.randomPattern();
      sequencer.setPattern(state.pattern);
      refreshGrid();
      persist();
    });
    $("clearPattern").addEventListener("click", function () {
      state.pattern = theory.emptyPattern(STEPS, ROWS);
      sequencer.setPattern(state.pattern);
      refreshGrid();
      persist();
    });

    document.querySelectorAll(".wave-button").forEach(function (button) {
      button.classList.toggle("active", button.dataset.wave === state.waveform);
      button.addEventListener("click", function () {
        state.waveform = button.dataset.wave;
        document.querySelectorAll(".wave-button").forEach(function (other) {
          other.classList.toggle("active", other === button);
        });
        engine.updateSettings(state);
        persist();
      });
    });

    document.addEventListener("keydown", computerKeyDown);
    document.addEventListener("keyup", computerKeyUp);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) engine.allNotesOff();
    });

    window.createVisualizer($("scope"), engine).start();
    updateAudioState();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
