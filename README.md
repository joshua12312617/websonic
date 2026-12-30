# WebSonic

[Open WebSonic](https://joshua12312617.github.io/websonic/) to play a polyphonic synthesizer, build a 16-step loop and watch its waveform on the oscilloscope. Everything runs in your browser using the Web Audio API and plain JavaScript.

[![JavaScript](https://img.shields.io/badge/javascript-ES6%2B-blue)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[![WebSonic playing C4 with the Warm Pad preset, showing the waveform, keyboard and synthesizer controls](docs/synth.png)](https://joshua12312617.github.io/websonic/)

## Try the instrument

1. Start with your device volume low. Click a piano key or hold `A` to play a note. Browsers require a user gesture to start audio.
2. Try **Warm Pad** and **Pluck** on the same key. Listen for the difference in how quickly the sound starts and fades.
3. Click a cell in the grid. Each column is one step in time, and each row is a pitch. You can turn on several cells in a single column.
4. Choose **Play pattern**. The highlighted column moves through the loop. Change the tempo or toggle cells while it plays. Press `Space` to stop.

**If the loop is silent**, check for lit cells. The grid is empty on first use. Click a cell or load a pattern preset, then start playback. If the keyboard works while the header still says **audio sleeping**, start and stop the sequencer to refresh the indicator. If you hear nothing, check the **Volume** slider and the tab's mute setting.

## Controls

| Input | Action |
| --- | --- |
| `A W S E D F T G Y H U J K O L P ;` | Play notes from low to high using the computer keyboard |
| `Z` / `X` | Move the base octave down / up, from C2 to C6 |
| `Space` | Start or stop the sequencer |
| Piano key | Press and hold with a mouse or touch |
| Grid cell | Toggle a note at one step |
| Tempo | Set playback speed from 60 to 180 BPM |
| Randomize / Clear | Replace the current pattern with a random or empty grid |

## Shape the sound

- **Waveform** selects sawtooth, square, triangle or sine.
- **Attack, decay, sustain and release** control the volume over the lifetime of a note.
- **Cutoff and resonance** change the low-pass filter. **Delay** adds repeating echoes.
- Sound presets change the synth settings. Pattern presets replace the notes in the grid.

WebSonic saves settings and the current pattern in `localStorage`. Return using the same browser profile and site address. Loading a pattern or clearing the grid also updates the saved state.

## Run locally

Use any static server. With Git and Python 3 installed, run these commands and open <http://127.0.0.1:8000/>.

```sh
git clone https://github.com/joshua12312617/websonic.git
cd websonic
python -m http.server 8000 --bind 127.0.0.1
```

No build or package installation is required. Stop the server with `Ctrl+C`.

## How it works

[app.js](js/app.js) handles input and saves state. [theory.js](js/theory.js) maps keys to pitches and validates patterns. The [sequencer](js/sequencer.js) schedules notes slightly ahead using the audio clock. The [audio engine](js/audio-engine.js) creates voices, applies effects and feeds the [oscilloscope](js/visualizer.js).

Run the [logic tests](tests/theory.test.js) with a recent Node.js release (tested with Node 24).

```sh
node --test tests/theory.test.js
```

The tests cover frequency conversion, keyboard mappings, presets and pattern storage. To check the browser audio path, play a note and watch the oscilloscope, then start and stop the sequencer.

## License

[MIT](LICENSE)
