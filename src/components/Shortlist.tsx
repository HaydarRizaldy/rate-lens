"use client";

import { useMemo, useSyncExternalStore, type ChangeEvent } from "react";
import { bandFromTarget, message, runBatch, usesNormalPosts, type BatchRow, type Calibration, type ValidationError, type VerdictResult } from "@/engine";
import { demoShortlist, DEMO_TARGET_CPM } from "@/lib/demo";
import { shortlistCsv } from "@/lib/exportCsv";
import { formatCount, formatCpm, formatIdr, orDash, type Lang } from "@/lib/format";
import { fieldLabel, messageText, PLATFORM_LABEL, type Strings } from "@/lib/i18n";
import { parseDealsCsv, parseNumber, parsePostsCsv, parseQuotesCsv } from "@/lib/parse";
import { AlertIcon, DownloadIcon, LensMark, UploadIcon } from "./icons";
import { usePrefs } from "./prefs";

function useToday(): string | null {
  return useSyncExternalStore(
    () => () => {},
    () => new Date().toLocaleDateString("en-CA"),
    () => null,
  );
}

/** Kept by the parent, so switching to the single check and back keeps what was typed. */
/** `demo` is true while the files are the untouched demo, so calibration can say it proves nothing about real accuracy. */
export type ShortlistState = { quotes: string; posts: string; deals: string; target: string; tolerance: string; demo: boolean };
export const EMPTY_SHORTLIST: ShortlistState = { quotes: "", posts: "", deals: "", target: "", tolerance: "15", demo: false };

function CsvField({
  label,
  value,
  onChange,
  template,
  placeholder,
  hint,
  t,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  template: string;
  placeholder: string;
  hint: string;
  t: Strings;
}) {
  function onFile(e: ChangeEvent<HTMLInputElement>) {
    e.target.files?.[0]?.text().then(onChange);
    e.target.value = "";
  }
  return (
    <>
      <label>
        {label}
        <textarea value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} placeholder={placeholder} />
      </label>
      <div className="row" style={{ marginTop: 8 }}>
        <label className="btn">
          <UploadIcon />
          {t.uploadCsv}
          <input type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" />
        </label>
        <a className="link-sm row" style={{ gap: 5 }} href={template} download>
          <DownloadIcon />
          {t.downloadTemplate}
        </a>
      </div>
      <p className="hint">{hint}</p>
    </>
  );
}

function VerdictPill({ v, t }: { v: VerdictResult; t: Strings }) {
  return (
    <span className={`pill v-${v.verdict}`}>
      {t.verdict[v.verdict]}
      {v.verdict === "borderline" && v.lean ? ` · ${t.leans(v.lean)}` : ""}
    </span>
  );
}

const fmtScore = (v: number | null, lang: Lang) =>
  orDash(v, (x) => x.toLocaleString(lang === "id" ? "id-ID" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export function Shortlist({ state, onChange }: { state: ShortlistState; onChange: (s: ShortlistState) => void }) {
  const today = useToday();
  const { t, lang } = usePrefs();
  const files = state;
  const { target, tolerance } = state;
  const set = (patch: Partial<ShortlistState>) => onChange({ ...state, ...patch });
  const setTarget = (target: string) => set({ target });
  const setTolerance = (tolerance: string) => set({ tolerance });

  function loadDemo() {
    if (!today) return;
    const d = demoShortlist(today);
    onChange({ quotes: d.quotesCsv, posts: d.postsCsv, deals: d.dealsCsv, target: String(DEMO_TARGET_CPM), tolerance: "15", demo: true });
  }

  const computed = useMemo(() => {
    if (!today || !files.quotes.trim() || !files.posts.trim()) return { state: "empty" as const };
    const errors: ValidationError[] = [];
    const prefix = (file: string) => (e: ValidationError) => ({ ...e, field: `${file} ${e.field}` });
    const quotes = parseQuotesCsv(files.quotes);
    const posts = parsePostsCsv(files.posts);
    const deals = files.deals.trim() ? parseDealsCsv(files.deals) : null;
    errors.push(...quotes.errors.map(prefix("quotes")), ...posts.errors.map(prefix("posts")), ...(deals?.errors ?? []).map(prefix("deals")));

    let band = null;
    if (target.trim()) {
      const cpm = parseNumber(target);
      const tol = parseNumber(tolerance) / 100;
      if (!(cpm > 0) || !(tol >= 0 && tol < 1)) errors.push({ field: "target", row: null, ...message("target_invalid") });
      else band = bandFromTarget(cpm, tol);
    }
    if (errors.length > 0) return { state: "errors" as const, errors };

    const r = runBatch({ quotes: quotes.quotes, posts: posts.posts, deals: deals?.deals ?? [], targetBand: band, asOf: today });
    if (!r.ok) return { state: "errors" as const, errors: r.errors };
    return { state: "ok" as const, rows: r.rows, calibration: r.calibration, warnings: [...posts.warnings, ...r.warnings] };
  }, [files, target, tolerance, today]);

  const normalPosts = computed.state === "ok" ? computed.rows.filter((r) => usesNormalPosts(r.check.reach)).length : 0;

  function exportCsv(rows: BatchRow[]) {
    const url = URL.createObjectURL(new Blob([shortlistCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `ratelens-shortlist-${today}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="shortlist">
      <p className="col-label">{t.inputs}</p>
      <div className="bento">
        <div className="card demo span-6">
          <div className="demo-foot">
            <p className="hint" style={{ margin: 0 }}>
              {t.shortlistIntro}
            </p>
            <button type="button" className="btn primary sm" onClick={loadDemo} disabled={!today}>
              {t.loadDemoShortlist}
            </button>
          </div>
        </div>
        <fieldset className="card span-3">
          <legend>
            <span className="step">1</span>
            {t.quotesStep}
          </legend>
          <CsvField
            t={t}
            label={t.pasteCsv}
            value={files.quotes}
            onChange={(quotes) => set({ quotes, demo: false })}
            template="/templates/quotes.csv"
            placeholder={"creator_id,platform,followers,deliverable,rate_idr\ncreator_a,tiktok,250000,video,9000000"}
            hint={t.quotesHint}
          />
        </fieldset>
        <fieldset className="card span-3">
          <legend>
            <span className="step">2</span>
            {t.postsStep}
          </legend>
          <CsvField
            t={t}
            label={t.pasteCsv}
            value={files.posts}
            onChange={(posts) => set({ posts, demo: false })}
            template="/templates/posts.csv"
            placeholder={"creator_id,post_date,views,likes,comments,shares,is_pinned,is_sponsored\ncreator_a,2026-11-02,120000,5400,210,90,false,false"}
            hint={t.shortlistPostsHint}
          />
        </fieldset>
        <fieldset className="card span-3">
          <legend>
            <span className="step">3</span>
            {t.stepBudget}
          </legend>
          <div className="grid2">
            <label>
              {t.targetCpm}
              <span className="affix has-pre">
                <span className="pre" aria-hidden="true">
                  Rp
                </span>
                <input inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="20000" />
              </span>
            </label>
            <label>
              {t.tolerance}
              <span className="assume">{t.assumption}</span>
              <span className="affix has-suf">
                <input inputMode="numeric" value={tolerance} onChange={(e) => setTolerance(e.target.value)} />
                <span className="suf" aria-hidden="true">
                  %
                </span>
              </span>
            </label>
          </div>
          <p className="hint">{t.shortlistTargetHint}</p>
        </fieldset>
        <fieldset className="card span-3">
          <legend>
            <span className="step">4</span>
            {t.pastDeals}
            <span className="sum-note" style={{ marginLeft: 8 }}>
              {t.pastDealsNote}
            </span>
          </legend>
          <CsvField
            t={t}
            label={t.pasteDeals}
            value={files.deals}
            onChange={(deals) => set({ deals, demo: false })}
            template="/templates/past-deals.csv"
            placeholder={"creator_id,platform,deliverable,rate_idr,period,brand,notes,followers"}
            hint={t.dealsHint}
          />
        </fieldset>
      </div>

      <p className="col-label" style={{ marginTop: 24 }}>
        {t.result}
      </p>
      {computed.state === "empty" && (
        <div className="card empty-state">
          <div className="icon">
            <LensMark size={26} />
          </div>
          <h2>{t.shortlistEmptyTitle}</h2>
          <p>{t.shortlistEmptyBody}</p>
        </div>
      )}
      {computed.state === "errors" && (
        <div className="errors" role="alert">
          <AlertIcon />
          <div>
            <strong>{t.fixThese}</strong>
            <ul>
              {computed.errors.slice(0, 12).map((e, i) => (
                <li key={i}>
                  {e.row !== null ? t.row(e.row) : ""}
                  {fieldLabel(e.field, lang)}: {messageText(e, lang)}
                </li>
              ))}
              {computed.errors.length > 12 && <li>{t.andMore(computed.errors.length - 12)}</li>}
            </ul>
          </div>
        </div>
      )}
      {computed.state === "ok" && (
        <>
          {computed.warnings.length > 0 && (
            <div className="warnings" role="status">
              <AlertIcon />
              <ul>
                {computed.warnings.map((w) => (
                  <li key={w.code}>{messageText(w, lang)}</li>
                ))}
              </ul>
            </div>
          )}
          <section className="card" aria-labelledby="shortlist-h">
            <div className="reco-head">
              <h2 id="shortlist-h" className="section-title">
                {t.shortlistTitle(computed.rows.length)}
              </h2>
              <button type="button" className="btn sm" onClick={() => exportCsv(computed.rows)}>
                <DownloadIcon />
                {t.exportCsv}
              </button>
            </div>
            <p className="note" style={{ margin: "-6px 0 12px" }}>
              {t.shortlistNote}
            </p>
            {normalPosts > 0 && <p className="notice">{t.shortlistNormalPosts(normalPosts, computed.rows.length)}</p>}
            <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="shortlist-h">
              <table className="shortlist-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{t.creator}</th>
                    <th scope="col">{t.quoted}</th>
                    <th scope="col">{t.lens1Short}</th>
                    <th scope="col">{t.lens2Short}</th>
                    <th scope="col">{t.dataQuality}</th>
                    <th scope="col">{t.expectedViews}</th>
                    <th scope="col">CPM</th>
                    <th scope="col">{t.suggestedRate}</th>
                    <th scope="col">{t.valueScore}</th>
                  </tr>
                </thead>
                <tbody>
                  {computed.rows.map((r) => (
                    <tr key={r.creatorId}>
                      <td>{r.rank}</td>
                      <th scope="row">
                        {r.creatorId}
                        <small>{t.tiers[r.check.tier]}</small>
                      </th>
                      <td>{formatIdr(r.quote.rateIdr, lang)}</td>
                      <td>
                        <VerdictPill v={r.check.lens1} t={t} />
                      </td>
                      <td>
                        <VerdictPill v={r.lens2.verdict} t={t} />
                        {r.lens2.ownHistory && <small>{t.ownFlag[r.lens2.ownHistory.flag]}</small>}
                      </td>
                      <td>{t.levels[r.check.reach.confidence]}</td>
                      <td>{orDash(r.check.reach.views?.p50, formatCount)}</td>
                      <td>{orDash(r.check.prices.cpm.p50, (v) => formatCpm(v, lang))}</td>
                      <td>{orDash(r.check.fairRate?.suggested, (v) => formatIdr(v, lang))}</td>
                      <td className="hl">{fmtScore(r.check.valueScore, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <CalibrationPanel c={computed.calibration} demo={state.demo} />
        </>
      )}
    </div>
  );
}

const pct = (x: number, lang: Lang) => `${Math.round(x * 100).toLocaleString(lang === "id" ? "id-ID" : "en-US")}%`;
const signedPct = (x: number | null, lang: Lang) =>
  x === null ? "—" : `${x > 0 ? "+" : x < 0 ? "−" : "±"}${Math.abs(Math.round(x * 100)).toLocaleString(lang === "id" ? "id-ID" : "en-US")}%`;

/** PRD §7.7: does the predicted P25–P75 catch each creator's newest post? */
function CalibrationPanel({ c, demo }: { c: Calibration; demo: boolean }) {
  const { t, lang } = usePrefs();
  const groups = c.overall ? [...c.groups, c.overall] : [];
  return (
    <section className="card" aria-labelledby="calib-h" style={{ marginTop: 16 }}>
      <h2 id="calib-h" className="section-title">
        {t.calibTitle}
      </h2>
      <p className="note" style={{ margin: "-6px 0 12px" }}>
        {t.calibIntro}
      </p>
      {demo && <p className="notice">{t.calibDemo}</p>}
      {!c.overall ? (
        <p className="empty">{t.calibNone}</p>
      ) : (
        <>
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="calib-h">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.platform}</th>
                  <th scope="col">{t.calibCreators}</th>
                  <th scope="col">{t.calibCoverage}</th>
                  <th scope="col">{t.calibMedianError}</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.platform} className={g.platform === "all" ? "total" : undefined}>
                    <th scope="row">{g.platform === "all" ? t.calibAll : PLATFORM_LABEL[lang][g.platform]}</th>
                    <td>{g.n}</td>
                    <td className="hl">
                      {pct(g.coverage, lang)}
                      {g.n < 5 && <small>{t.calibTooFew}</small>}
                    </td>
                    <td>{signedPct(g.medianError, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">{t.calibRead}</p>
          <details className="calib-rows">
            <summary>{t.calibPerCreator(c.rows.length)}</summary>
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t.calibPerCreator(c.rows.length)}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t.creator}</th>
                    <th scope="col">{t.calibHidden}</th>
                    <th scope="col">{t.views}</th>
                    <th scope="col">{t.calibPredicted}</th>
                    <th scope="col">{t.calibInside}</th>
                    <th scope="col">{t.calibError}</th>
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((r) => (
                    <tr key={r.creatorId}>
                      <th scope="row">{r.creatorId}</th>
                      <td>{r.hiddenId}</td>
                      <td>{formatCount(r.actual)}</td>
                      <td>
                        {formatCount(r.p25)} – {formatCount(r.p75)}
                      </td>
                      <td>{r.inside ? t.calibYes : t.calibNo}</td>
                      <td>{signedPct(r.error, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
