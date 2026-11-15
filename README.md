# WebSonic

**A browser synthesizer and step sequencer** built entirely with the Web
Audio API and vanilla HTML/CSS/JavaScript — no libraries, no frameworks, no
build step.

Play it with your computer keyboard, shape the sound with a full ADSR
envelope, a resonant low-pass filter, and a feedback delay, then loop a
16-step pattern while the oscilloscope shows what you're hearing.

[![JavaScript](https://img.shields.io/badge/javascript-ES6%2B-blue)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-10%20passing-brightgreen)](tests/)

---

## What it does

- **Polyphonic synth engine** (Web Audio API): sawtooth / square / triangle /
  sine oscillators, per-voice ADSR gain envelopes, resonant low-pass filter,
  shared feedback delay, master volume
- **Computer-keyboard performance**: `A W S E D F T G Y H U J K O L P ;` play
  the notes; `Z`/`X` shift octaves; `Space` toggles the sequencer
- **On-screen piano** with pressed-key highlighting and key hints
- **16-step sequencer** with lookahead scheduling — notes are queued against
  the precise audio clock, so timing never depends on the main thread's jitter
  (the classic "tale of two clocks" pattern)
- **Oscilloscope** rendered on canvas from a realtime analyser node
- **Sound presets** (Warm Pad, Retro Lead, Pluck, Sub Bass) and **pattern
  presets** (Pulse, Arpeggio, Drift) plus randomize/clear
- **Persistence**: settings and pattern survive reloads via localStorage
- **Keyboard-first and responsive** — works on touch, mouse, and keyboard

## Run it

> **Try it live:** <https://joshua12312617.github.io/websonic/>

Serve the folder with any static server (the app has no build step):

```sh
cd js-websonic
python -m http.server 8000
```

Then open <http://localhost:8000>. Browsers require a user gesture before
audio can start — click anywhere or press a key, and the status dot in the
header turns green ("audio live").

## Controls

| Input | Action |
|---|---|
| `A W S E D F T G Y H U J K O L P ;` | play notes (piano layout) |
| `Z` / `X` | octave down / up |
| `Space` | play / stop the sequencer |
| Click a piano key | play that note |
| Click a grid cell | toggle that step's note |
| Sliders | ADSR, filter, delay, volume, tempo |
| Preset chips | load a sound or pattern preset |

## Architecture

```text
index.html            the app shell
style.css             dark hardware-inspired theme, fully responsive
js/
├── theory.js         pure music logic: MIDI frequencies, keyboard mapping,
│                     patterns, presets (no DOM/AudioContext — unit-tested)
├── audio-engine.js   the Web Audio graph: voices, envelopes, filter, delay,
│                     analyser
├── sequencer.js      16-step scheduler with audio-clock lookahead
├── visualizer.js     canvas oscilloscope (requestAnimationFrame loop)
└── app.js            UI wiring, state, keyboard/piano input, persistence
tests/theory.test.js  10 unit tests run with Node's built-in test runner
```

The modules are deliberately split along a testable boundary: everything
mathematical lives in `theory.js` and is exercised by real unit tests, while
the audio and UI layers stay thin and browser-only.

## Development

```sh
node --test "tests/**/*.test.js"
```

The tests cover equal-temperament frequencies, note/keyboard mappings, pattern
serialization and recovery from corrupted storage, preset integrity, and the
randomizer's output shape. No dependencies to install — Node's built-in test
runner does everything.

## Ideas to extend

- MIDI controller input via the Web MIDI API
- A second oscillator with detune, and a filter envelope
- Swing/shuffle, pattern chaining (A/B), and per-step velocity
- Export patterns as JSON, or render audio with OfflineAudioContext
- A tiny step-sequencer visualizer in the canvas

## License

MIT — see [LICENSE](LICENSE).
