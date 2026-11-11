"""Write a sample of the server's prepared music plans to a JSON fixture, so the client's
validator can be tested against exactly what the server sends.

    .venv/bin/python tools/export_presets.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.music.presets import build_plan  # noqa: E402
from server.story.catalog import NODES  # noqa: E402
from server.story.engine import apply_choice, initial_state  # noqa: E402


def walk(state):
    yield state
    for c in NODES[state.currentNode].choices:
        try:
            new, _, _ = apply_choice(state, c.id)
        except Exception:
            continue
        yield from walk(new)


def main() -> None:
    plans = []
    moods = ("calm", "mysterious", "brave", "hopeful")
    insts = ("bell", "pad", "pulse")
    i = 0
    for motif in ("little_lantern", "night_window", "river_letter"):
        for state in walk(initial_state(motif, "calm", "bell")):
            s = state.model_copy(update={"mood": moods[i % 4], "preferredInstrument": insts[i % 3]})
            plans.append(build_plan(s)[0])
            i += 1
    out = ROOT / "client" / "src" / "shared" / "fixtures" / "server-presets.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(plans, separators=(",", ":")) + "\n")
    print(f"{len(plans)} plans -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
