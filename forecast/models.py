"""The ways Vyom can forecast the next seven days, and the fair test that chooses between them.

Each way gets the days so far, oldest first, and returns seven numbers. None ever sees a day after the cut.
"""
import numpy as np

WEEKS, AHEAD, LEAST = 6, 7, 28

def simple(past):
    """The same weekday in the weeks before, newer weeks counting more. The same sum as `guess` in src/lib/board.ts."""
    past, out = np.asarray(past, float), []
    for step in range(AHEAD):
        at = [(len(past) + step - 7 * k, 0.8**k) for k in range(1, WEEKS + 1)]
        at = [(i, w) for i, w in at if i >= 0]
        out.append(sum(past[i] * w for i, w in at) / sum(w for _, w in at) if at else 0.0)
    return np.array(out)

def level(past):
    """The pattern of the week, moved to how busy the last two weeks were against it."""
    past = np.asarray(past, float)
    g = simple(past)
    if len(past) < LEAST:
        return g
    was = np.concatenate([simple(past[:-14]), simple(past[:-7])]).sum()
    return g * np.clip(past[-14:].sum() / was, 0.7, 1.4) ** 0.5 if was > 0 else g

def looks(past, cut):
    """What was known about each of the seven days after `cut`, on that day."""
    p = past[:cut]
    size = p[-28:].mean() or 1.0
    g, w1, w2 = simple(p) / size, p[-7:], p[-14:-7]
    rows = [[(cut + s) % 7, s, g[s], w1[s] / size, w2[s] / size, p[-21 + s] / size, p[-28 + s] / size, w1.mean() / size, w2.mean() / size, w1.std() / size] for s in range(AHEAD)]
    return np.array(rows), size

def lessons(past):
    """One lesson for each day the shop could have forecast from: what was known, and what then sold."""
    out = []
    for cut in range(LEAST, len(past) - AHEAD + 1):
        x, size = looks(past, cut)
        out.append((x, past[cut:cut + AHEAD] / size - x[:, 2]))
    return out

def trained(past, known=None):
    """XGBoost, trained on this shop's own past only: it learns how to correct the simple forecast."""
    import xgboost as xgb
    past = np.asarray(past, float)
    # A lesson counts only once its seven days are over, so nothing after the cut is ever learned from.
    known = (lessons(past) if known is None else known)[:max(0, len(past) - AHEAD + 1 - LEAST)]
    if len(known) < 14:
        return simple(past)
    X, y = np.vstack([k[0] for k in known]), np.concatenate([k[1] for k in known])
    m = xgb.train({"max_depth": 3, "eta": 0.06, "min_child_weight": 12, "lambda": 8, "subsample": 0.8, "colsample_bytree": 0.8, "objective": "reg:pseudohubererror", "seed": 7, "nthread": 1, "verbosity": 0}, xgb.DMatrix(X, y), 90)
    x, size = looks(past, len(past))
    return np.clip((x[:, 2] + m.predict(xgb.DMatrix(x))) * size, 0, None)

def prophet(past):
    import logging, warnings
    warnings.filterwarnings("ignore")
    for n in ("cmdstanpy", "prophet"): logging.getLogger(n).setLevel(logging.ERROR)
    import pandas as pd
    from prophet import Prophet
    m = Prophet(weekly_seasonality=True, yearly_seasonality=False, daily_seasonality=False, uncertainty_samples=0)
    m.fit(pd.DataFrame({"ds": pd.date_range("2024-01-01", periods=len(past)), "y": np.asarray(past, float)}))
    f = m.predict(m.make_future_dataframe(AHEAD, include_history=False))
    return np.clip(f["yhat"].to_numpy(), 0, None)

def off(guess, real):
    """How far off, two ways: day by day, and with big misses counting more. Guessing low every day can win the first, but not the second."""
    return np.abs(guess - real).sum() / max(real.sum(), 1e-9), np.sqrt(((guess - real) ** 2).mean()) / max(real.mean(), 1e-9)

ROUNDS, CLEAR, CHECK, ENOUGH, MOST = 6, 0.95, 14, 98, 730
def contest(past, known=None):
    """Which way to use for this shop. The trained one has to be clearly better on six earlier weeks, by both measures.

    The last two weeks take no part in choosing. They are only used afterwards, to say how far off the chosen way is.
    """
    past = np.asarray(past, float)
    if len(past) < ENOUGH:
        return "simple", None
    end = len(past) - CHECK
    cuts = [end - AHEAD * k for k in range(ROUNDS, 0, -1)]
    real = np.concatenate([past[c:c + AHEAD] for c in cuts])
    known = lessons(past[:end]) if known is None else known
    s, t = off(np.concatenate([simple(past[:c]) for c in cuts]), real), off(np.concatenate([trained(past[:c], known) for c in cuts]), real)
    return ("trained" if t[0] < s[0] * CLEAR and t[1] < s[1] * CLEAR else "simple"), {"simple": s, "trained": t}

def ahead(past):
    """The next seven days by the way that won, how far off it was on the last two weeks, and how far off the others were."""
    past = np.asarray(past, float)
    known = lessons(past) if len(past) >= ENOUGH else []
    way, _ = contest(past, known)
    if way == "simple":
        return {"way": way}
    start = len(past) - CHECK
    real, cuts = past[start:], (start, start + AHEAD)
    tried = np.concatenate([trained(past[:c], known) for c in cuts])
    miss = lambda g: float(np.abs(g - real).sum() / max(real.sum(), 1e-9))
    # Four days in five should land inside this.
    wide = 1.28 * np.sqrt(((tried - real) ** 2).mean())
    return {"way": way, "miss": miss(tried), "simple": miss(np.concatenate([simple(past[:c]) for c in cuts])), "repeat": miss(past[start - 7:len(past) - 7]),
            "days": [{"value": float(v), "low": float(max(0, v - wide)), "high": float(v + wide)} for v in trained(past, known)]}
