"""Generate seeded, synthetic engine scenarios for the cross-check (no real data).

Run once and commit the output: python3 scripts/make-fixtures.py
"""
import json
import random
from datetime import date, timedelta

AS_OF = date(2026, 12, 18)
rng = random.Random(20261218)
scenarios = []

for i in range(120):
    n = rng.randint(0, 18)
    base = rng.choice([5_000, 40_000, 150_000, 600_000, 2_000_000])
    posts = []
    for j in range(n):
        views = max(0, int(rng.lognormvariate(0, 0.6) * base))
        if rng.random() < 0.06:
            views *= rng.choice([0, 12])  # occasional zero or viral spike
        likes = int(views * rng.uniform(0.01, 0.12))
        posts.append({
            "postId": f"p{j + 1}",
            "postDate": (AS_OF - timedelta(days=rng.randint(0, 90))).isoformat(),
            "views": views,
            "likes": likes,
            "comments": int(likes * rng.uniform(0, 0.1)),
            "shares": int(likes * rng.uniform(0, 0.05)),
            "isPinned": rng.random() < 0.08,
            **({"isSponsored": rng.random() < 0.35} if i % 3 else {}),
        })
    rate = rng.choice([1, 3, 8, 20, 60]) * 1_000_000
    if n > 3 and rng.random() < 0.2:
        posts.append({**posts[0], "postId": "dup"})  # exact duplicate apart from id
    # Half the targets sit near the quote's own CPM so every verdict shows up; the rest are fixed values.
    if rng.random() < 0.5:
        target = rate / max(base, 1) * 1000 * rng.uniform(0.4, 2.5)
    else:
        target = rng.choice([None, 5_000, 15_000, 40_000, 120_000])
    scenarios.append({
        "name": f"s{i:02d}",
        "quote": {"platform": "tiktok", "followers": rng.choice([8_000, 50_000, 300_000, 800_000, 3_000_000]), "deliverable": "video", "rateIdr": rate},
        "posts": posts,
        "targetBand": None if target is None else {"low": target * 0.85, "high": target * 1.15},
        "marketBand": rng.choice([None, {"low": 10_000, "high": 30_000}]),
        "settings": {"brandedFactor": rng.choice([1, 1, 0.6, 0.8])},
        "asOf": AS_OF.isoformat(),
    })

for k, quick in enumerate([
    {"medianViews": 120_000},
    {"medianViews": 120_000, "lowViews": 60_000, "highViews": 300_000, "medianEngagements": 5_000},
    {"medianViews": 40_000, "lowViews": 0, "highViews": 90_000},
]):
    scenarios.append({
        "name": f"q{k}",
        "quote": {"platform": "instagram_reels", "followers": 200_000, "deliverable": "reel", "rateIdr": 6_000_000},
        "quick": quick,
        "targetBand": {"low": 17_000, "high": 23_000},
        "marketBand": None,
        "settings": {"brandedFactor": 0.8 if k == 1 else 1},
        "asOf": AS_OF.isoformat(),
    })

# Weak-case pricing: repeat every third scenario with the fair rate based on P25 views.
scenarios += [{**s, "name": f"{s['name']}-weak", "settings": {**s["settings"], "priceOn": "weak"}} for s in scenarios[::3]]

with open("tests/fixtures/scenarios.json", "w") as f:
    json.dump(scenarios, f, indent=1)
print(f"wrote {len(scenarios)} scenarios")
