# WebSonic

[Play WebSonic](https://joshua12312617.github.io/websonic/) to try a sound, build a 16-step loop and download it as a WAV file. The synthesizer runs entirely in your browser using the Web Audio API and plain JavaScript.

[![JavaScript](https://img.shields.io/badge/javascript-ES6%2B-blue)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[![WebSonic playing C4 with Soft Keys and the two-bar Pop progression](docs/synth.png)](https://joshua12312617.github.io/websonic/)

## Make your first loop

1. Start with your device volume low. Hold **A** or touch the leftmost white key. At octave 4 the display should read **C4 · 261.6 Hz**. Slide across the keys or hold several at once to play a chord.
2. Choose **Pulse** and press **Play**. The highlighted column follows the beat. At **1 bar**, each column lasts a sixteenth note and each row represents one pitch. Switch to **Arpeggio** or **Drift** while the loop plays.
3. Click or tap a cell to toggle a note. Drag from an empty cell to draw, or from a lit cell to erase. One **Undo** reverses the whole stroke. On narrow screens, use **Steps 1–8** and **Steps 9–16** to edit the two halves of the same loop.
4. Switch from **Warm Pad** to **Pluck** and listen to how quickly each note starts and fades. Drag a dial up or down, hold **Shift** for finer adjustments, or double-click to restore its preset value.
5. Choose **Export WAV**. The file contains one full loop with your current sound, effects, tempo and volume. At 120 BPM each bar lasts two seconds. The export uses 44.1 kHz, 16-bit mono PCM and excludes live keyboard playing.

New sessions start with **Warm Pad** and **Pulse**. Audio starts only after you interact with the instrument. The scope shows a labeled preview when idle and switches to the actual output when sound is playing.

## Try a chord progression

In **Step sequencer**, open **Chord progressions** and choose **Pop**. Set the loop to **2 bars**, choose **Soft Keys** under **Sound design**, and press **Play**. Watch the chord beside the step counter change from C to G to Am to F. Try **Turnaround** with **Jazz Organ**, **Minor Pop** with **Glass Bell**, or **Classic Rock** with **Synth Brass**.

The 12 progressions put chords on steps **1, 5, 9 and 13**. All notes fit into one octave, so the lowest note can be different from the chord root. Edit any note in the grid or use **Undo** to restore the previous pattern. The menu shows the preset name whenever the notes match it.

The loop length applies to all patterns and keeps the same 16 columns and BPM.

| Loop length | Each step | Chord changes |
| --- | --- | --- |
| 1 bar | Sixteenth note | Every beat |
| 2 bars | Eighth note | Every two beats |
| 4 bars | Quarter note | Every bar |

## Controls

| Input | Action |
| --- | --- |
| `A W S E D F T G Y H U J K O L P ;` | Play from C4 to E5 at the default octave |
| `Z` / `X` | Move the base octave down or up, from C2 to C6 |
| `Space` | Play or stop the pattern |
| `Esc` | Stop the sequencer and release held notes, or close help |
| Arrow keys, then `Enter` | Move through the focused grid and toggle the selected cell |
| `Ctrl` or `⌘` + `Z` | Undo a pattern edit, including **Randomize** or **Clear** |
| `Ctrl` or `⌘` + `Shift` + `Z` | Redo a pattern edit |
| `?` | Open the shortcut guide |
| BPM | Type a tempo from 60 to 180 or use the minus and plus buttons |
| Speaker | Mute or restore live output without changing export volume |

## Shape the sound

- **Saw**, **Square**, **Tri** and **Sine** select the oscillator waveform.
- **Attack** and **Decay** set how fast a note rises and falls to its **Sustain** level. **Release** controls the fade after you let go.
- **Cutoff** removes higher frequencies. **Resonance** emphasizes frequencies near the cutoff.
- **Delay** controls echo spacing, feedback and the amount mixed into the output.

The browser saves the current pattern and settings in local storage when available. Return to the same address and browser profile to continue. Undo history lasts for the current page session. Switching to a hidden tab stops playback.

**If the loop is silent**, try a piano key, check the speaker button and tab volume, and look for lit cells. A previously cleared grid stays empty until you add notes or choose a pattern. If the indicator still says **Enable audio**, click it and check your browser's sound permissions.

## Run locally

With Git and Python 3 installed, run these commands and open <http://127.0.0.1:8000/>.

```sh
git clone https://github.com/joshua12312617/websonic.git
cd websonic
python -m http.server 8000 --bind 127.0.0.1
```

No build or package installation is required to play. Stop the server with `Ctrl+C`.

## How it works

[App controls](js/app.js) handle pointer and keyboard input, history and storage. [Music theory helpers](js/theory.js) map pitches and validate patterns. The [sequencer](js/sequencer.js) schedules notes against the audio clock and updates the playhead when each step is due. The [audio engine](js/audio-engine.js) creates one voice per strike and feeds the [oscilloscope](js/visualizer.js). The [WAV exporter](js/export.js) renders the same signal chain offline, allowing earlier echoes to carry into the first step.

## Tests

Run `npm test` with a recent Node.js release (tested with Node 24). The [theory tests](tests/theory.test.js) and [audio tests](tests/audio.test.js) cover note mappings, pattern storage, envelope timing, overlapping voices, playback scheduling and WAV encoding.

For an optional [browser check](tests/browser.py), run the following in a Python virtual environment. This starts a temporary local server, checks the pitch of every piano key, tests touch editing and verifies that a WAV download contains audio.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

## License

[MIT](LICENSE)
