"""Independent reference implementation of PRD §7.2–7.7 (single check, Lens 2, batch, calibration), written in Python with
numpy.percentile, compared against the TypeScript engine's output.

It re-derives every number from the PRD instead of translating the TypeScript,
so a shared misunderstanding of the spec is the only way both can agree and be
wrong. Run: npm run crosscheck
"""
import json
import os
import re
import sys
from datetime import date

import numpy as np

S = dict(maturityDays=7, brandedFactor=1.0, maxPosts=12, minPosts=6, highConfidencePosts=10, maxSpreadRatio=3)
REL = 1e-9


def pct(vals):
    a = np.asarray(vals, dtype=float)
    return {"p25": float(np.percentile(a, 25)), "p50": float(np.percentile(a, 50)), "p75": float(np.percentile(a, 75))}


def used_posts(posts, as_of, s):
    """The posts the engine uses (newest first, file order on a date tie) and the factor of their pool."""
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
    return used, factor


def reach_full(posts, as_of, s):
    used, factor = used_posts(posts, as_of, s)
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
    basis = views["p25" if s.get("priceOn") == "weak" else "p50"] if views else 0
    if band and basis > 0:
        k = basis / 1000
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
        return isinstance(b, dict) and a.keys() <= b.keys() and all(close(a[k], b[k]) for k in a)
    if isinstance(a, (list, tuple)):
        return isinstance(b, (list, tuple)) and len(a) == len(b) and all(close(x, y) for x, y in zip(a, b))
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, (int, float)):
        return abs(a - b) <= REL * max(1.0, abs(a), abs(b))
    return a == b


# ---- Lens 2: rate history (PRD §7.3) ----
L2 = dict(tolerance=0.30, minPeers=5, includeDealIds=[],
          keywords="bundle bundling package paket boost ads discount diskon promo visit kunjungan extra bonus tambahan".split())
TIERS = [(10_000, "nano"), (100_000, "micro"), (500_000, "mid"), (1_000_000, "macro")]


def tier(followers):
    return next((t for limit, t in TIERS if followers < limit), "mega")


def norm(s):
    return " ".join(s.lower().split())


def median(vals):
    return float(np.percentile(np.asarray(vals, dtype=float), 50))


def lens2(quote, creator_id, deals, settings=None):
    s = {**L2, **(settings or {})}
    flagged, clean = [], []
    for i, d in enumerate(deals):
        did = f"deal-{i + 1}"
        tokens = re.findall(r"[a-z0-9]+", (d.get("notes") or "").lower())
        # Keywords are used as given (the PRD lower-cases only the tokens); the fixtures only use lower-case keywords.
        kw = next((k for k in s["keywords"] if any(t.startswith(k) for t in tokens)), None)
        kept = did in s["includeDealIds"]
        if kw is not None:
            flagged.append({"id": did, "keyword": kw, "kept": kept})
        if kw is None or kept:
            clean.append(d)
    match = [d for d in clean if d["platform"] == quote["platform"] and norm(d["deliverable"]) == norm(quote["deliverable"])]
    me = norm(creator_id)

    own = None
    mine = [d for d in match if me and norm(d["creatorId"]) == me]
    if mine:
        points, prev = [], None
        for period in sorted({d["period"] for d in mine}):
            rate = median([d["rateIdr"] for d in mine if d["period"] == period])
            points.append({"period": period, "rate": rate, "changePct": None if prev is None else rate / prev - 1})
            prev = rate
        latest, q, tol = points[-1], quote["rateIdr"], s["tolerance"]
        flag = "above" if q > latest["rate"] * (1 + tol) else "below" if q < latest["rate"] * (1 - tol) else "within"
        own = {"points": points, "latest": latest, "vsLatest": q / latest["rate"] - 1, "flag": flag}

    by_peer = {}
    for d in match:
        if norm(d["creatorId"]) != me:  # me == "" → every creator is a peer
            by_peer.setdefault(norm(d["creatorId"]), []).append(d)
    rates, skipped = [], 0
    for ds in by_peer.values():
        with_f = [d for d in ds if d.get("followers")]
        if not with_f:
            skipped += 1
            continue
        # Literal reading: "their latest period among those deals" and "that period's rates" both mean only the
        # deals that carry followers; a same-period deal without followers is not part of the peer's rate.
        latest = max(d["period"] for d in with_f)
        last = [d for d in with_f if d["period"] == latest]
        if tier(median([d["followers"] for d in last])) == tier(quote["followers"]):
            rates.append(median([d["rateIdr"] for d in last]))

    n, q = len(rates), quote["rateIdr"]
    # Percentiles only when the verdict uses them (≥ minPeers); below that peers is null.
    peers = {"count": n, **pct(rates)} if n >= s["minPeers"] else None
    if not deals:
        v, code = "unrated", "no_deals"
    elif peers is None:
        v, code = "unrated", "not_enough_peers"
    else:
        v, code = ("overpriced" if q > peers["p75"] else "underpriced" if q < peers["p25"] else "fair"), None
    return {"verdict": v, "reason": code, "tier": tier(quote["followers"]), "peers": peers, "peerCount": n,
            "ownHistory": own, "flagged": flagged, "peersSkippedNoFollowers": skipped}


# ---- Batch shortlist (PRD §7.6) ----
def batch(sc):
    ids = {norm(q["creatorId"]) for q in sc["quotes"]}
    rows = []
    for q in sc["quotes"]:
        # Rows keep their order in the whole posts file, so reach_full's newest-first tie-break is unchanged.
        posts = [p for p in sc["posts"] if norm(p["creatorId"]) == norm(q["creatorId"])]
        r = reference({"quote": q, "posts": posts, "targetBand": sc["targetBand"], "marketBand": sc["marketBand"], "asOf": sc["asOf"],
                       "settings": sc.get("settings", {})})
        l2 = lens2(q, q["creatorId"], sc["deals"])
        rows.append({"creatorId": q["creatorId"], "valueScore": r["valueScore"], "usedCount": r["usedCount"],
                     "p50Views": r["views"]["p50"] if r["views"] else None, "lens1": r["lens1"], "lens2": l2["verdict"],
                     "ownFlag": l2["ownHistory"]["flag"] if l2["ownHistory"] else None, "peerCount": l2["peerCount"]})
    # Tie-break on creator_id exactly as written in the quotes (plain code-point order), not the normalised id.
    rows.sort(key=lambda r: (r["valueScore"] is None, -(r["valueScore"] or 0), r["creatorId"]))
    for i, r in enumerate(rows):
        r["rank"] = i + 1
    return {"ignoredPosts": sum(norm(p["creatorId"]) not in ids for p in sc["posts"]), "rows": rows}


# ---- Calibration panel (PRD §7.7) ----
PLATFORMS = ["tiktok", "instagram_reels", "instagram_feed", "youtube"]
MIN_ELIGIBLE = 7


def cal_group(platform, rows):
    errs = [r["error"] for r in rows if r["error"] is not None]
    return {"platform": platform, "n": len(rows), "coverage": sum(r["inside"] for r in rows) / len(rows),
            "medianError": median(errs) if errs else None}


def calibration(sc):
    s = {**S, **sc.get("settings", {})}
    # Ids come from the row in the WHOLE posts list (§7.6), so name them before splitting by creator.
    named = [{**p, "postId": p.get("postId") or f"row-{i + 1}"} for i, p in enumerate(sc["posts"])]
    rows = []
    for q in sc["quotes"]:
        posts = [p for p in named if norm(p["creatorId"]) == norm(q["creatorId"])]
        used, _ = used_posts(posts, sc["asOf"], s)
        if len(used) < MIN_ELIGIBLE:
            continue
        hidden = min(used, key=lambda p: (-date.fromisoformat(p["postDate"]).toordinal(), p["idx"]))
        # Only the hidden row is removed (an exact duplicate row of it, if any, stays); views before the factor.
        views, _, _ = reach_full([p for i, p in enumerate(posts) if i != hidden["idx"]], sc["asOf"], {**s, "brandedFactor": 1.0})
        v = hidden["views"]
        rows.append({"creatorId": q["creatorId"], "platform": q["platform"], "hiddenId": hidden["id"], "actual": v, **views,
                     "inside": views["p25"] <= v <= views["p75"],
                     "error": (v - views["p50"]) / views["p50"] if views["p50"] != 0 else None})
    groups = [cal_group(pf, [r for r in rows if r["platform"] == pf]) for pf in PLATFORMS if any(r["platform"] == pf for r in rows)]
    return {"rows": rows, "groups": groups, "overall": cal_group("all", rows) if rows else None}


def load_pair(scen_file, res_file):
    scen = {s["name"]: s for s in json.load(open(scen_file))}
    if not os.path.exists(res_file):
        print(f"skipped: {res_file} missing")
        return scen, None
    return scen, json.load(open(res_file))


def check_lens2(failures):
    scen, engine = load_pair("tests/fixtures/lens2-scenarios.json", "tests/fixtures/lens2-results.json")
    exp_all = {n: lens2(s["quote"], s["creatorId"], s["deals"], s.get("settings")) for n, s in scen.items()}
    verdicts, flags = {}, {}
    for e in exp_all.values():
        verdicts[e["verdict"]] = verdicts.get(e["verdict"], 0) + 1
        f = e["ownHistory"]["flag"] if e["ownHistory"] else None
        flags[f] = flags.get(f, 0) + 1
    print(f"lens 2: {len(scen)} scenarios · verdict mix {dict(sorted(verdicts.items()))} · own-history flags {dict(sorted(flags.items(), key=str))}")
    if engine is None:
        return
    for row in engine:
        name, got = row["name"], row["result"]
        if not got["ok"]:
            failures.append(f"lens2 {name}: engine rejected input {got['errors']}")
            continue
        exp = exp_all[name]
        actual = {**got, "verdict": got["verdict"]["verdict"], "reason": (got["verdict"]["reason"] or {}).get("code")}
        if got["verdict"]["lean"] is not None:
            failures.append(f"lens2 {name}.lean: expected null, engine={got['verdict']['lean']}")
        for k, v in exp.items():
            if not close(v, actual.get(k)):
                failures.append(f"lens2 {name}.{k}: python={v} engine={actual.get(k)}")
    if len(engine) != len(scen):
        failures.append(f"lens2: {len(scen)} scenarios but {len(engine)} engine results")


def check_batch(failures):
    scen, engine = load_pair("tests/fixtures/batch-scenarios.json", "tests/fixtures/batch-results.json")
    exp_all = {n: batch(s) for n, s in scen.items()}
    rows = [r for e in exp_all.values() for r in e["rows"]]
    print(f"batch: {len(scen)} scenarios, {len(rows)} creators · null value scores {sum(r['valueScore'] is None for r in rows)}"
          f" · lens 2 mix {dict(sorted((v, sum(r['lens2'] == v for r in rows)) for v in {r['lens2'] for r in rows}))}")
    exp_cal = {n: calibration(s) for n, s in scen.items()}
    cal = [r for c in exp_cal.values() for r in c["rows"]]
    used = [r["usedCount"] for r in rows]
    by_pf = {pf: cal_group(pf, [r for r in cal if r["platform"] == pf]) for pf in PLATFORMS if any(r["platform"] == pf for r in cal)}
    print(f"calibration: {len(cal)} eligible creators · used 6/7/8: {used.count(6)}/{used.count(7)}/{used.count(8)}"
          f" · coverage {cal_group('all', cal)['coverage']:.3f} ({', '.join(f'{k} {g['coverage']:.2f} n={g['n']}' for k, g in by_pf.items())})"
          f" · hidden = P25/P75: {sum(r['actual'] == r['p25'] for r in cal)}/{sum(r['actual'] == r['p75'] for r in cal)}"
          f" · P50 = 0: {sum(r['p50'] == 0 for r in cal)}")
    if engine is None:
        return
    for row in engine:
        name, got = row["name"], row["result"]
        if not got["ok"]:
            failures.append(f"batch {name}: engine rejected input {got['errors']}")
            continue
        exp = exp_all[name]
        if got["ignoredPosts"] != exp["ignoredPosts"]:
            failures.append(f"batch {name}.ignoredPosts: python={exp['ignoredPosts']} engine={got['ignoredPosts']}")
        order = [r["creatorId"] for r in exp["rows"]], [r["creatorId"] for r in got["rows"]]
        if order[0] != order[1]:
            failures.append(f"batch {name}: order python={order[0]} engine={order[1]}")
            continue
        for e, g in zip(exp["rows"], got["rows"]):
            for k, v in e.items():
                if not close(v, g.get(k)):
                    failures.append(f"batch {name}[{e['creatorId']}].{k}: python={v} engine={g.get(k)}")
        ec, gc = exp_cal[name], got.get("calibration")
        if gc is None:
            failures.append(f"batch {name}.calibration: missing in engine output")
            continue
        ids = [r["creatorId"] for r in ec["rows"]], [r["creatorId"] for r in gc["rows"]]
        if ids[0] != ids[1]:
            failures.append(f"batch {name}.calibration: rows python={ids[0]} engine={ids[1]}")
        else:
            for e, g in zip(ec["rows"], gc["rows"]):
                for k, v in e.items():
                    if not close(v, g.get(k)):
                        failures.append(f"batch {name}.calibration[{e['creatorId']}].{k}: python={v} engine={g.get(k)}")
        for k in ("groups", "overall"):
            if not close(ec[k], gc.get(k)) or (ec[k] is not None and len(ec[k]) != len(gc[k])):
                failures.append(f"batch {name}.calibration.{k}: python={ec[k]} engine={gc.get(k)}")
    if len(engine) != len(scen):
        failures.append(f"batch: {len(scen)} scenarios but {len(engine)} engine results")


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
    check_lens2(failures)
    check_batch(failures)
    if failures:
        print("\n".join(failures[:30]))
        print(f"{len(failures)} mismatches")
        sys.exit(1)
    print("all fields match")


main()
