/* The piano, sound editor and sequencer share one local instrument state. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const theory = window.WebSonicTheory;
  const storageKey = "websonic.v1";
  const sounds = Object.keys(theory.SYNTH_PRESETS);
  const soundKeys = Object.keys(theory.SYNTH_PRESETS[sounds[0]]);
  const noteKeys = Object.keys(theory.KEY_TO_SEMITONE);
  const copy = pattern => pattern.map(column => column.slice());
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const seconds = x => x < 1 ? Math.round(x * 1000) + " ms" : x.toFixed(2) + " s";
  const percent = x => Math.round(100 * x) + "%";
  const hz = x => x < 1000 ? x + " Hz" : (x / 1000).toFixed(2) + " kHz";
  const specs = [
    ["envelope", "attack", "Attack", 0, 2, 0.005, seconds],
    ["envelope", "decay", "Decay", 0, 2, 0.01, seconds],
    ["envelope", "sustain", "Sustain", 0, 1, 0.01, percent],
    ["envelope", "release", "Release", 0.01, 3, 0.01, seconds],
    ["filter", "cutoff", "Cutoff", 100, 8000, 10, hz],
    ["filter", "resonance", "Resonance", 0.1, 20, 0.1, x => x.toFixed(1) + " Q"],
    ["delay", "delayTime", "Time", 0.05, 0.8, 0.01, seconds],
    ["delay", "delayFeedback", "Feedback", 0, 0.9, 0.01, percent],
    ["delay", "delayMix", "Mix", 0, 1, 0.01, percent],
  ];
  let noticeTimer;
  function notify(message) {
    clearTimeout(noticeTimer);
    $("notice").hidden = false;
    $("notice").textContent = message;
    noticeTimer = setTimeout(() => { $("notice").hidden = true; }, 3300);
  }

  function loadState() {
    const initial = {
      ...theory.SYNTH_PRESETS["Warm Pad"], sound: "Warm Pad", volume: 0.55,
      bpm: 112, bars: 1, baseOctave: 4, pattern: copy(theory.PATTERN_PRESETS.Pulse)
    };
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      if (!data || typeof data !== "object") return initial;
      for (const [, key, , min, max] of specs) {
        if (Number.isFinite(data[key])) initial[key] = clamp(data[key], min, max);
      }
      if (Number.isFinite(data.volume)) initial.volume = clamp(data.volume, 0, 1);
      if (Number.isFinite(data.bpm)) initial.bpm = clamp(Math.round(data.bpm), 60, 180);
      if ([1, 2, 4].includes(data.bars)) initial.bars = data.bars;
      if (Number.isInteger(data.baseOctave)) initial.baseOctave = clamp(data.baseOctave, 2, 6);
      if (theory.WAVEFORMS.includes(data.waveform)) initial.waveform = data.waveform;
      if (sounds.includes(data.sound)) initial.sound = data.sound;
      else initial.sound = sounds.find(name => matchesSound(initial, name)) || initial.sound;
      initial.pattern = theory.parsePattern(JSON.stringify(data.pattern)) || initial.pattern;
    } catch { notify("Could not restore saved settings. Using a fresh instrument."); }
    return initial;
  }
  const state = loadState();
  let saveTimer, storageWarning = false;
  function save() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(storageKey, JSON.stringify(state)); }
    catch {
      if (!storageWarning) notify("Storage unavailable. Changes will only last in this tab.");
      storageWarning = true;
    }
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 100);
  }
  window.addEventListener("pagehide", save);

  // Audio can only start inside a user gesture. Track actual context state.
  const engine = new window.SynthEngine(state, audioState);
  const sequencer = new window.Sequencer(engine, state, highlight);
  let muted = false;
  function audioState(status) {
    const running = status === "running";
    $("audioState").classList.toggle("live", running);
    $("audioStateText").textContent = running ? "Audio on" : "Enable audio";
    $("audioState").title = running ? "Audio engine running" : "Enable audio";
    if (status === "blocked") {
      stopAll();
      notify("Audio is blocked. Enable sound for this tab and try again.");
    }
  }
  function enable() {
    try { engine.ensureContext(); return true; }
    catch (error) { notify(error.message); return false; }
  }
  $("audioState").onclick = enable;
  function refreshVolume() {
    const value = muted ? 0 : state.volume;
    $("volume").value = value;
    $("volume").style.setProperty("--level", percent(value));
    $("volumeValue").textContent = percent(value);
    $("mute").querySelector("use").setAttribute("href", value ? "#i-volume" : "#i-mute");
    const label = value ? "Mute" : "Unmute";
    $("mute").setAttribute("aria-label", label);
    $("mute").title = label;
    engine.updateSettings({ volume: value });
  }
  $("mute").onclick = () => {
    if (!state.volume) { state.volume = 0.55; muted = false; persist(); }
    else muted = !muted;
    refreshVolume();
  };
  $("volume").oninput = event => {
    state.volume = event.target.valueAsNumber;
    muted = false;
    refreshVolume();
    persist();
  };

  // Native ranges preserve arrow-key and screen-reader support on rotary dials.
  const refreshDials = [];
  function matchesSound(settings, name) {
    return soundKeys.every(key => settings[key] === theory.SYNTH_PRESETS[name][key]);
  }
  function showSound() {
    $("sounds").value = state.sound;
    const changed = !matchesSound(state, state.sound);
    $("resetSound").hidden = !changed;
    for (const button of $("waveformSelect").children) {
      button.setAttribute("aria-pressed", button.dataset.wave === state.waveform);
    }
    refreshDials.forEach(refresh => refresh());
  }
  function changeSound(name) {
    state.sound = name;
    const patch = theory.SYNTH_PRESETS[name];
    Object.assign(state, patch);
    engine.updateSettings(patch);
    showSound();
    persist();
  }
  function editSound(key, value) {
    state[key] = value;
    engine.updateSettings({ [key]: value });
    showSound();
    persist();
  }
  function makeDial([group, key, label, min, max, step, format]) {
    const field = document.createElement("div");
    field.className = "field";
    field.innerHTML = '<label for="' + key + '">' + label + '</label>' +
      '<div class="knob"><div class="cap"></div><input type="range"></div><output></output>';
    const input = field.querySelector("input");
    const output = field.querySelector("output");
    Object.assign(input, { id: key, min, max, step });
    output.htmlFor.add(key);
    const accessible = group === "delay" ? "Delay " + label.toLowerCase() : label;
    input.setAttribute("aria-label", accessible);
    input.title = accessible + " · Drag to adjust · Double-click to reset";
    refreshDials.push(() => {
      input.value = state[key];
      const value = input.valueAsNumber;
      field.style.setProperty("--turn", 270 * (value - min) / (max - min) + "deg");
      output.textContent = format(value);
      input.setAttribute("aria-valuetext", output.textContent);
    });
    input.oninput = () => editSound(key, input.valueAsNumber);
    let drag;
    input.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      input.setPointerCapture(event.pointerId);
      drag = { x: event.clientX, y: event.clientY, value: state[key] };
    };
    input.onpointermove = event => {
      if (!drag || !input.hasPointerCapture(event.pointerId)) return;
      const distance = drag.y - event.clientY + event.clientX - drag.x;
      input.value = drag.value + distance * (max - min) / (event.shiftKey ? 800 : 150);
      if (state[key] !== input.valueAsNumber) input.oninput();
    };
    input.onlostpointercapture = () => { drag = null; };
    input.ondblclick = () => editSound(key, theory.SYNTH_PRESETS[state.sound][key]);
    $(group).append(field);
  }
  // Return pointer users to the piano shortcuts. Keep keyboard focus so
  // the arrow keys can move through more than one option.
  for (const select of document.querySelectorAll(".picker select")) {
    select.addEventListener("change", () => {
      if (!select.matches(":focus-visible")) select.blur();
    });
  }
  sounds.forEach(name => $("sounds").add(new Option(name, name)));
  $("sounds").onchange = event => changeSound(event.target.value);
  $("prevSound").onclick = () => changeSound(sounds[(sounds.indexOf(state.sound) + sounds.length - 1) % sounds.length]);
  $("nextSound").onclick = () => changeSound(sounds[(sounds.indexOf(state.sound) + 1) % sounds.length]);
  $("resetSound").onclick = () => changeSound(state.sound);
  for (const button of $("waveformSelect").children) {
    button.onclick = () => editSound("waveform", button.dataset.wave);
  }
  specs.forEach(makeDial);

  // Keep one voice per physical input. Two fingers can hold separate keys.
  const held = new Map();
  const piano = $("piano");
  function showHeld() {
    const notes = [...held.values()].map(entry => entry.midi);
    for (const key of piano.children) key.classList.toggle("pressed", notes.includes(+key.dataset.midi));
    const last = notes.at(-1);
    $("signal").textContent = last === undefined ? "" :
      noteName(last) + "  ·  " + theory.midiToFrequency(last).toFixed(1) + " Hz";
  }
  function noteName(midi) {
    return theory.midiToNoteName(midi) + (Math.floor(midi / 12) - 1);
  }
  function release(id) {
    if (!held.has(id)) return;
    const { voice } = held.get(id);
    // A quick tap may begin and end in the same audio render quantum.
    engine.noteOff(voice, Math.max(engine.ctx.currentTime, voice.time + 0.080));
    held.delete(id);
    showHeld();
  }
  function strike(id, midi) {
    if (held.get(id)?.midi === midi) return;
    release(id);
    if (!enable()) return;
    const voice = engine.noteOn(theory.midiToFrequency(midi));
    held.set(id, { voice, midi });
    showHeld();
  }
  function setOctave(delta) {
    state.baseOctave = clamp(state.baseOctave + delta, 2, 6);
    $("octaveLabel").textContent = state.baseOctave;
    $("octaveDown").disabled = state.baseOctave === 2;
    $("octaveUp").disabled = state.baseOctave === 6;
    for (const key of piano.children) {
      const midi = theory.keyToMidi(key.dataset.hint, state.baseOctave);
      key.dataset.midi = midi;
      key.setAttribute("aria-label", "Play " + noteName(midi));
      key.title = noteName(midi) + " (" + key.dataset.hint + ")";
      key.firstChild.textContent = midi % 12 === 0 ? noteName(midi) : "";
    }
    showHeld();
    if (delta) persist();
  }
  let whites = 0;
  for (const hint of noteKeys) {
    const key = document.createElement("button");
    const black = theory.keyHint(hint).includes("#");
    key.className = "piano-key " + (black ? "black" : "white");
    key.dataset.hint = hint.toUpperCase();
    key.innerHTML = "<small></small><span>" + key.dataset.hint + "</span>";
    if (black) key.style.left = whites * 10 + "%";
    else whites++;
    // Assistive technology and keyboard activation can trigger click without
    // a pointer event. Play a short strike in that case.
    key.onclick = event => {
      if (event.detail) return;
      const id = "click-" + hint;
      strike(id, +key.dataset.midi);
      const entry = held.get(id);
      setTimeout(() => { if (held.get(id) === entry) release(id); }, 250);
    };
    piano.append(key);
  }
  $("octaveDown").onclick = () => setOctave(-1);
  $("octaveUp").onclick = () => setOctave(1);
  piano.onpointerdown = e => {
    if (e.button !== 0) return;
    const key = e.target.closest(".piano-key");
    if (!key) return;
    e.preventDefault();
    if (document.activeElement === $("bpm")) $("bpm").blur();
    piano.setPointerCapture(e.pointerId);
    strike(e.pointerId, +key.dataset.midi);
  };
  piano.onpointermove = e => {
    if (!piano.hasPointerCapture(e.pointerId)) return;
    const key = document.elementFromPoint(e.clientX, e.clientY)?.closest(".piano-key");
    if (key) strike(e.pointerId, +key.dataset.midi);
    else release(e.pointerId);
  };
  piano.onpointerup = piano.onpointercancel = piano.onlostpointercapture = e => release(e.pointerId);

  // The pattern is always stored as 16 columns, low pitch first. Display high
  // notes at the top, and split the view into two pages on narrow screens.
  const grid = $("seqGrid");
  const progressions = $("progressions");
  const presetNames = new Map();
  const columns = Array.from({ length: 16 }, () => []);
  const small = matchMedia("(max-width: 600px)");
  let page = 0;
  let cursor = { step: 0, row: 0 };
  let lastStep = -1;
  let painting = null;
  const undo = [], redo = [];
  const cellAt = (step, row) => columns[step][row + 1];
  function hasNotes() { return state.pattern.some(col => col.some(Boolean)); }
  function focusCell(step, row, focus = false) {
    cellAt(cursor.step, cursor.row).tabIndex = -1;
    cursor = { step, row };
    const cell = cellAt(step, row);
    cell.tabIndex = 0;
    if (focus) cell.focus({ preventScroll: true });
  }
  function showPage(index) {
    page = index;
    for (const button of document.querySelectorAll("[data-page]")) {
      button.setAttribute("aria-pressed", +button.dataset.page === index);
    }
    columns.forEach((column, step) => {
      const hidden = small.matches && Math.floor(step / 8) !== index;
      column.forEach(el => { el.hidden = hidden; });
    });
    if (small.matches) focusCell(index * 8 + cursor.step % 8, cursor.row);
  }
  function addCell(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    grid.append(el);
    return el;
  }
  addCell("span", "corner", "");
  columns.forEach((col, step) => {
    const n = addCell("span", "step-number", String(step + 1).padStart(2, "0"));
    n.dataset.step = step;
    col.push(n);
  });
  for (let row = 11; row >= 0; row--) {
    const pitch = theory.NOTE_NAMES[row];
    addCell("span", "pitch", pitch);
    columns.forEach((column, step) => {
      const cell = addCell("button", "seq-cell", "");
      cell.dataset.step = step;
      cell.dataset.row = row;
      cell.tabIndex = -1;
      cell.setAttribute("aria-label", "Step " + (step + 1) + ", note " + pitch);
      column[row + 1] = cell;
    });
  }
  function showChord() {
    const chords = theory.PROGRESSIONS[progressions.value];
    $("currentChord").textContent = chords && lastStep >= 0 ? chords[Math.floor(lastStep / 4)] : "";
  }
  function highlight(step) {
    if (lastStep >= 0) columns[lastStep].forEach(el => el.classList.remove("playing"));
    if (step >= 0) columns[step].forEach(el => el.classList.add("playing"));
    for (const button of document.querySelectorAll("[data-page]")) {
      button.classList.toggle("current", +button.dataset.page === Math.floor(step / 8));
    }
    lastStep = step;
    showChord();
    $("stepCount").textContent = step < 0 ? "16 steps" : "Step " + String(step + 1).padStart(2, "0") + " / 16";
  }
  function refreshPattern() {
    state.pattern.forEach((column, step) => column.forEach((on, row) => {
      cellAt(step, row).setAttribute("aria-pressed", on);
    }));
    // Match the notes themselves so edits, history and saved loops stay in sync.
    const name = presetNames.get(theory.serializePattern(state.pattern));
    for (const button of $("patternChips").children) {
      button.setAttribute("aria-pressed", name === button.textContent);
    }
    progressions.value = theory.PROGRESSIONS[name] ? name : "";
    showChord();
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    $("clearPattern").disabled = !hasNotes();
    $("gridHint").textContent = hasNotes() ? "Click, tap or drag to edit notes" : "Choose a pattern or draw notes to begin";
  }
  function changePattern(pattern) {
    if (theory.serializePattern(pattern) === theory.serializePattern(state.pattern)) return;
    undo.push(copy(state.pattern));
    if (undo.length > 64) undo.shift();
    redo.length = 0;
    state.pattern = pattern;
    finishEdit();
  }
  function finishEdit() {
    refreshPattern();
    persist();
    if (!hasNotes() && sequencer.playing) stopSequence();
  }
  function restore(source, target) {
    if (!source.length) return;
    target.push(copy(state.pattern));
    state.pattern = source.pop();
    finishEdit();
  }
  $("undo").onclick = () => restore(undo, redo);
  $("redo").onclick = () => restore(redo, undo);
  $("clearPattern").onclick = () => changePattern(theory.emptyPattern());
  $("randomize").onclick = () => changePattern(theory.randomPattern());
  for (const [name, pattern] of Object.entries(theory.PATTERN_PRESETS)) {
    presetNames.set(theory.serializePattern(pattern), name);
    const chords = theory.PROGRESSIONS[name];
    if (chords) {
      progressions.add(new Option(name + " · " + chords.join(" – "), name));
      continue;
    }
    const button = document.createElement("button");
    button.textContent = name;
    button.onclick = () => changePattern(copy(pattern));
    $("patternChips").append(button);
  }
  progressions.onchange = () => {
    changePattern(copy(theory.PATTERN_PRESETS[progressions.value]));
  };
  $("bars").value = state.bars;
  $("bars").onchange = event => {
    state.bars = Number(event.target.value);
    persist();
  };
  function toggleCell(cell) {
    const step = +cell.dataset.step, row = +cell.dataset.row;
    focusCell(step, row);
    const pattern = copy(state.pattern);
    pattern[step][row] = !pattern[step][row];
    changePattern(pattern);
  }
  grid.onclick = e => {
    if (e.detail === 0 && e.target.matches(".seq-cell")) toggleCell(e.target);
  };
  grid.onpointerdown = e => {
    if (e.button !== 0 || painting || !e.target.matches(".seq-cell")) return;
    e.target.focus({ preventScroll: true });
    e.preventDefault();
    grid.setPointerCapture(e.pointerId);
    toggleCell(e.target);
    painting = { id: e.pointerId, value: state.pattern[cursor.step][cursor.row], ...cursor };
  };
  grid.onpointermove = e => {
    if (painting?.id !== e.pointerId) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el?.matches(".seq-cell")) return;
    const step = +el.dataset.step, row = +el.dataset.row;
    const dx = step - painting.step, dy = row - painting.row;
    const length = Math.max(Math.abs(dx), Math.abs(dy));
    if (!length) return;
    for (let i = 1; i <= length; i++) {
      const s = painting.step + Math.round(i * dx / length);
      const r = painting.row + Math.round(i * dy / length);
      state.pattern[s][r] = painting.value;
    }
    Object.assign(painting, { step, row });
    finishEdit();
  };
  grid.onpointerup = grid.onpointercancel = grid.onlostpointercapture = e => {
    if (painting?.id === e.pointerId) painting = null;
  };
  grid.onkeydown = e => {
    if (!e.target.matches(".seq-cell") || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const step = clamp(+e.target.dataset.step + (e.key === "ArrowRight") - (e.key === "ArrowLeft"), 0, 15);
    const row = clamp(+e.target.dataset.row + (e.key === "ArrowUp") - (e.key === "ArrowDown"), 0, 11);
    if (small.matches && Math.floor(step / 8) !== page) showPage(Math.floor(step / 8));
    focusCell(step, row, true);
  };
  for (const button of document.querySelectorAll("[data-page]")) button.onclick = () => showPage(+button.dataset.page);
  small.addEventListener("change", () => showPage(Math.floor(cursor.step / 8)));

  function tempo(value) {
    const previous = state.bpm;
    state.bpm = clamp(Math.round(value), 60, 180);
    $("bpm").value = state.bpm;
    $("slower").disabled = state.bpm === 60;
    $("faster").disabled = state.bpm === 180;
    if (previous !== state.bpm) persist();
  }
  $("bpm").onchange = e => tempo(e.target.valueAsNumber || state.bpm);
  $("bpm").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  $("slower").onclick = () => tempo(state.bpm - 1);
  $("faster").onclick = () => tempo(state.bpm + 1);
  function transportUI() {
    const play = sequencer.playing;
    $("playButton").setAttribute("aria-pressed", play);
    $("playText").textContent = play ? "Stop" : "Play";
    $("playButton").querySelector("use").setAttribute("href", play ? "#i-stop" : "#i-play");
  }
  function stopSequence() { sequencer.stop(); transportUI(); }
  function stopAll() {
    stopSequence();
    engine.stopNotes();
    held.clear();
    showHeld();
    painting = null;
  }
  function toggleTransport() {
    if (sequencer.playing) return stopSequence();
    if (!hasNotes()) return notify("Choose a pattern or draw some notes first.");
    try {
      sequencer.start();
      transportUI();
    } catch (error) { notify(error.message); }
  }
  $("playButton").onclick = toggleTransport;
  $("help").onclick = () => $("shortcuts").showModal();
  $("closeHelp").onclick = () => $("shortcuts").close();
  document.addEventListener("keydown", e => {
    if ($("shortcuts").open || e.isComposing || e.altKey) return;
    if (e.key === "Escape") { stopAll(); return; }
    if (e.target.matches("select,input[type=number],textarea,[contenteditable=true]")) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "z" || key === "y") {
        e.preventDefault();
        if (e.shiftKey || key === "y") restore(redo, undo);
        else restore(undo, redo);
      }
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) toggleTransport();
      return;
    }
    if (e.repeat) return;
    if (key === "?") return $("help").click();
    if (key === "z" || key === "x") return setOctave(key === "z" ? -1 : 1);
    const midi = theory.keyToMidi(key, state.baseOctave);
    if (midi == null) return;
    e.preventDefault();
    strike(e.code || key, midi);
  });
  document.addEventListener("keyup", e => release(e.code || e.key.toLowerCase()));
  window.addEventListener("blur", () => {
    for (const id of held.keys()) release(id);
    painting = null;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { stopAll(); save(); }
  });
  $("export").onclick = async () => {
    if (!hasNotes()) return notify("Add notes before exporting a loop.");
    if (!state.volume) return notify("Raise the volume before exporting.");
    const button = $("export");
    button.disabled = true;
    button.querySelector("span").textContent = "Rendering…";
    const bpm = state.bpm;
    try {
      const data = await window.renderLoop(state);
      const url = URL.createObjectURL(new Blob([data], { type: "audio/wav" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "websonic-" + bpm + "bpm.wav";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { notify("WAV export failed. " + error.message); }
    finally { button.disabled = false; button.querySelector("span").textContent = "Export WAV"; }
  };

  showSound();
  setOctave(0);
  refreshVolume();
  tempo(state.bpm);
  refreshPattern();
  focusCell(0, 0);
  showPage(0);
  window.createVisualizer($("scope"), engine);
})();
