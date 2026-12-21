"use client";

import { useState } from "react";
import type { Band, CheckResult, Post, Quote, VerdictResult } from "@/engine";
import { formatCount, formatCpm, formatIdr, formatSmallIdr, orDash, type Lang } from "@/lib/format";
import { deliverableLabel, messageText, type Strings } from "@/lib/i18n";
import { recommend } from "@/lib/recommendation";
import { CpmStrip } from "./CpmStrip";
import { CheckIcon, CopyIcon } from "./icons";
import { usePrefs } from "./prefs";

type Ok = Extract<CheckResult, { ok: true }>;

const PLATFORM_SHORT: Record<Quote["platform"], string> = {
  tiktok: "TikTok",
  instagram_reels: "IG Reels",
  instagram_feed: "IG feed",
  youtube: "YouTube",
};

const CONFIDENCE_BARS = { low: 1, medium: 2, high: 3 } as const;

function verdictText(v: VerdictResult, t: Strings): string {
  if (v.verdict === "borderline" && v.lean) return `${t.verdict.borderline}, ${t.leans(v.lean)}`;
  return t.verdict[v.verdict];
}

/** How the quote compares with the suggested rate, in words. */
function gapText(rate: number, suggested: number, t: Strings, lang: Lang): string {
  const ratio = rate / suggested;
  if (ratio >= 2)
    return t.gapTimes(ratio.toLocaleString(lang === "id" ? "id-ID" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const pct = Math.round(Math.abs(ratio - 1) * 100);
  if (pct === 0) return t.gapSame;
  return ratio > 1 ? t.gapAbove(pct) : t.gapBelow(pct);
}

function Meter({ level }: { level: keyof typeof CONFIDENCE_BARS }) {
  return (
    <span className="meter" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <i key={i} className={i <= CONFIDENCE_BARS[level] ? "on" : undefined} />
      ))}
    </span>
  );
}

function LensCard({ name, result, sub, t }: { name: string; result: VerdictResult | null; sub: string; t: Strings }) {
  const verdict = result?.verdict ?? "unrated";
  return (
    <div className={`lens v-${verdict}`}>
      <div className="name">{name}</div>
      <div className="verdict">
        <span className="dot" />
        {result && verdict !== "unrated" ? t.verdict[verdict] : t.notRated}
      </div>
      <div className="sub">{result?.verdict === "borderline" && result.lean ? t.leans(result.lean) : sub}</div>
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
  const { t, lang: ui } = usePrefs();
  // The message language follows the interface until the user picks one for the message.
  const [msgLang, setMsgLang] = useState<Lang | null>(null);
  const lang = msgLang ?? ui;
  const setLang = (l: Lang) => setMsgLang(l);
  const [copied, setCopied] = useState(false);
  const { reach, prices } = result;

  const rated = [result.lens1, result.lens3].filter((v) => v.verdict !== "unrated");
  const agreement =
    rated.length === 0
      ? t.agreeNone
      : rated.length === 1
        ? t.agreeOne(verdictText(rated[0], t))
        : rated[0].verdict === rated[1].verdict
          ? t.agreeBoth(verdictText(rated[0], t))
          : t.disagree(verdictText(result.lens1, t), verdictText(result.lens3, t));

  const bandVerdict = result.fairRate?.bandSource === "lens3" ? result.lens3.verdict : result.lens1.verdict;
  const reco = recommend(quote, reach, result.fairRate, bandVerdict, lang, creatorName);
  const lead = result.lens1.verdict !== "unrated" ? result.lens1 : result.lens3.verdict !== "unrated" ? result.lens3 : result.lens1;
  const leadSource = lead === result.lens1 ? (target ? t.againstTarget : t.noTarget) : t.againstMarket;
  const fair = result.fairRate;
  const headline =
    lead.verdict === "unrated"
      ? t.notRatedYet
      : lead.verdict === "borderline" && lead.lean
        ? `${t.verdict.borderline} · ${t.leans(lead.lean)}`
        : t.verdict[lead.verdict];
  const subline =
    lead.verdict === "unrated"
      ? target
        ? t.unratedBecause(lead.reason ? messageText(lead.reason, ui) : t.notEnoughData)
        : t.setTargetFirst
      : fair
        ? `${gapText(quote.rateIdr, fair.suggested, t, ui)}${prices.cpm.p50 !== null ? t.typicalCost(formatCpm(prices.cpm.p50, ui)) : ""}`
        : "";
  const byId = new Map(posts.map((p, i) => [p.postId ?? `row-${i + 1}`, p]));
  const excludedRows = [
    ...reach.excluded.map((e) => ({ ...e, kept: false })),
    ...reach.keptOutlierIds.map((id) => ({
      id,
      reason: "outlier" as const,
      kept: true,
    })),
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
    <div className="bento">
      <section className="card hero span-6" aria-labelledby="verdict-h">
        <div className={`hero-band v-${lead.verdict}`}>
          <div className="hero-kicker">
            <span>{leadSource}</span>
            <span className="conf" title={t.confidenceNote[reach.confidence]}>
              <Meter level={reach.confidence} />
              {t.confidenceLevel[reach.confidence]}
            </span>
          </div>
          {/* Only the headline is announced on change, not the whole panel after every keystroke. */}
          <div aria-live="polite" aria-atomic="true">
            <h2 id="verdict-h" className="hero-verdict">
              <span className="dot" />
              {headline}
            </h2>
            {subline && <p className="hero-line">{subline}</p>}
          </div>
        </div>
      </section>

      <div className="card stat span-2 tint-yellow">
        <div className="k">{t.quoted}</div>
        <div className="v">{formatIdr(quote.rateIdr, ui)}</div>
        <div className="s">
          {deliverableLabel(quote.deliverable, ui)} · {PLATFORM_SHORT[quote.platform]}
        </div>
      </div>
      <div className="card stat span-2 tint-blue">
        <div className="k">{t.suggestedRate}</div>
        <div className="v">{fair ? formatIdr(fair.suggested, ui) : "—"}</div>
        <div className="s">{fair ? t.rangeOf(`Rp\u00a0${formatCount(fair.low)}`, formatCount(fair.high)) : t.needsBand}</div>
      </div>
      <div className="card stat span-2 tint-pink">
        <div className="k">{t.expectedViews}</div>
        <div className="v">{reach.views ? formatCount(reach.views.p50) : "—"}</div>
        <div className="s">{reach.views ? t.likelyRange(formatCount(reach.views.p25), formatCount(reach.views.p75)) : t.noUsablePosts}</div>
      </div>

      <section className="card span-6" aria-labelledby="lenses-h">
        <h2 id="lenses-h" className="section-title">
          {t.threeLenses}
        </h2>
        <div className="lenses">
          <LensCard t={t} name={t.lens1} result={result.lens1} sub={target ? t.confidenceShort[reach.confidence] : t.setTargetCpm} />
          <LensCard t={t} name={t.lens2} result={null} sub={t.comingSoon} />
          <LensCard t={t} name={t.lens3} result={result.lens3} sub={market ? t.confidenceShort[reach.confidence] : t.noRangeSet} />
        </div>
        <p className="agreement">
          <span className={`dot ${rated.length > 1 && rated[0].verdict !== rated[1].verdict ? "warn-dot" : ""}`} />
          {agreement}
        </p>
      </section>

      <section className="card span-4" aria-label={t.chartTitle}>
        <CpmStrip cpm={prices.cpm} target={target} market={market} t={t} lang={ui} />
      </section>

      <section className="card span-2 glance" aria-labelledby="glance-h">
        <h2 id="glance-h" className="section-title">
          {t.glance}
        </h2>
        <dl>
          <div>
            <dt>{t.tier}</dt>
            <dd>{t.tiers[result.tier]}</dd>
          </div>
          <div>
            <dt>{t.dataQuality}</dt>
            <dd className="row" style={{ gap: 8 }}>
              <Meter level={reach.confidence} />
              {t.levels[reach.confidence]}
            </dd>
          </div>
          <div>
            <dt>{t.glancePosts}</dt>
            <dd>
              {reach.mode === "quick" ? (
                t.modeQuick
              ) : (
                <>
                  {reach.usedIds.length}
                  <small>{t.glancePostsOf(reach.usedIds.length + reach.excluded.length)}</small>
                </>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {reco && (
        <section className="card span-6" aria-labelledby="reco-h">
          <div className="reco-head">
            <h2 id="reco-h" className="section-title">
              {reco.kind === "accept" ? t.recommendation : t.counteroffer}
            </h2>
            <div className="seg-labelled">
            <span className="seg-label" aria-hidden="true">{t.messageLang}</span>
            <div className="seg" role="group" aria-label={t.messageLang}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
                EN
              </button>
              <button type="button" aria-pressed={lang === "id"} onClick={() => setLang("id")}>
                ID
              </button>
            </div>
            </div>
          </div>
          <div className={`reco ${reco.kind}`}>
            {reco.kind === "accept" && <CheckIcon size={18} />}
            <p>{reco.text}</p>
            {reco.kind === "counter" && (
              <button type="button" className={`btn ${copied ? "done" : "primary"}`} onClick={copy}>
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? t.copied : t.copy}
              </button>
            )}
          </div>
        </section>
      )}

      <section className="card span-6" aria-labelledby="numbers-h">
        <h2 id="numbers-h" className="section-title">
          {t.numbers}
        </h2>
        <dl className="kv">
          {fair?.bandSource === "lens3" && (
            <>
              <dt>{t.fairRate}</dt>
              <dd>{t.fromMarket}</dd>
            </>
          )}
          <dt>{t.confidence}</dt>
          <dd>{t.confidenceNote[reach.confidence]}</dd>
        </dl>

        <div className="table-wrap" tabIndex={0} role="region" aria-label={t.impliedPrices}>
          <table>
            <caption className="sr-only">{t.impliedPrices}</caption>
            <thead>
              <tr>
                <th scope="col">{t.price}</th>
                <th scope="col">{t.bestCase}</th>
                <th scope="col">{t.legendTypical}</th>
                <th scope="col">{t.worstCase}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{t.perCpm}</th>
                <td>{orDash(prices.cpm.best, (v) => formatCpm(v, ui))}</td>
                <td className="hl">{orDash(prices.cpm.p50, (v) => formatCpm(v, ui))}</td>
                <td>{orDash(prices.cpm.worst, (v) => formatCpm(v, ui))}</td>
              </tr>
              <tr>
                <th scope="row">{t.perCpv}</th>
                <td>{orDash(prices.cpv.best, (v) => formatSmallIdr(v, ui))}</td>
                <td className="hl">{orDash(prices.cpv.p50, (v) => formatSmallIdr(v, ui))}</td>
                <td>{orDash(prices.cpv.worst, (v) => formatSmallIdr(v, ui))}</td>
              </tr>
              <tr>
                <th scope="row">{t.perCpe}</th>
                <td>{orDash(prices.cpe.best, (v) => formatSmallIdr(v, ui))}</td>
                <td className="hl">{orDash(prices.cpe.p50, (v) => formatSmallIdr(v, ui))}</td>
                <td>{orDash(prices.cpe.worst, (v) => formatSmallIdr(v, ui))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="note">{t.casesNote}</p>
        {reach.factor !== 1 && (
          <p className="note">
            {t.factorNote(reach.factor)}
            <span className="assume">{t.assumption}</span>
          </p>
        )}
        {reach.pool === "sponsored" && <p className="note">{t.sponsoredPool}</p>}
        {reach.sponsoredRatioHint !== null && <p className="note">{t.sponsoredHint(reach.sponsoredRatioHint.toFixed(2))}</p>}
      </section>

      {reach.mode === "full" && (
        <section className="card span-6" aria-labelledby="posts-h">
          <h2 id="posts-h" className="section-title">
            {t.postsUsed(reach.usedIds.length, reach.excluded.length)}
          </h2>
          {excludedRows.length > 0 && (
            <p className="note" style={{ margin: "-6px 0 10px" }}>
              {t.postsNote}
            </p>
          )}
          {excludedRows.length === 0 ? (
            <p className="empty">{t.allUsed}</p>
          ) : (
            <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="posts-h">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t.post}</th>
                    <th scope="col">{t.date}</th>
                    <th scope="col">{t.views}</th>
                    <th scope="col">{t.reason}</th>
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
                            <label className="check">
                              <input type="checkbox" checked={e.kept} onChange={() => onToggleOutlier(e.id)} />
                              {t.useAnyway}
                            </label>
                          ) : (
                            <span className={`pill${e.reason === "too_recent" || e.reason === "pinned" ? "" : " warn"}`}>
                              {t.reasons[e.reason]}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
