"""Independent reference implementation of PRD §7.2–7.6, written in Python with
numpy.percentile, compared against the TypeScript engine's output.

It re-derives every number from the PRD instead of translating the TypeScript,
so a shared misunderstanding of the spec is the only way both can agree and be
wrong. Run: npm run crosscheck
"""
import json
import sys
from datetime import date

import numpy as np

S = dict(maturityDays=7, brandedFactor=1.0, maxPosts=12, minPosts=6, highConfidencePosts=10, maxSpreadRatio=3)
REL = 1e-9


def pct(vals):
    a = np.asarray(vals, dtype=float)
    return {"p25": float(np.percentile(a, 25)), "p50": float(np.percentile(a, 50)), "p75": float(np.percentile(a, 75))}


def reach_full(posts, as_of, s):
    ref = date.fromisoformat(as_of)
    clean, seen = [], set()
    for i, p in enumerate(posts):
        pid = p.get("postId") or f"row-{i + 1}"
        key = (p.get("creatorId"), p["postDate"], p["views"], p["likes"], p["comments"], p["shares"], p["isPinned"], p.get("isSponsored"))
        if p["isPinned"] or (ref - date.fromisoformat(p["postDate"])).days < s["maturityDays"] or key in seen:
            continue
        seen.add(key)
        clean.append({**p, "id": pid, "idx": i})
    spon = [p for p in clean if p.get("isSponsored") is True]
    non = [p for p in clean if p.get("isSponsored") is not True]
    pool, factor = (spon, 1.0) if len(spon) >= 3 else (non, s["brandedFactor"])
    pool = sorted(pool, key=lambda p: (-date.fromisoformat(p["postDate"]).toordinal(), p["idx"]))[: s["maxPosts"]]
    used = pool
    if len(pool) >= s["minPosts"]:
        v = np.array([p["views"] for p in pool], dtype=float)
        q1, q3 = np.percentile(v, 25), np.percentile(v, 75)
        lo, hi = q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)
        used = [p for p in pool if lo <= p["views"] <= hi]
    if not used:
        return None, None, 0
    views = {k: x * factor for k, x in pct([p["views"] for p in used]).items()}
    eng = {k: x * factor for k, x in pct([p["likes"] + p["comments"] + p["shares"] for p in used]).items()}
    return views, eng, len(used)


def confidence(mode, n, views, s):
    if mode == "quick" or views is None or n < s["minPosts"]:
        return "low"
    if views["p25"] == 0 or views["p75"] / views["p25"] > s["maxSpreadRatio"]:
        return "low"
    return "high" if n >= s["highConfidencePosts"] else "medium"


def price(rate, r, per):
    if r is None:
        return {"best": None, "p50": None, "worst": None}
    f = lambda x: rate / x * per if x > 0 else None
    return {"best": f(r["p75"]), "p50": f(r["p50"]), "worst": f(r["p25"])}


def verdict(cpm, band):
    if band is None:
        return "unrated", None
    if None in cpm.values():
        return "unrated", None
    if cpm["best"] > band["high"]:
        return "overpriced", None
    if cpm["worst"] < band["low"]:
        return "underpriced", None
    if band["low"] <= cpm["p50"] <= band["high"]:
        return "fair", None
    return "borderline", ("over" if cpm["p50"] > band["high"] else "under")


def reference(sc):
    s = {**S, **sc.get("settings", {})}
    if "quick" in sc:
        q, f = sc["quick"], s["brandedFactor"]
        views = {"p25": q.get("lowViews", q["medianViews"]) * f, "p50": q["medianViews"] * f, "p75": q.get("highViews", q["medianViews"]) * f}
        me = q.get("medianEngagements")
        eng = None if me is None else {"p25": me * f, "p50": me * f, "p75": me * f}
        n, mode = 0, "quick"
    else:
        views, eng, n = reach_full(sc["posts"], sc["asOf"], s)
        mode = "full"
    rate = sc["quote"]["rateIdr"]
    cpm = price(rate, views, 1000)
    t, m = sc.get("targetBand"), sc.get("marketBand")
    band = t or m
    fair = None
    if band and views:
        k = views["p50"] / 1000
        fair = {"low": band["low"] * k, "suggested": (band["low"] + band["high"]) / 2 * k, "high": band["high"] * k}
    value = (band["low"] + band["high"]) / 2 / cpm["p50"] if band and cpm["p50"] else None
    return {
        "usedCount": n,
        "views": views,
        "engagements": eng,
        "confidence": confidence(mode, n, views, s),
        "cpv": price(rate, views, 1),
        "cpm": cpm,
        "cpe": price(rate, eng, 1),
        "lens1": verdict(cpm, t),
        "lens3": verdict(cpm, m),
        "fairRate": fair,
        "valueScore": value,
    }


def close(a, b):
    if a is None or b is None:
        return a is None and b is None
    if isinstance(a, dict):
        return a.keys() <= b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, (int, float)):
        return abs(a - b) <= REL * max(1.0, abs(a), abs(b))
    return a == b


def main():
    scenarios = {s["name"]: s for s in json.load(open("tests/fixtures/scenarios.json"))}
    engine = json.load(open("tests/fixtures/engine-results.json"))
    failures, verdict_counts = [], {}
    for row in engine:
        name, got = row["name"], row["result"]
        if not got["ok"]:
            failures.append(f"{name}: engine rejected input {got['errors']}")
            continue
        exp = reference(scenarios[name])
        actual = {
            "usedCount": len(got["reach"]["usedIds"]),
            "views": got["reach"]["views"],
            "engagements": got["reach"]["engagements"],
            "confidence": got["reach"]["confidence"],
            "cpv": got["prices"]["cpv"],
            "cpm": got["prices"]["cpm"],
            "cpe": got["prices"]["cpe"],
            "lens1": (got["lens1"]["verdict"], got["lens1"]["lean"]),
            "lens3": (got["lens3"]["verdict"], got["lens3"]["lean"]),
            "fairRate": got["fairRate"],
            "valueScore": got["valueScore"],
        }
        for k, v in exp.items():
            if not close(v, actual[k]):
                failures.append(f"{name}.{k}: python={v} engine={actual[k]}")
        verdict_counts[exp["lens1"][0]] = verdict_counts.get(exp["lens1"][0], 0) + 1
    print(f"cross-checked {len(engine)} scenarios · lens 1 verdict mix {dict(sorted(verdict_counts.items()))}")
    if failures:
        print("\n".join(failures[:30]))
        print(f"{len(failures)} mismatches")
        sys.exit(1)
    print("all fields match")


main()
