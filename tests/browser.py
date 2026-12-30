"""Optional Chromium checks for pointer, touch and audio integration."""
import math
import threading
import wave
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


def check_instrument(page, url):
    # Keep the real synthesis graph. Observe the frequencies sent to its oscillators.
    page.add_init_script("""
        window.strikes = [];
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function(...args) {
            if (this.context instanceof AudioContext) strikes.push(this.frequency.value);
            return start.apply(this, args);
        };
    """)
    page.goto(url)
    assert page.evaluate("strikes.length") == 0
    assert page.locator(".piano-key").count() == 17
    for midi in range(60, 77):
        key = page.locator(f'[data-midi="{midi}"]')
        box = key.bounding_box()
        # Press below the overhanging black keys.
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.8)
        page.mouse.down()
        assert page.locator(".pressed").get_attribute("data-midi") == str(midi)
        page.mouse.up()
        assert page.locator(".pressed").count() == 0
    strikes = page.evaluate("strikes")
    assert len(strikes) == 17
    for midi, frequency in enumerate(strikes, 60):
        assert math.isclose(frequency, 440 * 2 ** ((midi - 69) / 12), abs_tol=0.01)
    page.wait_for_selector("#audioState.live")

    page.fill("#bpm", "120")
    page.press("#bpm", "Enter")
    page.click("#playButton")
    page.wait_for_selector(".seq-cell.playing")
    page.keyboard.press("Space")
    assert page.locator(".playing").count() == 0
    check_export(page, 1)

    page.select_option("#sounds", "Soft Keys")
    page.select_option("#bars", "2")
    page.select_option("#progressions", "Pop")
    assert page.locator('#patternChips [aria-pressed="true"]').count() == 0
    assert page.locator('.seq-cell[aria-pressed="true"]').count() == 12
    page.keyboard.press("Space")
    page.wait_for_function("document.querySelector('#currentChord').textContent === 'C'")
    page.wait_for_function("document.querySelector('#currentChord').textContent === 'G'")
    page.keyboard.press("Space")
    assert page.text_content("#currentChord") == ""
    check_export(page, 2)

    page.select_option("#progressions", "Turnaround")
    page.select_option("#bars", "4")
    page.reload()
    assert page.input_value("#sounds") == "Soft Keys"
    assert page.input_value("#bars") == "4"
    assert page.input_value("#progressions") == "Turnaround"
    assert page.locator('.seq-cell[aria-pressed="true"]').count() == 16
    check_export(page, 4)

    page.focus("#progressions")
    page.keyboard.press("Home")
    page.keyboard.press("ArrowDown")
    assert page.input_value("#progressions") == "Minor Pop"
    page.keyboard.press("Tab")
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")
    assert page.input_value("#bars") == "1"


def check_export(page, bars):
    with page.expect_download() as result:
        page.click("#export")
    with wave.open(str(result.value.path())) as audio:
        assert audio.getframerate() == 44100 and audio.getnframes() == 88200 * bars
        assert audio.getsampwidth() == 2 and audio.getnchannels() == 1
        for _ in range(4):
            assert any(audio.readframes(audio.getnframes() // 4))


def check_touch(page, url):
    page.goto(url)
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.tap('[data-midi="60"]')
    page.wait_for_selector("#scope:not(.preview)")
    page.select_option("#progressions", "Minor Pop")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.tap('[data-page="1"]')
    assert page.locator(".seq-cell:visible").count() == 96
    cell = page.locator('.seq-cell[data-step="15"][data-row="11"]')
    before = cell.get_attribute("aria-pressed")
    cell.tap()
    assert cell.get_attribute("aria-pressed") != before
    assert page.input_value("#progressions") == ""
    page.tap("#undo")
    assert cell.get_attribute("aria-pressed") == before
    assert page.input_value("#progressions") == "Minor Pop"
    page.tap("#redo")
    assert page.input_value("#progressions") == ""
    page.select_option("#progressions", "Minor Pop")
    assert cell.get_attribute("aria-pressed") == before
    page.tap("#patternChips button:has-text('Pulse')")
    assert page.input_value("#progressions") == ""
    page.tap("#undo")
    assert page.input_value("#progressions") == "Minor Pop"
    page.tap("#clearPattern")
    page.reload()
    assert page.locator('.seq-cell[aria-pressed="true"]').count() == 0


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parents[1]))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as runner:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        browser = runner.chromium.launch(channel="chromium", args=["--mute-audio"])
        errors = []
        for check, width in [(check_instrument, 1366), (check_touch, 375)]:
            page = browser.new_page(viewport={"width": width, "height": 820}, has_touch=width < 600)
            page.on("pageerror", lambda error: errors.append(error))
            check(page, url)
            assert not errors, errors
            page.close()
        browser.close()
        server.shutdown()
    print("Desktop and touch checks passed.")
