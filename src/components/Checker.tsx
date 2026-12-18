"use client";

import { useMemo, useState, useSyncExternalStore, type ChangeEvent } from "react";
import {
  bandFromTarget,
  DEFAULT_SETTINGS,
  PLATFORMS,
  runCheck,
  type Band,
  type Platform,
  type Post,
  type QuickStats,
  type ValidationError,
} from "@/engine";
import { DEMO_CREATORS, DEMO_TARGET_CPM, demoPostsCsv } from "@/lib/demo";
import { parseNumber, parseOptionalNumber, parsePostsCsv } from "@/lib/parse";
import { Results } from "./Results";

const PLATFORM_LABEL: Record<Platform, string> = {
  tiktok: "TikTok",
  instagram_reels: "Instagram Reels",
  instagram_feed: "Instagram feed",
  youtube: "YouTube",
};

/** Today's date in the visitor's time zone, read on the client only (the page is prerendered at build time). */
function useToday(): string | null {
  return useSyncExternalStore(
    () => () => {},
    () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    },
    () => null,
  );
}

type Mode = "full" | "quick";
type TargetMode = "single" | "range";

function bandFromInputs(low: string, high: string, field: string, errors: ValidationError[]): Band | null {
  if (low.trim() === "" && high.trim() === "") return null;
  const band = { low: parseNumber(low), high: parseNumber(high) };
  if (!(band.low > 0) || !(band.high >= band.low)) {
    errors.push({ field, row: null, message: "enter both numbers, with the low value above 0 and not above the high value" });
    return null;
  }
  return band;
}

export function Checker() {
  const today = useToday();

  const [creatorName, setCreatorName] = useState("");
  const [platform, setPlatform] = useState<Platform>("tiktok");
  const [followers, setFollowers] = useState("");
  const [deliverable, setDeliverable] = useState("video");
  const [rate, setRate] = useState("");

  const [mode, setMode] = useState<Mode>("full");
  const [postsText, setPostsText] = useState("");
  const [quick, setQuick] = useState({ median: "", low: "", high: "", engagements: "" });

  const [targetMode, setTargetMode] = useState<TargetMode>("single");
  const [targetSingle, setTargetSingle] = useState("");
  const [tolerance, setTolerance] = useState("15");
  const [targetLow, setTargetLow] = useState("");
  const [targetHigh, setTargetHigh] = useState("");

  const [marketLow, setMarketLow] = useState("");
  const [marketHigh, setMarketHigh] = useState("");

  const [maturityDays, setMaturityDays] = useState(String(DEFAULT_SETTINGS.maturityDays));
  const [factor, setFactor] = useState(String(DEFAULT_SETTINGS.brandedFactor));
  const [asOfOverride, setAsOfOverride] = useState("");
  const [includeOutlierIds, setIncludeOutlierIds] = useState<string[]>([]);
  const [demoId, setDemoId] = useState("");

  const asOf = asOfOverride || today;

  function loadDemo(id: string) {
    setDemoId(id);
    const c = DEMO_CREATORS.find((d) => d.id === id);
    if (!c || !today) return;
    setCreatorName("");
    setPlatform(c.platform);
    setFollowers(String(c.followers));
    setDeliverable(c.deliverable);
    setRate(String(c.rateIdr));
    setMode("full");
    setPostsText(demoPostsCsv(c.id, today));
    setTargetMode("single");
    setTargetSingle(String(DEMO_TARGET_CPM));
    setTolerance("15");
    setIncludeOutlierIds([]);
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      setPostsText(text);
      setDemoId("");
      setIncludeOutlierIds([]);
    });
    e.target.value = "";
  }

  const computed = useMemo(() => {
    const inputErrors: ValidationError[] = [];
    let warnings: string[] = [];
    let posts: Post[] = [];
    let quickStats: QuickStats | undefined;

    const filled = rate.trim() !== "" && (mode === "full" ? postsText.trim() !== "" : quick.median.trim() !== "");
    if (!filled || !asOf) return { state: "empty" as const };

    if (mode === "full") {
      const parsed = parsePostsCsv(postsText);
      inputErrors.push(...parsed.errors);
      warnings = parsed.warnings;
      posts = parsed.posts;
      if (parsed.creatorIds.length > 1) {
        inputErrors.push({
          field: "creator_id",
          row: null,
          message: `found ${parsed.creatorIds.length} creators (${parsed.creatorIds.slice(0, 3).join(", ")}…); a single check takes one creator at a time`,
        });
      }
    } else {
      quickStats = {
        medianViews: parseNumber(quick.median),
        lowViews: parseOptionalNumber(quick.low),
        highViews: parseOptionalNumber(quick.high),
        medianEngagements: parseOptionalNumber(quick.engagements),
      };
    }

    let target: Band | null = null;
    if (targetMode === "single") {
      if (targetSingle.trim() !== "") {
        const t = parseNumber(targetSingle);
        const tol = parseNumber(tolerance) / 100;
        if (!(t > 0) || !(tol >= 0 && tol < 1)) {
          inputErrors.push({ field: "target", row: null, message: "target CPM must be above 0 and tolerance between 0 and 99%" });
        } else {
          target = bandFromTarget(t, tol);
        }
      }
    } else {
      target = bandFromInputs(targetLow, targetHigh, "target range", inputErrors);
    }
    const market = bandFromInputs(marketLow, marketHigh, "market range", inputErrors);

    if (inputErrors.length > 0) return { state: "errors" as const, errors: inputErrors, warnings };

    const quote = { platform, followers: parseNumber(followers), deliverable, rateIdr: parseNumber(rate) };
    const result = runCheck({
      quote,
      posts: mode === "full" ? posts : undefined,
      quick: mode === "quick" ? quickStats : undefined,
      targetBand: target,
      marketBand: market,
      asOf,
      settings: { maturityDays: parseNumber(maturityDays), brandedFactor: parseNumber(factor), includeOutlierIds },
    });
    if (!result.ok) return { state: "errors" as const, errors: result.errors, warnings };
    return { state: "ok" as const, result, quote, target, market, posts, warnings };
  }, [
    asOf,
    rate,
    mode,
    postsText,
    quick,
    targetMode,
    targetSingle,
    tolerance,
    targetLow,
    targetHigh,
    marketLow,
    marketHigh,
    platform,
    followers,
    deliverable,
    maturityDays,
    factor,
    includeOutlierIds,
  ]);

  const toggleOutlier = (id: string) =>
    setIncludeOutlierIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <div className="layout">
      <form className="inputs" onSubmit={(e) => e.preventDefault()} aria-label="Quote details">
        <div className="card">
          <label>
            Try an example (synthetic data)
            <select value={demoId} onChange={(e) => loadDemo(e.target.value)} disabled={!today}>
              <option value="">Choose a demo creator…</option>
              {DEMO_CREATORS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}: {c.story}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="card">
          <legend>
            <span className="step">1</span>The quote
          </legend>
          <div className="grid2">
            <label>
              Platform
              <select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Followers
              <input inputMode="numeric" value={followers} onChange={(e) => setFollowers(e.target.value)} placeholder="250000" />
            </label>
            <label>
              Deliverable
              <input value={deliverable} onChange={(e) => setDeliverable(e.target.value)} placeholder="video" />
            </label>
            <label>
              Quoted rate (IDR)
              <input inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="9.000.000" />
            </label>
          </div>
          <label style={{ marginTop: 10 }}>
            Creator name (optional, used in the message)
            <input value={creatorName} onChange={(e) => setCreatorName(e.target.value)} />
          </label>
        </fieldset>

        <fieldset className="card">
          <legend>
            <span className="step">2</span>Their recent posts
          </legend>
          <div className="seg" role="group" aria-label="Input mode">
            <button type="button" aria-pressed={mode === "full"} onClick={() => setMode("full")}>
              Post list (CSV)
            </button>
            <button type="button" aria-pressed={mode === "quick"} onClick={() => setMode("quick")}>
              Quick numbers
            </button>
          </div>
          {mode === "full" ? (
            <>
              <label>
                Paste CSV rows
                <textarea
                  value={postsText}
                  onChange={(e) => {
                    setPostsText(e.target.value);
                    setDemoId("");
                  }}
                  spellCheck={false}
                  placeholder={"post_date,views,likes,comments,shares,is_pinned,is_sponsored\n2026-11-02,120000,5400,210,90,false,false"}
                />
              </label>
              <div className="row" style={{ marginTop: 8 }}>
                <label className="btn" style={{ color: "var(--fg)" }}>
                  Upload CSV
                  <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" />
                </label>
                <a className="hint" href="/templates/posts.csv" download style={{ margin: 0 }}>
                  Download the template
                </a>
              </div>
              <p className="hint">Needs post_date and views. Likes, comments, shares, is_pinned and is_sponsored are optional.</p>
            </>
          ) : (
            <>
              <div className="grid2">
                <label>
                  Median views
                  <input inputMode="numeric" value={quick.median} onChange={(e) => setQuick({ ...quick, median: e.target.value })} />
                </label>
                <label>
                  Median engagements (optional)
                  <input inputMode="numeric" value={quick.engagements} onChange={(e) => setQuick({ ...quick, engagements: e.target.value })} />
                </label>
                <label>
                  Low views (optional)
                  <input inputMode="numeric" value={quick.low} onChange={(e) => setQuick({ ...quick, low: e.target.value })} />
                </label>
                <label>
                  High views (optional)
                  <input inputMode="numeric" value={quick.high} onChange={(e) => setQuick({ ...quick, high: e.target.value })} />
                </label>
              </div>
              <p className="hint">Quick mode always has low confidence. Low and high make the range more honest.</p>
            </>
          )}
        </fieldset>

        <fieldset className="card">
          <legend>
            <span className="step">3</span>Your budget (Lens 1)
          </legend>
          <div className="seg" role="group" aria-label="Target type">
            <button type="button" aria-pressed={targetMode === "single"} onClick={() => setTargetMode("single")}>
              One target
            </button>
            <button type="button" aria-pressed={targetMode === "range"} onClick={() => setTargetMode("range")}>
              Range
            </button>
          </div>
          {targetMode === "single" ? (
            <div className="grid2">
              <label>
                Target cost per 1,000 views (IDR)
                <input inputMode="numeric" value={targetSingle} onChange={(e) => setTargetSingle(e.target.value)} placeholder="20000" />
              </label>
              <label>
                Tolerance ± %<span className="assume">assumption</span>
                <input inputMode="numeric" value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
              </label>
            </div>
          ) : (
            <div className="grid2">
              <label>
                Lowest CPM (IDR)
                <input inputMode="numeric" value={targetLow} onChange={(e) => setTargetLow(e.target.value)} />
              </label>
              <label>
                Highest CPM (IDR)
                <input inputMode="numeric" value={targetHigh} onChange={(e) => setTargetHigh(e.target.value)} />
              </label>
            </div>
          )}
          <p className="hint">CPM = what you pay for every 1,000 views. Your own number, not a market rate.</p>
        </fieldset>

        <div className="card">
          <details>
            <summary>Market range (Lens 3, optional)</summary>
            <div className="grid2">
              <label>
                Lowest CPM (IDR)
                <input inputMode="numeric" value={marketLow} onChange={(e) => setMarketLow(e.target.value)} />
              </label>
              <label>
                Highest CPM (IDR)
                <input inputMode="numeric" value={marketHigh} onChange={(e) => setMarketHigh(e.target.value)} />
              </label>
            </div>
            <p className="hint">Use a range from a source you trust and note where it came from.</p>
          </details>
        </div>

        <div className="card">
          <details>
            <summary>Settings</summary>
            <div className="grid2">
              <label>
                Ignore posts younger than (days)<span className="assume">assumption</span>
                <input inputMode="numeric" value={maturityDays} onChange={(e) => setMaturityDays(e.target.value)} />
              </label>
              <label>
                Branded factor (1 = off)<span className="assume">assumption</span>
                <input inputMode="decimal" value={factor} onChange={(e) => setFactor(e.target.value)} />
              </label>
              <label>
                Measure post age as of
                <input type="date" value={asOfOverride || today || ""} onChange={(e) => setAsOfOverride(e.target.value)} />
              </label>
            </div>
            <p className="hint">
              The branded factor scales reach for normal posts when the creator has fewer than 3 sponsored posts. Sponsored posts often get
              fewer views; set it only if you have a reason.
            </p>
          </details>
        </div>
      </form>

      <div className="results">
        {computed.state === "empty" && (
          <div className="card empty">
            Enter a quoted rate and the creator&apos;s posts (or quick numbers) to see the verdict. Not sure where to start? Pick a demo creator.
          </div>
        )}
        {computed.state !== "empty" && computed.warnings.length > 0 && (
          <div className="warnings" role="status">
            <ul>
              {computed.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {computed.state === "errors" && (
          <div className="errors" role="alert">
            <strong>Fix these to see the verdict:</strong>
            <ul>
              {computed.errors.slice(0, 12).map((e, i) => (
                <li key={i}>
                  {e.row !== null ? `Row ${e.row}, ` : ""}
                  {e.field.replace(/_/g, " ")}: {e.message}
                </li>
              ))}
              {computed.errors.length > 12 && <li>…and {computed.errors.length - 12} more</li>}
            </ul>
          </div>
        )}
        {computed.state === "ok" && (
          <Results
            quote={computed.quote}
            result={computed.result}
            target={computed.target}
            market={computed.market}
            posts={computed.posts}
            creatorName={creatorName}
            onToggleOutlier={toggleOutlier}
          />
        )}
      </div>
    </div>
  );
}
