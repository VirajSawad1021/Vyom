"""Chronos-2 small in plain numpy: only what one list of numbers needs. It gives the same answers as the original without PyTorch.

The model is by Amazon, under Apache 2.0: https://huggingface.co/autogluon/chronos-2-small. Its 112 MB of weights are fetched once and kept.
"""
import hashlib, json, os, tempfile, threading, urllib.request
from pathlib import Path
import numpy as np

URL = "https://huggingface.co/autogluon/chronos-2-small/resolve/ddec01313e50b6bc58ebaa92ede81bc24a3d9f9a/model.safetensors"
SHA = "492290ae82bb89f9769e3479ce90b3179de1f33e600c34daa0352531538b23cd"
PATCH, HEADS, LAYERS, SPAN, MIDDLE = 16, 8, 6, 8192, 6
_lock, _model = threading.Lock(), None

def fetch():
    """The weights, from this computer if they are here. A file that is not exactly the expected one is never used."""
    folder = Path(os.environ.get("VYOM_MODELS") or Path(tempfile.gettempdir()) / "vyom-models")
    file = folder / f"chronos-2-small-{SHA[:12]}.safetensors"
    if not file.exists():
        folder.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(URL, timeout=60) as r:
            got = r.read()
        if hashlib.sha256(got).hexdigest() != SHA:
            raise OSError("The model's file is not the expected one.")
        part = file.with_suffix(f".{os.getpid()}")
        part.write_bytes(got)
        part.replace(file)
    return file

def load():
    """Every table of weights by name. The file is a short list of what is where, then the numbers."""
    global _model
    with _lock:
        if _model is None:
            raw = np.memmap(fetch(), np.uint8, "r")
            start = 8 + int.from_bytes(raw[:8].tobytes(), "little")
            _model = {k: np.array(raw[start + t["data_offsets"][0]:start + t["data_offsets"][1]].view("<f4")).reshape(t["shape"])
                      for k, t in json.loads(raw[8:start].tobytes()).items() if k != "__metadata__"}
    return _model

def norm(x, w):
    return w * x / np.sqrt((x * x).mean(-1, keepdims=True) + 1e-6)

def widen(m, name, x):
    line = lambda part, v: v @ m[f"{name}.{part}.weight"].T + m[f"{name}.{part}.bias"]
    return line("output_layer", np.maximum(0, line("hidden_layer", x))) + line("residual_layer", x)

def turn(x):
    """Tells attention how far apart two steps are."""
    n, d = x.shape[-2:]
    at = np.arange(n, dtype=np.float32)[:, None] / 10000.0 ** (np.arange(0, d, 2, dtype=np.float32) / d)
    cos, sin = np.cos(at), np.sin(at)
    a, b = x[..., :d // 2], x[..., d // 2:]
    return np.concatenate([a * cos - b * sin, b * cos + a * sin], -1)

def layer(m, name, x):
    y = norm(x, m[f"{name}.0.layer_norm.weight"])
    q, k, v = (np.swapaxes((y @ m[f"{name}.0.self_attention.{p}.weight"].T).reshape(*x.shape[:2], HEADS, -1), 1, 2) for p in "qkv")
    s = turn(q) @ np.swapaxes(turn(k), -1, -2)
    s = np.exp(s - s.max(-1, keepdims=True))
    y = np.swapaxes(s / s.sum(-1, keepdims=True) @ v, 1, 2).reshape(x.shape)
    x = x + y @ m[f"{name}.0.self_attention.o.weight"].T
    # Between several related lists. One list only looks at itself, so the weights are all one.
    y = norm(x, m[f"{name}.1.layer_norm.weight"])
    x = x + y @ m[f"{name}.1.self_attention.v.weight"].T @ m[f"{name}.1.self_attention.o.weight"].T
    y = norm(x, m[f"{name}.2.layer_norm.weight"])
    return x + np.maximum(0, y @ m[f"{name}.2.mlp.wi.weight"].T) @ m[f"{name}.2.mlp.wo.weight"].T

def patches(first, values, known):
    when = np.broadcast_to(np.arange(first, first + values.shape[1], dtype=np.float32) / SPAN, values.shape)
    return np.concatenate([a.reshape(len(values), -1, PATCH) for a in (when, values, known)], -1).astype(np.float32)

def run(m, pasts):
    """Lists that fill the same number of patches, together. Returns the middle forecast for the next sixteen steps."""
    size = -(-len(pasts[0]) // PATCH) * PATCH
    x, known, middle, wide = np.zeros((len(pasts), size), np.float32), np.zeros((len(pasts), size), np.float32), [], []
    for i, p in enumerate(pasts):
        p = np.asarray(p, np.float32)
        middle.append(p.mean()); wide.append(p.std() or 1e-5)
        x[i, size - len(p):] = np.arcsinh((p - middle[-1]) / wide[-1]); known[i, size - len(p):] = 1
    nothing = np.zeros((len(pasts), PATCH), np.float32)
    mark = np.broadcast_to(m["shared.weight"][1], (len(pasts), 1, m["shared.weight"].shape[1]))
    h = np.concatenate([widen(m, "input_patch_embedding", patches(-size, x, known)), mark, widen(m, "input_patch_embedding", patches(0, nothing, nothing))], 1)
    for n in range(LAYERS):
        h = layer(m, f"encoder.block.{n}.layer", h)
    out = widen(m, "output_patch_embedding", norm(h[:, -1], m["encoder.final_layer_norm.weight"]))
    out = out.reshape(len(pasts), -1, PATCH)[:, MIDDLE]
    return np.sinh(out) * np.array(wide)[:, None] + np.array(middle)[:, None]

def forecast(pasts, steps):
    """The most likely next steps of each list, up to sixteen."""
    m, out, sizes = load(), [None] * len(pasts), {}
    for i, p in enumerate(pasts):
        sizes.setdefault(-(-len(p) // PATCH), []).append(i)
    for at in sizes.values():
        for i, g in zip(at, run(m, [pasts[i] for i in at])):
            out[i] = g[:steps]
    return out
