"use client";

import { useState } from "react";
import type { Band, CheckResult, ExclusionReason, Post, Quote, Verdict, VerdictResult } from "@/engine";
import { formatCount, formatCpm, formatIdr, formatSmallIdr, orDash, type Lang } from "@/lib/format";
import { recommend } from "@/lib/recommendation";
import { CpmStrip } from "./CpmStrip";

type Ok = Extract<CheckResult, { ok: true }>;

const VERDICT_LABEL: Record<Verdict, string> = {
  fair: "Fair",
  overpriced: "Overpriced",
  underpriced: "Underpriced",
  borderline: "Borderline",
  unrated: "Unrated",
};

const REASON_LABEL: Record<ExclusionReason, string> = {
  pinned: "Pinned",
  too_recent: "Too recent, still growing",
  duplicate: "Duplicate row",
  sponsored_too_few: "Sponsored, but fewer than 3",
  not_sponsored: "Normal post (sponsored posts used)",
  older_than_newest_n: "Older than the newest 12",
  outlier: "Outlier",
};

const CONFIDENCE_NOTE = {
  low: "Low: quick mode, fewer than 6 usable posts, or views vary more than 3× between weak and strong posts.",
  medium: "Medium: 6–9 usable posts with a normal spread.",
  high: "High: 10 or more usable posts with a normal spread.",
} as const;

function verdictText(v: VerdictResult): string {
  if (v.verdict === "borderline") return `Borderline, leans ${v.lean}`;
  return VERDICT_LABEL[v.verdict];
}

function LensCard({ name, result, sub }: { name: string; result: VerdictResult | null; sub: string }) {
  const verdict = result?.verdict ?? "unrated";
  return (
    <div className={`lens v-${verdict}`}>
      <div className="name">{name}</div>
      <div className="verdict">{result ? VERDICT_LABEL[verdict] : "—"}</div>
      <div className="sub">{result?.verdict === "borderline" ? `leans ${result.lean}` : sub}</div>
    </div>
  );
}

type Props = {
  quote: Quote;
  result: Ok;
  target: Band | null;
  market: Band | null;
  posts: Post[];
  creatorName: string;
  onToggleOutlier: (id: string) => void;
};

export function Results({ quote, result, target, market, posts, creatorName, onToggleOutlier }: Props) {
  const [lang, setLang] = useState<Lang>("en");
  const [copied, setCopied] = useState(false);
  const { reach, prices } = result;

  const rated = [result.lens1, result.lens3].filter((v) => v.verdict !== "unrated");
  const agreement =
    rated.length === 0
      ? "No lens is rated yet: set your target CPM range."
      : rated.length === 1
        ? `1 lens rated: ${verdictText(rated[0])}.`
        : rated[0].verdict === rated[1].verdict
          ? `Both rated lenses agree: ${verdictText(rated[0])}.`
          : `The lenses disagree: your target says ${verdictText(result.lens1)}, the market says ${verdictText(result.lens3)}.`;

  const reco = recommend(quote, reach, result.fairRate, lang, creatorName);
  const byId = new Map(posts.map((p, i) => [p.postId ?? `row-${i + 1}`, p]));
  const excludedRows = [
    ...reach.excluded.map((e) => ({ ...e, kept: false })),
    ...reach.keptOutlierIds.map((id) => ({ id, reason: "outlier" as const, kept: true })),
  ];

  async function copy() {
    if (!reco) return;
    try {
      await navigator.clipboard.writeText(reco.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div aria-live="polite">
      <section className="card" aria-labelledby="verdict-h">
        <h2 id="verdict-h" className="section-title">
          Verdict
        </h2>
        <div className="lenses">
          <LensCard name="Lens 1 · your target" result={result.lens1} sub={target ? `confidence: ${reach.confidence}` : "set a target CPM"} />
          <LensCard name="Lens 2 · past deals" result={null} sub="coming soon" />
          <LensCard name="Lens 3 · market" result={result.lens3} sub={market ? `confidence: ${reach.confidence}` : "no range set"} />
        </div>
        <p className="agreement">{agreement}</p>
        <CpmStrip cpm={prices.cpm} target={target} market={market} />
        {result.lens1.reason && target && <p className="note">Unrated because: {result.lens1.reason}.</p>}
      </section>

      {reco && (
        <section className="card" aria-labelledby="reco-h">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <h2 id="reco-h" className="section-title" style={{ margin: 0 }}>
              {reco.kind === "accept" ? "Recommendation" : "Counteroffer"}
            </h2>
            <div className="seg" role="group" aria-label="Language" style={{ margin: 0 }}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
                EN
              </button>
              <button type="button" aria-pressed={lang === "id"} onClick={() => setLang("id")}>
                ID
              </button>
            </div>
          </div>
          <div className={`reco ${reco.kind}`}>
            <p>{reco.text}</p>
            {reco.kind === "counter" && (
              <button type="button" className="btn primary" onClick={copy}>
                {copied ? "Copied" : "Copy message"}
              </button>
            )}
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="numbers-h">
        <h2 id="numbers-h" className="section-title">
          The numbers
        </h2>
        <dl className="kv">
          <dt>Expected views</dt>
          <dd>
            {reach.views ? (
              <>
                {formatCount(reach.views.p25)} – <b>{formatCount(reach.views.p50)}</b> – {formatCount(reach.views.p75)}
              </>
            ) : (
              "—"
            )}
          </dd>
          <dt>Fair rate</dt>
          <dd>
            {result.fairRate ? (
              <>
                {formatIdr(result.fairRate.low)} – <b>{formatIdr(result.fairRate.suggested)}</b> – {formatIdr(result.fairRate.high)}
                {result.fairRate.bandSource === "lens3" && <span className="note"> (from the market range)</span>}
              </>
            ) : (
              "— (needs a target or market range)"
            )}
          </dd>
          <dt>Value score</dt>
          <dd>{orDash(result.valueScore, (v) => `${v.toFixed(2)} ${v >= 1 ? "(better than the middle of your range)" : "(worse than the middle of your range)"}`)}</dd>
          <dt>Tier</dt>
          <dd style={{ textTransform: "capitalize" }}>{result.tier}</dd>
          <dt>Confidence</dt>
          <dd>{CONFIDENCE_NOTE[reach.confidence]}</dd>
        </dl>

        <table style={{ marginTop: 14 }}>
          <caption className="sr-only">Implied prices</caption>
          <thead>
            <tr>
              <th scope="col">Price</th>
              <th scope="col">Best case</th>
              <th scope="col">Typical</th>
              <th scope="col">Worst case</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Per 1,000 views (CPM)</th>
              <td>{orDash(prices.cpm.best, (v) => formatCpm(v))}</td>
              <td>{orDash(prices.cpm.p50, (v) => formatCpm(v))}</td>
              <td>{orDash(prices.cpm.worst, (v) => formatCpm(v))}</td>
            </tr>
            <tr>
              <th scope="row">Per view (CPV)</th>
              <td>{orDash(prices.cpv.best, (v) => formatSmallIdr(v))}</td>
              <td>{orDash(prices.cpv.p50, (v) => formatSmallIdr(v))}</td>
              <td>{orDash(prices.cpv.worst, (v) => formatSmallIdr(v))}</td>
            </tr>
            <tr>
              <th scope="row">Per engagement (CPE)</th>
              <td>{orDash(prices.cpe.best, (v) => formatSmallIdr(v))}</td>
              <td>{orDash(prices.cpe.p50, (v) => formatSmallIdr(v))}</td>
              <td>{orDash(prices.cpe.worst, (v) => formatSmallIdr(v))}</td>
            </tr>
          </tbody>
        </table>
        <p className="note">Best case uses the higher view estimate (P75), worst case the lower one (P25). Money is rounded for display.</p>
        {reach.factor !== 1 && (
          <p className="note">
            Reach is multiplied by your branded factor ×{reach.factor}
            <span className="assume">assumption</span>
          </p>
        )}
        {reach.pool === "sponsored" && <p className="note">Using the creator&apos;s own sponsored posts (3 or more), so no branded factor is applied.</p>}
        {reach.sponsoredRatioHint !== null && (
          <p className="note">
            Hint: this creator&apos;s sponsored posts get ×{reach.sponsoredRatioHint.toFixed(2)} the views of their normal posts.
          </p>
        )}
      </section>

      {reach.mode === "full" && (
        <section className="card" aria-labelledby="posts-h">
          <h2 id="posts-h" className="section-title">
            Posts used: {reach.usedIds.length} · set aside: {reach.excluded.length}
          </h2>
          {excludedRows.length === 0 ? (
            <p className="empty">Every post was used.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Post</th>
                  <th scope="col">Date</th>
                  <th scope="col">Views</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {excludedRows.map((e) => {
                  const p = byId.get(e.id);
                  return (
                    <tr key={`${e.id}-${e.reason}`}>
                      <td>{e.id}</td>
                      <td>{p?.postDate ?? "—"}</td>
                      <td>{p ? formatCount(p.views) : "—"}</td>
                      <td>
                        {e.reason === "outlier" ? (
                          <label style={{ display: "inline-flex", alignItems: "center", justifyContent: "flex-end", color: "inherit" }}>
                            <input type="checkbox" checked={e.kept} onChange={() => onToggleOutlier(e.id)} />
                            Outlier: use anyway
                          </label>
                        ) : (
                          REASON_LABEL[e.reason]
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
