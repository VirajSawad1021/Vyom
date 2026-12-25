"""Tests every way of forecasting on weeks it has not seen. python compare.py <daily.json> [days of history] [ways]"""
import json, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import models

def score(job):
    name, v, keep, ways, cuts = job
    v = np.array(v, float)
    got = {w: np.concatenate([getattr(models, w)(v[max(0, c - keep):c]) for c in cuts]) for w in ways}
    if "trained" in got and "simple" in got: got["half each"] = (got["simple"] + got["trained"]) / 2
    return name, got, np.concatenate([v[c:c + 7] for c in cuts])

def main(path, keep=400, ways="simple,level,trained,prophet", workers=6):
    d = json.load(open(path)); ways = ways.split(","); jobs = []
    for name, v in d["series"].items():
        cuts = list(range(len(v) - 7, 55, -14))[::-1]
        jobs.append((name, v, keep, ways, cuts))
    t = time.time()
    with ProcessPoolExecutor(workers) as ex: out = list(ex.map(score, jobs))
    miss = {}
    for name, got, y in out: miss[name] = {w: np.abs(g - y).sum() / y.sum() for w, g in got.items()}
    ways = list(next(iter(miss.values())))
    print(f"history up to {keep} days, {len(miss)} series, {time.time() - t:.0f}s"); print(f"{'':42}" + "".join(f"{w:>10}" for w in ways))
    for n in list(miss)[:2]: print(f"{n:42}" + "".join(f"{miss[n][w]:10.1%}" for w in ways))
    items = list(miss)[2:]
    if items:
        print(f"{'30 products, middle one':42}" + "".join(f"{np.median([miss[n][w] for n in items]):10.1%}" for w in ways))
        print(f"{'  beats simple on':42}" + "".join(f"{sum(miss[n][w] < miss[n]['simple'] for n in items):10d}" for w in ways))

if __name__ == "__main__":
    a = sys.argv; main(a[1], int(a[2]) if len(a) > 2 else 400, *a[3:4])
