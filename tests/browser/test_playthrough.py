"""Browser playthrough against the real built client and a real server.

Needs the client built (`npm run build` in client/) and Playwright installed
(`pip install -r tests/requirements-browser.txt`). It drives the Chrome already on the
machine, so no browser download is needed. Skipped when any of that is missing.
"""
from __future__ import annotations

import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent
DIST = ROOT / "client" / "dist" / "index.html"

playwright_sync = pytest.importorskip("playwright.sync_api")
pytestmark = pytest.mark.skipif(not DIST.is_file(), reason="client is not built")

REDUCED = '{"reducedMotion":true,"reduceFlashes":true,"quality":"low","muted":false,"master":0.8,"music":0.9,"weather":0.8,"sfx":0.8}'
TITLES = ["The Silent Station", "The Lantern Grove", "The Echo Bridge", "The Glass Tower", "The Heart of the Bell"]


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def base_url(tmp_path_factory):
    port = free_port()
    db = tmp_path_factory.mktemp("db") / "browser.db"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "server.main:app", "--port", str(port), "--log-level", "warning"],
        cwd=ROOT, env={"DATABASE_PATH": str(db), "PATH": "/usr/bin:/bin", "USE_AI": "false"},
    )
    url = f"http://127.0.0.1:{port}"
    for _ in range(60):
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
            break
        except OSError:
            time.sleep(0.1)
    yield url
    proc.terminate()
    proc.wait(timeout=5)


@pytest.fixture(scope="module")
def browser():
    with playwright_sync.sync_playwright() as p:
        try:
            b = p.chromium.launch(channel="chrome", headless=True)
        except Exception as exc:  # no Chrome on this machine
            pytest.skip(f"Chrome is not available: {exc}")
        yield b
        b.close()


@pytest.fixture()
def page(browser, base_url):
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    # Reduced motion keeps the test quick: no intro wait, no montage, a short consequence beat.
    context.add_init_script(f"if (!localStorage.getItem('echobound.settings')) localStorage.setItem('echobound.settings', '{REDUCED}');")
    pg = context.new_page()
    errors: list[str] = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.goto(base_url)
    pg.errors = errors  # type: ignore[attr-defined]
    yield pg
    context.close()


def tap(locator):
    """Click something that may leave by itself first (a scene finishing as we reach for its Skip)."""
    try:
        locator.click(timeout=2000)
    except playwright_sync.TimeoutError:
        pass


def to_choice(page, title: str):
    """Get past whatever comes before a place's choice: the line being sung, the stair, the beats."""
    deadline = time.time() + 40
    while time.time() < deadline:
        if page.locator(".ceremony").count():
            page.keyboard.press("Escape")
        elif page.locator(".stair .beat-skip").count():
            tap(page.locator(".stair .beat-skip"))
        elif page.get_by_role("button", name="Skip to the choice").count():
            tap(page.get_by_role("button", name="Skip to the choice"))
        elif page.get_by_role("heading", name=title).count() and page.locator(".choices").count() and not page.locator(".stair").count():
            return
        page.wait_for_timeout(150)
    raise AssertionError(f"never reached the choice at {title}")


def start(page, motif="Night Window", skip_beats=True):
    page.get_by_role("button", name="Begin in quiet mode").click()
    page.get_by_role("button", name="Skip intro").click()
    page.get_by_role("radio", name=motif).click()
    page.get_by_role("button", name="Begin", exact=True).click()
    page.get_by_role("heading", name=TITLES[0]).wait_for()
    if skip_beats:
        to_choice(page, TITLES[0])


def skip_song(page):
    """An ending is followed by the song. Wait for it to begin, then skip it."""
    page.get_by_role("button", name="Skip the song").click(timeout=15000)
    page.locator(".song-stage").wait_for(state="detached")


def choose(page, label: str, then: str):
    page.get_by_role("button", name=label).click()
    if then in TITLES:
        to_choice(page, then)
    else:
        page.get_by_role("heading", name=then).wait_for(timeout=20000)


def test_restore_route_to_the_journey_card(page):
    start(page)
    assert page.locator(".meter-trust .meter-value").inner_text() == "0 / 3"
    choose(page, "Ask about the bell, then accept", TITLES[1])
    choose(page, "Follow the strongest lantern", TITLES[2])
    assert page.locator(".meter-resonance .meter-value").inner_text() == "1 / 3"
    choose(page, "Play a steady pulse", TITLES[3])
    page.locator('.prose[aria-label*="steady pulse"]').wait_for()   # the keeper mentions what you did
    choose(page, "Ask the keeper to join you", TITLES[4])
    restore = page.locator('[data-choice="restore"]')
    assert "choice-locked" not in (restore.get_attribute("class") or "")
    restore.click()
    page.get_by_role("heading", name="The Remembered Song").wait_for(timeout=15000)
    # The finale: the song written by those five choices is performed, words and all.
    song = page.get_by_role("dialog", name="Your song: Night Window, Remembered")
    song.wait_for(timeout=15000)
    words = song.inner_text()
    for line in ("One window burning in the night", "I chased the brightest flame ahead", "My steady heartbeat built the bridge",
                 "Two voices climbing up the stair", "And Lumen sings its song again"):
        assert line in words, line
    assert song.locator(".song-part").count() == 5
    skip_song(page)
    page.get_by_role("button", name="View your journey card").click()
    card = page.locator(".journey-card")
    card.wait_for()
    text = card.inner_text()
    assert "The Remembered Song" in text and "Night Window" in text
    assert "You held the bridge with a steady pulse" in text
    assert "This is the song Lumen remembers." in text
    assert "night window, remembered" in text.lower() and "And Lumen sings its song again" in text
    # The song can be heard again from the card, and Escape leaves it.
    page.get_by_role("button", name="Play your song").click()
    page.locator(".song-stage").wait_for()
    page.keyboard.press("Escape")
    page.locator(".song-stage").wait_for(state="detached")
    page.get_by_role("button", name="Play again").click()
    page.get_by_role("heading", name="Choose a Theme").wait_for()
    assert page.errors == []


def test_locked_restore_explains_itself_and_keyboard_finishes_quiet(page):
    start(page, motif="River Letter")
    for i, key in enumerate(["1", "1", "2", "1"]):       # accept, rescue moth, answer echo, ask keeper
        page.keyboard.press(key)
        to_choice(page, TITLES[i + 1])
    restore = page.locator('[data-choice="restore"]')
    assert "choice-locked" in restore.get_attribute("class")
    assert "needs 2 more resonance" in restore.inner_text()
    page.keyboard.press("1")                               # locked: nothing happens
    page.wait_for_timeout(600)
    assert page.get_by_role("heading", name=TITLES[4]).is_visible()
    page.keyboard.press("3")                               # let the bell rest
    page.get_by_role("heading", name="The Gentle Morning").wait_for(timeout=15000)
    assert "And Lumen rests, the bell can sleep" in page.get_by_role("dialog", name="Your song: Lullaby for River Letter").inner_text(timeout=15000)
    skip_song(page)
    page.locator('.prose[aria-label*="The moth folds its wings"]').wait_for()
    assert page.errors == []


def test_refresh_resumes_the_saved_scene(page):
    start(page)
    choose(page, "Accept the conductor's request", TITLES[1])
    choose(page, "Rescue the moth", TITLES[2])
    page.reload()
    page.get_by_role("button", name="Continue in quiet mode").click()
    page.get_by_role("heading", name=TITLES[2]).wait_for()
    assert page.locator(".meter-trust .meter-value").inner_text() == "1 / 3"
    assert page.errors == []


def test_mood_changes_presentation_but_not_scores(page):
    start(page)
    choose(page, "Accept the conductor's request", TITLES[1])
    choose(page, "Follow the strongest lantern", TITLES[2])
    before = page.locator(".atmosphere").inner_text()
    page.get_by_role("button", name="Sound settings").click()
    page.get_by_role("radio", name="brave").click()
    page.wait_for_function("t => document.querySelector('.atmosphere').innerText !== t", arg=before)
    assert page.locator(".meter-resonance .meter-value").inner_text() == "1 / 3"
    assert page.locator(".meter-trust .meter-value").inner_text() == "0 / 3"
    assert page.get_by_role("heading", name=TITLES[2]).is_visible()
    assert page.errors == []


def test_pause_journal_and_the_intro_film(browser, base_url):
    # Full motion this time: the intro plays, and the first scene arrives after it is skipped.
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    page = context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base_url)
    page.get_by_role("button", name="Begin in quiet mode").click()
    video = page.locator("video.intro-video")
    video.wait_for()
    assert video.evaluate("v => v.muted") is True          # quiet mode never plays sound
    assert video.evaluate("v => v.textTracks[0].mode") == "showing"
    page.keyboard.press("Escape")
    page.get_by_role("heading", name="Choose a Theme").wait_for()
    page.get_by_role("button", name="Begin", exact=True).click()
    page.get_by_role("heading", name=TITLES[0]).wait_for(timeout=15000)
    page.keyboard.press("p")
    page.get_by_role("dialog", name="Paused").wait_for()
    page.get_by_role("button", name="Resume").click()
    to_choice(page, TITLES[0])
    page.keyboard.press("j")
    page.get_by_role("dialog", name="Journal").wait_for()
    page.keyboard.press("Escape")
    assert errors == []
    context.close()


def test_the_intro_is_the_only_film_and_leads_into_the_game(browser, base_url):
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    page = context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base_url)
    # No film gallery: the title offers the intro and nothing else.
    assert page.get_by_role("button", name="Cinematics").count() == 0
    page.get_by_role("button", name="Watch the intro").click()
    video = page.locator("video.intro-video")
    video.wait_for()
    assert video.evaluate("v => v.getAttribute('src')") == "/video/intro.mp4"
    page.get_by_role("button", name="Skip intro").click()
    page.get_by_role("button", name="Begin in quiet mode").wait_for()   # back on the title
    # A new journey plays the film, and the end of the film starts the game.
    page.get_by_role("button", name="Begin in quiet mode").click()
    video.wait_for()
    page.wait_for_function("document.querySelector('video.intro-video').readyState >= 1")
    video.evaluate("v => { v.currentTime = v.duration - 0.3; v.play(); }")
    page.get_by_role("heading", name="Choose a Theme").wait_for(timeout=10000)
    assert page.locator("video.intro-video").count() == 0
    assert errors == []
    context.close()


def test_a_place_is_entered_in_beats_and_the_stair_comes_before_the_bell(page):
    start(page, skip_beats=False)
    # Arriving: one line over the painting, and no choice yet.
    page.get_by_role("button", name="The last train leaves without a whistle").wait_for()
    assert page.locator(".choices").count() == 0
    page.keyboard.press("Enter")
    # Meeting: the conductor speaks, the player answers, and the answer is heard.
    talk = page.get_by_role("group", name="Conversation")
    talk.wait_for()
    assert "The Conductor" in talk.inner_text()
    for _ in range(3):
        page.keyboard.press("Enter")
    page.get_by_role("button", name="I don't remember.").click()
    page.locator('.dialogue-text[aria-label*="I don\'t suppose you would"]').wait_for()
    page.keyboard.press("Enter")
    page.locator('.dialogue-text[aria-label*="four notes left"]').wait_for()
    page.keyboard.press("Enter")
    # Remembering: the platform in daylight.
    memory = page.get_by_role("group", name="A memory")
    memory.wait_for()
    page.keyboard.press("Enter")
    assert "A small hand inside a larger one" in memory.inner_text()
    page.keyboard.press("Enter")
    page.keyboard.press("Enter")
    # And only then, the choice.
    page.locator(".choices").wait_for(timeout=10000)
    choose(page, "Accept the conductor's request", TITLES[1])

    # A choice that adds to the song is marked with its line.
    page.get_by_role("button", name="Rescue the moth").click()
    line = page.get_by_role("status", name="A new line for your song: I stopped to free the smallest wings")
    line.wait_for(timeout=15000)
    assert "harmony joins your song" in line.inner_text().lower()
    to_choice(page, TITLES[2])
    choose(page, "Listen and answer its echo", TITLES[3])

    # On the way to the bell the tune is lost, and those who were helped bring it back.
    page.get_by_role("button", name="Borrow the resonance crystal").click()
    stair = page.get_by_role("group", name="On the stair")
    stair.wait_for(timeout=20000)
    seen = set()
    deadline = time.time() + 30
    while time.time() < deadline and stair.count():
        if page.locator(".ceremony").count():
            page.keyboard.press("Escape")
        words = page.locator(".stair-words p")
        if words.count():
            seen.add(words.inner_text())
            page.keyboard.press("Enter")
        page.wait_for_timeout(120)
    said = " ".join(seen)
    assert "The lantern goes dark." in said
    assert "The moth." in said and "a child's voice" in said        # the moth was freed, the echo was answered
    assert "The keeper says nothing" not in said                     # the keeper was not asked along
    assert "The lantern catches. You stand up." in said
    to_choice(page, TITLES[4])
    assert page.errors == []
