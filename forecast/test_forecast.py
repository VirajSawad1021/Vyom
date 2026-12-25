import numpy as np
from fastapi.testclient import TestClient
import models
from app import app

WEEK = np.array([10, 0, 10, 10, 20, 30, 10.0])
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

def test_odd_shops():
    for v in ([0.0] * 200, [0.0] * 199 + [5.0], [5.0] + [0.0] * 199, [1e12] * 200): assert models.ahead(v)["way"] in ("simple", "trained")

def test_the_service():
    c = TestClient(app)
    assert c.post("/", json={"values": fortnight().tolist()}).json()["way"] == "trained"
    for bad in ({}, {"values": [1, 2]}, {"values": [-1] * 100}, {"values": ["x"] * 100}, {"values": [1] * 731}): assert c.post("/", json=bad).status_code == 422
