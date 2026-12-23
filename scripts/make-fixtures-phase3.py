"""Generate seeded, synthetic Lens 2 and batch scenarios (PRD §7.3, §7.6) for the cross-check.

Synthetic data only. Run once and commit the output: python3 scripts/make-fixtures-phase3.py
"""
import json
import random
from datetime import date, timedelta

AS_OF = date(2026, 12, 22)
rng = random.Random(20261222)

TIER_FOLLOWERS = {"nano": (1_000, 9_500), "micro": (12_000, 95_000), "mid": (110_000, 480_000), "macro": (520_000, 980_000), "mega": (1_100_000, 5_000_000)}
TIER_RATE = {"nano": 300_000, "micro": 1_500_000, "mid": 6_000_000, "macro": 15_000_000, "mega": 40_000_000}
TIER_VIEWS = {"nano": 5_000, "micro": 40_000, "mid": 150_000, "macro": 600_000, "mega": 2_000_000}
PLATFORMS = {"tiktok": "video", "instagram_reels": "reel", "instagram_feed": "feed post", "youtube": "dedicated video"}
PERIODS = ["2025-11", "2025-12"] + [f"2026-{m:02d}" for m in range(1, 13)]
CLEAN_NOTES = ["", "standard post", "repeat client", "2 revisions", "Brand brief v2", "posted on time"]
FLAG_NOTES = ["bundled with 3 stories", "Boosted via ads", "Paket hemat", "includes store Visitors", "DISKON 20%", "promo code",
              "extra story", "bonus repost", "kunjungan toko", "tambahan 1 story", "packaged rate", "discounted", "ADS-only"]
# Contain a keyword but no token STARTS with one, so they must stay clean.
NEAR_MISS = ["embundle note", "unboosted", "roadshow", "ad hoc", "superpromo", "nonbonus", "re-booked", "leads only"]


def variant(s):
    """Same id/deliverable after normalising: case, surrounding and inner spaces."""
    return rng.choice([s, s, s.upper(), s.title(), f"  {s} ", s.replace(" ", "   ")])


def norm(s):
    return " ".join(s.lower().split())


def note():
    r = rng.random()
    return rng.choice(FLAG_NOTES) if r < 0.15 else rng.choice(NEAR_MISS) if r < 0.25 else rng.choice(CLEAN_NOTES) if r < 0.75 else None


def deal(cid, platform, deliverable, rate, period, followers=None, notes=None):
    d = {"creatorId": cid, "platform": platform, "deliverable": deliverable, "rateIdr": rate, "period": period}
    if rng.random() < 0.7:
        d["brand"] = f"Brand {rng.choice('ABCDEFGH')}"
    if notes is not None:
        d["notes"] = notes
    if followers:
        d["followers"] = followers
    return d


def make_deals(me, platform, deliv, t, own_periods, n_peers, exact=False, first=0):
    """Own deals for `me` plus deals from `n_peers` other creators. exact=True makes every peer count."""
    deals = []
    own_rate = TIER_RATE[t] * rng.uniform(0.6, 1.4)
    if me:
        for per in sorted(rng.sample(PERIODS, own_periods)):
            own_rate *= rng.uniform(0.8, 1.35)
            for _ in range(rng.choice([1, 1, 2, 3])):
                f = rng.randint(*TIER_FOLLOWERS[t]) if rng.random() < 0.5 else None
                deals.append(deal(variant(me), platform, variant(deliv), round(own_rate * rng.uniform(0.9, 1.1), -3), per, f, note()))
    for k in range(n_peers):
        cid = rng.choice([f"cr-{200 + first + k:03d}", f"kol {150 + first + k}"])  # never a quoted id
        pt = t if exact or rng.random() < 0.85 else rng.choice(list(TIER_FOLLOWERS))
        has_f = exact or rng.random() < 0.85
        for _ in range(1 if exact else rng.choice([1, 1, 2, 4, 6])):  # a peer with many deals still counts once
            f = rng.randint(*TIER_FOLLOWERS[pt]) if has_f and (exact or rng.random() < 0.8) else None
            deals.append(deal(variant(cid), platform, variant(deliv), round(TIER_RATE[pt] * rng.uniform(0.5, 1.6), -3),
                              rng.choice(PERIODS), f, rng.choice(CLEAN_NOTES) if exact else note()))
    return deals


def noise_deals(platform, deliv, ids, t):
    """Same creators, but another platform or deliverable: must never match."""
    out = []
    for _ in range(rng.randint(0, 4)):
        p, dv = (rng.choice([x for x in PLATFORMS if x != platform]), deliv) if rng.random() < 0.5 else (platform, rng.choice(["story", "live", "videos", "feedpost"]))
        out.append(deal(rng.choice(ids), p, dv, round(TIER_RATE[t] * rng.uniform(0.3, 3), -3), rng.choice(PERIODS), rng.randint(*TIER_FOLLOWERS[t]), note()))
    return out


def flagged_ids(deals):
    return [f"deal-{i + 1}" for i, d in enumerate(deals) if d.get("notes") in FLAG_NOTES]


def lens2_scenario(name, n_peers=None, own_periods=None, quote_id=None, exact=False, no_deals=False):
    platform = rng.choice(list(PLATFORMS))
    deliv = PLATFORMS[platform]
    t = rng.choice(list(TIER_FOLLOWERS))
    me = quote_id if quote_id is not None else rng.choice([f"cr-{rng.randint(1, 99):03d}", f"kol {rng.randint(1, 49):02d}"])
    own_periods = rng.choice([0, 1, 2, 3, 4]) if own_periods is None else own_periods
    n_peers = rng.randint(2, 12) if n_peers is None else n_peers
    deals = [] if no_deals else make_deals(me, platform, deliv, t, own_periods, n_peers, exact)
    if deals and not exact:
        deals += noise_deals(platform, deliv, [variant(me or "cr-300"), "cr-301"], t)
    rng.shuffle(deals)
    own = sorted((d["period"], d["rateIdr"]) for d in deals if me and norm(d["creatorId"]) == me and d["platform"] == platform)
    rate = round((own[-1][1] if own else TIER_RATE[t]) * rng.uniform(0.45, 2.0), -3)  # around the latest own rate
    sc = {"name": name,
          "quote": {"platform": platform, "followers": rng.randint(*TIER_FOLLOWERS[t]), "deliverable": variant(deliv), "rateIdr": rate},
          "creatorId": variant(me) if me else "",
          "deals": deals}
    if rng.random() < 0.35:
        settings = {}
        if rng.random() < 0.5:
            settings["tolerance"] = rng.choice([0.1, 0.2, 0.5])
        if rng.random() < 0.3 and not exact:
            settings["minPeers"] = rng.choice([3, 4, 6])
        if rng.random() < 0.25:
            settings["keywords"] = ["bundle", "boost", "promo", "visit"]  # lower-case: see crosscheck.py note
        ids = flagged_ids(deals)
        if ids:
            settings["includeDealIds"] = rng.sample(ids, rng.randint(1, len(ids))) + (["deal-1"] if rng.random() < 0.3 else [])
        sc["settings"] = settings
    return sc


lens2 = [lens2_scenario("l2-no-deals", no_deals=True)]
lens2 += [lens2_scenario(f"l2-exact-{n}-peers-{k}", n_peers=n, exact=True, own_periods=2) for n in (4, 5, 6) for k in range(3)]
lens2 += [lens2_scenario(f"l2-no-creator-{k}", quote_id="", n_peers=rng.randint(4, 9)) for k in range(8)]
lens2 += [lens2_scenario(f"l2-own-only-{k}", n_peers=0, own_periods=rng.randint(1, 4)) for k in range(6)]
lens2 += [lens2_scenario(f"l2-r{k:03d}") for k in range(120 - len(lens2))]

with open("tests/fixtures/lens2-scenarios.json", "w") as f:
    json.dump(lens2, f, indent=1)


def posts_for(cid, n, base):
    out = []
    for j in range(n):
        views = max(0, int(rng.lognormvariate(0, 0.6) * base))
        likes = int(views * rng.uniform(0.01, 0.12))
        p = {"creatorId": variant(cid),
             "postDate": (AS_OF - timedelta(days=rng.randint(0, 90))).isoformat(),
             "views": views, "likes": likes,
             "comments": int(likes * rng.uniform(0, 0.1)), "shares": int(likes * rng.uniform(0, 0.05)),
             "isPinned": rng.random() < 0.08}
        if rng.random() < 0.7:
            p["postId"] = f"{cid.replace(' ', '')}-p{j + 1}"
        if rng.random() < 0.5:
            p["isSponsored"] = rng.random() < 0.35
        out.append(p)
    if n > 3 and rng.random() < 0.3:
        out.append(dict(out[0]))  # exact duplicate row, same creatorId spelling
    return out


def batch_scenario(name, n, ties=False, target=True, no_posts_share=0.2):
    platform, deliv = "tiktok", "video"
    cids = [rng.choice([f"cr-{k:03d}", f"kol {k:02d}"]) for k in rng.sample(range(1, 99), n)]
    quotes, posts, deals = [], [], []
    for cid in cids:
        t = rng.choice(list(TIER_FOLLOWERS))
        quotes.append({"creatorId": rng.choice([cid, cid, cid.upper()]), "platform": platform,
                       "followers": rng.randint(*TIER_FOLLOWERS[t]), "deliverable": variant(deliv),
                       "rateIdr": round(TIER_RATE[t] * rng.uniform(0.4, 2.2), -3)})
        if rng.random() >= no_posts_share:
            posts += posts_for(cid, rng.choice([2, 4, 6, 9, 12, 16]), TIER_VIEWS[t])
        deals += make_deals(cid, platform, deliv, t, rng.randint(0, 3), 0)
    if ties:  # an identical twin under another id: same value score, order falls back to creator id
        twin = "cr-000"
        quotes.append({**quotes[0], "creatorId": twin})
        posts += [{**p, "creatorId": twin} for p in posts if norm(p["creatorId"]) == cids[0]]
    posts += posts_for("cr-999", rng.randint(0, 4), 40_000)  # no quote: ignored
    for j, t in enumerate(rng.sample(list(TIER_FOLLOWERS), 3)):  # peer pool; tiers without one stay "not enough peers"
        deals += make_deals("", platform, deliv, t, 0, rng.randint(4, 10), first=20 * j)
    rng.shuffle(posts)
    rng.shuffle(deals)
    band = None
    if target:
        mid = rng.uniform(5_000, 60_000)
        band = {"low": mid * 0.85, "high": mid * 1.15}
    return {"name": name, "quotes": quotes, "posts": posts, "deals": deals, "targetBand": band, "marketBand": None, "asOf": AS_OF.isoformat()}


batch = [batch_scenario("b-one-creator", 1), batch_scenario("b-one-creator-no-posts", 1, no_posts_share=1),
         batch_scenario("b-no-target", 4, target=False), batch_scenario("b-tie-0", 3, ties=True, no_posts_share=0),
         batch_scenario("b-tie-1", 5, ties=True, no_posts_share=0), batch_scenario("b-tie-no-target", 3, ties=True, target=False)]
batch += [batch_scenario(f"b-r{k:02d}", rng.randint(2, 7)) for k in range(25 - len(batch))]


# ---- Calibration (PRD §7.7): creators built to hit each rule; appended so the scenarios above keep their seed ----
def cal_post(cid, j, days, views, pinned=False, spon=None):
    likes = int(views * rng.uniform(0.01, 0.12))
    p = {"creatorId": variant(cid), "postDate": (AS_OF - timedelta(days=days)).isoformat(), "views": views, "likes": likes,
         "comments": int(likes * rng.uniform(0, 0.1)), "shares": int(likes * rng.uniform(0, 0.05)), "isPinned": pinned}
    if rng.random() < 0.7:
        p["postId"] = f"{cid}-p{j}"
    if spon is not None:
        p["isSponsored"] = spon
    return p


def cal_creator(cid, kind, base):
    """(days, views, pinned, sponsored) per post; days >= 10 are mature under both maturity settings."""
    days = sorted(rng.sample(range(10, 150), 18))
    tight = lambda: max(1, int(base * rng.uniform(0.85, 1.15)))
    wide = lambda: int(rng.lognormvariate(0, 0.7) * base)
    if kind in ("n6", "n7", "n8"):  # exactly 6 / 7 / 8 used posts (6 is ineligible)
        spec = [(d, tight(), False, None) for d in days[: int(kind[1])]]
    elif kind == "tie":  # 2-3 posts on the newest date: the first in the posts file is hidden
        spec = [(d, wide(), False, None) for d in days[: rng.randint(7, 11)]]
        spec += [(days[0], wide(), False, None) for _ in range(rng.randint(1, 2))]
    elif kind == "masked":  # newest posts are pinned or too recent (day 5 is used only with maturityDays 3)
        spec = [(d, wide(), False, None) for d in days[: rng.randint(6, 10)]]
        spec += [(8, wide(), True, None), (2, wide(), False, None), (5, wide(), False, None)]
    elif kind == "sponsored":  # >= 3 clean sponsored: the pool is sponsored, non-sponsored posts are ignored
        spec = [(d, wide(), False, True) for d in days[: rng.randint(3, 10)]]
        spec += [(d, wide() * 3, False, rng.choice([False, None])) for d in days[10:14]]
    elif kind == "nonsponsored":  # 1-2 sponsored posts only: the pool is non-sponsored, factor applies to reach
        spec = [(d, wide(), False, rng.choice([False, None])) for d in days[: rng.randint(7, 11)]]
        spec += [(d, wide(), False, True) for d in days[12: 12 + rng.randint(1, 2)]]
    elif kind == "outlier":  # IQR rule fires in the full run and/or the run without the hidden post
        spec = [(d, tight(), False, None) for d in days[: rng.randint(7, 10)]]
        spec += [(d, base * rng.choice([8, 20, 50]), False, None) for d in rng.sample(days[:12], rng.randint(1, 2))]
        if rng.random() < 0.5:
            spec.append((rng.choice(days[:12]), int(base * 0.05), False, None))
    elif kind == "long":  # more than 12 clean posts: the run without the hidden post pulls in the 13th
        spec = [(d, wide(), False, None) for d in days[: rng.randint(13, 16)]]
    elif kind in ("p25", "p75"):  # hidden views equal the prediction's P25 / P75 exactly (9 others: index 2 / 6)
        rest = sorted(int(base * f) for f in (0.8, 0.9, 0.95, 1.0, 1.05, 1.1, 1.2, 1.3, 1.5))
        spec = [(days[0], rest[2 if kind == "p25" else 6], False, None)] + [(d, v, False, None) for d, v in zip(days[1:], rng.sample(rest, 9))]
    elif kind == "zero":  # P50 = 0: error is null
        spec = [(d, 0, False, None) for d in days[: rng.randint(8, 11)]]
        spec += [(d, rng.choice([0, 5, 40]), False, None) for d in days[11: 11 + rng.randint(0, 3)]]
    else:  # random mix
        spec = [(d, wide(), rng.random() < 0.08, rng.choice([None, None, False, True])) for d in days[: rng.randint(5, 15)]]
    return [cal_post(cid, j + 1, *x) for j, x in enumerate(spec)]


CAL_KINDS = ["n6", "n7", "n8", "tie", "masked", "sponsored", "nonsponsored", "outlier", "long", "p25", "p75", "zero", "random"]


def cal_scenario(name, settings, kinds):
    quotes, posts = [], []
    for k, kind in enumerate(kinds):
        cid = f"cr-{k + 1:03d}"
        platform = rng.choice(list(PLATFORMS))
        t = rng.choice(list(TIER_FOLLOWERS))
        quotes.append({"creatorId": rng.choice([cid, cid, cid.upper()]), "platform": platform, "followers": rng.randint(*TIER_FOLLOWERS[t]),
                       "deliverable": PLATFORMS[platform], "rateIdr": round(TIER_RATE[t] * rng.uniform(0.4, 2.2), -3)})
        posts += cal_creator(cid, kind, TIER_VIEWS[t])
    rng.shuffle(posts)
    mid = rng.uniform(5_000, 60_000)
    sc = {"name": name, "quotes": quotes, "posts": posts, "deals": [], "targetBand": {"low": mid * 0.85, "high": mid * 1.15},
          "marketBand": None, "asOf": AS_OF.isoformat()}
    if settings:
        sc["settings"] = settings
    return sc


SETTINGS = [None, {"brandedFactor": 0.7}, {"maturityDays": 3}, {"maturityDays": 3, "brandedFactor": 0.7}]
for k in range(20):
    batch.append(cal_scenario(f"b-cal-{k:02d}", SETTINGS[k % 4], CAL_KINDS[k % 4:] + rng.sample(CAL_KINDS, 2) if k < 18 else ["zero", "p25", "p75"]))

with open("tests/fixtures/batch-scenarios.json", "w") as f:
    json.dump(batch, f, indent=1)
print(f"wrote {len(lens2)} lens 2 scenarios and {len(batch)} batch scenarios")
