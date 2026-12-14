"""Hand press v5 / v5b face plate: fits the die (no collisions over the stroke), one closed body, thread skin."""
import numpy as np
import pytest

import core
import hand_press as hp


@pytest.fixture(scope="module")
def die_post():
    p, pin = hp.load_outline()
    return hp.die(p, pin), hp.post()


def _res(text):
    return core.sample(core.parse(text), {}, None, 600)


def test_shared_parts_match_v5b():
    p, pin = hp.load_outline()
    assert abs(hp.die(p, pin).volume() / 1000 - 8.17) < 0.02          # v5b info.json die 8.17 ml
    assert abs(hp.post().volume() / 1000 - 2.55) < 0.02                # post 2.55 ml
    assert pin == (0.0, 15.52)


@pytest.mark.parametrize("text,style", [("z = a sin(3x) cos(3y)", "raised"), ("r = 1 + cos(5 theta)", "carved")])
def test_face_fits_die(text, style, die_post):
    D, PO = die_post
    b = hp.build_face(_res(text), hp.PatternOptions(style=style, px=0.06), "t")
    F, info = b["face"], b["info"]
    assert info["watertight"] and info["bodies"] == 1
    for s in (0.0, 3.9, hp.STROKE):
        assert (D ^ F.translate([0, 0, -s])).volume() < 1e-3
    assert (F ^ PO).volume() < 1e-3
    assert info["skin_over_thread_hole"] >= 0.8
    assert info["pin_face_z"] == pytest.approx(6.7, abs=0.05)
    bb = info["bbox"]
    assert bb[5] == pytest.approx(hp.ZB) and bb[2] >= 6.0               # face never reaches below 6 mm (pendant >= 6 thick)
    assert b["stl"][:5] != b"solid" or len(b["stl"]) > 1000


def test_relief_range():
    X, Y, cx, cy = hp._grid(0.1)
    r = hp.relief_from_result(_res("x^2 + y^2 = 1"), X, Y, hp.PatternOptions(px=0.1))
    assert 0 <= r.min() and r.max() <= 1 and r.max() > 0.9
    H = hp.pendant_H(r, X, Y, hp.PatternOptions(px=0.1, amp_mm=5))      # amp is capped
    assert H.max() <= hp.RIM_H + 1e-6
