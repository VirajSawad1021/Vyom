"""Does choosing by contest help? python contest.py <daily.json>"""
import json, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import models

def one(v):
    v = np.array(v, float); rows = []
    for c in range(len(v) - 7, 126, -28):
        known = models.lessons(v[:c]); way = models.contest(v[:c], known)[0]; got = models.ways(v[:c], known, [c])
        rows.append((way != "simple", got["simple"], got[way], v[c:c + 7]))
    return rows

def made():
    """Made-up shops with patterns the simple forecast can't follow, and one it can."""
    r = np.random.default_rng(3); d = np.arange(374); week = np.array([9, 8, 9, 10, 14, 20, 15])[d % 7]
    noise = lambda x: np.maximum(0, x + r.normal(0, 1.5, len(d)))
    return {"made up: steady week": noise(week * 1.0), "made up: growing fast": noise(week * 1.012 ** (d % 374) * 0.3), "made up: busy every other week": noise(week * np.where(d // 7 % 2, 1.6, 0.7)), "made up: big day, then quiet": noise(week * np.where(d % 5 == 0, 2.0, 0.8))}

if __name__ == "__main__":
    S = json.load(open(sys.argv[1]))["series"] | made(); t = time.time()
    with ProcessPoolExecutor(8) as ex: out = dict(zip(S, ex.map(one, S.values())))
    print(f"{time.time() - t:.0f}s"); print(f"{'':42}{'chosen':>10}{'simple':>9}{'contest':>9}{'rmse s':>8}{'rmse c':>8}")
    def line(n, rows):
        s, g, y = (np.concatenate([x[i] for x in rows]) for i in (1, 2, 3)); a, b = models.off(s, y), models.off(g, y)
        print(f"{n[:41]:42}{sum(x[0] for x in rows):4d} of {len(rows):<3d}{a[0]:8.1%}{b[0]:9.1%}{a[1]:8.2f}{b[1]:8.2f}")
    for n in out:
        if n in ("All sales", "Orders") or n.startswith("made up"): line(n, out[n])
    chosen = [x for n in list(out)[:32] for x in out[n] if x[0]]
    if chosen: line("real series, only where it was chosen", chosen)
