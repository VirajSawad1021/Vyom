import numpy as np
from fastapi.testclient import TestClient
import os
import pytest
import chronos
import models
from app import app

@pytest.fixture(autouse=True)
def without_the_big_model(monkeypatch):
    monkeypatch.setattr(models, "pretrained", lambda pasts: None)

WEEK = np.array([10, 0, 10, 10, 20, 30, 10.0])
ORIGINAL = [[10.3568, 0.523, 10.2022, 10.61, 19.0903, 29.4277, 9.9791], [9.8851, 18.8147, 30.3912, 9.4557, 10.8788, -0.0462, 10.4501]]
def fortnight(n=200):
    d = np.arange(n)
    return WEEK[d % 7] * np.where(d // 7 % 2, 1.6, 0.7) + np.random.default_rng(1).normal(0, .5, n).clip(0)

def test_simple_is_the_same_sum_as_in_the_app():
    # The same numbers are checked in src/lib/ahead.test.ts.
    assert np.allclose(models.simple(np.tile(WEEK, 6)), WEEK)
    assert np.allclose(models.simple(np.arange(42.0)).round(4), [21.9217, 22.9217, 23.9217, 24.9217, 25.9217, 26.9217, 27.9217])

def test_nothing_after_the_cut_is_seen():
    v = fortnight(); other = v.copy(); other[150:] = 9999
    known, spoiled = models.lessons(v), models.lessons(other)
    assert np.array_equal(models.trained(v[:150], known), models.trained(v[:150], spoiled))
    assert np.array_equal(models.trained(v[:150], known), models.trained(v[:150]))

def test_the_last_two_weeks_take_no_part_in_choosing():
    v = fortnight(); other = v.copy(); other[-14:] = 500
    assert models.contest(v) == models.contest(other)

def test_the_simple_way_stays_unless_the_other_is_clearly_better():
    steady = np.tile(WEEK, 30) + np.random.default_rng(2).normal(0, 1, 210).clip(0)
    assert models.ahead(steady) == {"way": "simple"}
    assert models.ahead(fortnight(90)) == {"way": "simple"}, "under fourteen weeks"
    got = models.ahead(fortnight())
    assert got["way"] == "trained" and got["miss"] < got["simple"] / 2 and len(got["days"]) == 7
    assert all(0 <= d["low"] <= d["value"] <= d["high"] for d in got["days"])

def test_the_pretrained_model_is_mixed_with_the_simple_way(monkeypatch):
    steady = np.tile(WEEK, 30) + np.random.default_rng(2).normal(0, 1, 210).clip(0)
    monkeypatch.setattr(models, "pretrained", lambda pasts: [models.simple(p) + .1 for p in pasts])
    # Training comes out slightly differently on each kind of computer, so here it is a fixed way that is a little worse.
    monkeypatch.setattr(models, "trained", lambda past, known=None: models.simple(past) + 1)
    assert models.contest(steady)[0] == models.contest(steady[-80:])[0] == "pretrained+simple"
    got = models.ahead(steady)
    assert np.allclose([d["value"] for d in got["days"]], models.simple(steady) + .05)
    # Clearly worse on this shop, so the simple way takes over.
    monkeypatch.setattr(models, "pretrained", lambda pasts: [models.simple(p) + 40 for p in pasts])
    assert models.ahead(steady) == {"way": "simple"}

def test_the_weights_are_checked_and_missing_ones_do_no_harm(monkeypatch, tmp_path):
    monkeypatch.undo()
    asked = []
    class Wrong:
        def __enter__(self): return self
        def __exit__(self, *_): pass
        def read(self): return b"not the model"
    monkeypatch.setenv("VYOM_MODELS", str(tmp_path)); monkeypatch.setattr(chronos, "_model", None); monkeypatch.setattr(models, "_later", 0.0)
    monkeypatch.setattr(chronos.urllib.request, "urlopen", lambda *a, **k: asked.append(1) or Wrong())
    assert models.pretrained([[1.0] * 70]) is models.pretrained([[1.0] * 70]) is None
    assert asked == [1] and not list(tmp_path.iterdir())

@pytest.mark.skipif(not os.environ.get("VYOM_MODEL_TEST"), reason="fetches 112 MB: set VYOM_MODEL_TEST=1")
def test_the_numpy_model_matches_the_original():
    # Worked out once with Amazon's own code.
    got = chronos.forecast([np.tile(WEEK, 20)[:n] for n in (133, 80)], 7)
    assert np.allclose(got, ORIGINAL, atol=1e-3)

def test_odd_shops():
    for v in ([0.0] * 200, [0.0] * 199 + [5.0], [5.0] + [0.0] * 199, [1e12] * 200): assert models.ahead(v)["way"] in ("simple", "trained")

def test_the_service():
    c = TestClient(app)
    assert c.post("/", json={"values": fortnight().tolist()}).json()["way"] == "trained"
    for bad in ({}, {"values": [1] * 69}, {"values": [-1] * 100}, {"values": ["x"] * 100}, {"values": [1] * 731}): assert c.post("/", json=bad).status_code == 422
