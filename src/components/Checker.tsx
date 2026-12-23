"use client";

import {
  useEffect,
  useMemo,
  useReducer,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react";
import {
  bandFromTarget,
  message,
  PLATFORMS,
  runCheck,
  runLens2,
  type Band,
  type Message,
  type Platform,
  type Post,
  type QuickStats,
  type ValidationError,
} from "@/engine";
import { DEMO_CREATORS } from "@/lib/demo";
import { parseDealsCsv, parseNumber, parseOptionalNumber, parsePostsCsv } from "@/lib/parse";
import { DELIVERABLES, OTHER } from "@/lib/deliverables";
import { formatCount, formatIdr, type Lang } from "@/lib/format";
import {
  decodeShare,
  DEFAULT_FORM,
  encodeShare,
  formReducer,
  MAX_SHARE_HASH,
  readDraft,
  writeDraft,
  type FormState,
} from "@/lib/formState";
import { DEMO_ID, deliverableLabel, fieldLabel, messageText, PLATFORM_LABEL, type Strings } from "@/lib/i18n";
import { AlertIcon, DownloadIcon, LensMark, LinkIcon, UploadIcon } from "./icons";
import { usePrefs } from "./prefs";
import { Results } from "./Results";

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

function bandFromInputs(low: string, high: string, field: string, errors: ValidationError[]): Band | null {
  if (low.trim() === "" && high.trim() === "") return null;
  const band = { low: parseNumber(low), high: parseNumber(high) };
  if (!(band.low > 0) || !(band.high >= band.low)) {
    errors.push({ field, row: null, ...message("band_inputs_invalid") });
    return null;
  }
  return band;
}

/** Text input with an "Rp" prefix or "%" suffix drawn inside the box. */
function Affixed({ pre, suf, ...input }: { pre?: string; suf?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className={`affix${pre ? " has-pre" : ""}${suf ? " has-suf" : ""}`}>
      {pre && (
        <span className="pre" aria-hidden="true">
          {pre}
        </span>
      )}
      <input {...input} />
      {suf && (
        <span className="suf" aria-hidden="true">
          {suf}
        </span>
      )}
    </span>
  );
}

/** Read-back of a typed number ("45000000" → "Rp 45,000,000") so a missing zero is easy to spot. */
function Echo({ value, kind, t, lang }: { value: string; kind: "idr" | "count"; t: Strings; lang: Lang }) {
  const n = parseNumber(value);
  const text = value.trim() === "" ? "" : !(n >= 0) ? t.notANumber : kind === "idr" ? formatIdr(n, lang) : t.followersEcho(formatCount(n));
  return (
    <span className="echo" aria-hidden="true">
      {text}
    </span>
  );
}

export function Checker() {
  const today = useToday();
  const { t, lang } = usePrefs();

  const [form, dispatch] = useReducer(formReducer, DEFAULT_FORM);
  const set = (patch: Partial<FormState>) => dispatch({ type: "set", patch });
  const {
    creatorName,
    platform,
    followers,
    deliverableChoice,
    deliverableCustom,
    rate,
    mode,
    postsText,
    targetMode,
    targetSingle,
    tolerance,
    targetLow,
    targetHigh,
    marketLow,
    marketHigh,
    maturityDays,
    factor,
    priceOn,
    asOfOverride,
    includeOutlierIds,
    dealsText,
    dealCreatorId,
    ownTolerance,
    keywords,
    includeDealIds,
    demoId,
  } = form;
  const deliverable = deliverableChoice === OTHER ? deliverableCustom : deliverableChoice;
  const asOf = asOfOverride || today;

  // On first load: a shared link wins over the saved draft. Only after that does saving start,
  // so the empty initial form never overwrites a draft.
  const [ready, setReady] = useState(false);
  const [openedFromLink, setOpenedFromLink] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const shared = window.location.hash ? await decodeShare(window.location.hash) : null;
      if (cancelled) return;
      if (shared) {
        dispatch({ type: "replace", state: shared });
        setOpenedFromLink(true);
        history.replaceState(null, "", window.location.pathname + window.location.search);
      } else {
        const draft = readDraft();
        if (draft) dispatch({ type: "replace", state: draft });
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (ready) writeDraft(form === DEFAULT_FORM ? null : form);
  }, [form, ready]);

  function onFile(e: ChangeEvent<HTMLInputElement>, kind: "posts" | "deals") {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((text) =>
      set(kind === "posts" ? { postsText: text, demoId: "", includeOutlierIds: [] } : { dealsText: text, demoId: "", includeDealIds: [] }),
    );
    e.target.value = "";
  }

  // Parsed on its own so the creator picker works before the rest of the form is filled in.
  const parsedDeals = useMemo(() => (dealsText.trim() ? parseDealsCsv(dealsText) : null), [dealsText]);

  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "tooLong" | "failed">("idle");
  async function copyLink() {
    try {
      // Pin the as-of date so whoever opens the link sees the same result on a later day.
      const hash = await encodeShare({ ...form, asOfOverride: asOf ?? "" });
      if (hash.length > MAX_SHARE_HASH) return setShareStatus("tooLong");
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#${hash}`);
      setShareStatus("copied");
    } catch {
      setShareStatus("failed");
    }
    setTimeout(() => setShareStatus("idle"), 2500);
  }

  const computed = useMemo(() => {
    const inputErrors: ValidationError[] = [];
    let warnings: Message[] = [];
    let posts: Post[] = [];
    let quickStats: QuickStats | undefined;

    const filled = rate.trim() !== "" && (mode === "full" ? postsText.trim() !== "" : form.quickMedian.trim() !== "");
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
          ...message("many_creators", { count: parsed.creatorIds.length, sample: parsed.creatorIds.slice(0, 3).join(", ") }),
        });
      }
    } else {
      quickStats = {
        medianViews: parseNumber(form.quickMedian),
        lowViews: parseOptionalNumber(form.quickLow),
        highViews: parseOptionalNumber(form.quickHigh),
        medianEngagements: parseOptionalNumber(form.quickEngagements),
      };
    }

    let target: Band | null = null;
    if (targetMode === "single") {
      if (targetSingle.trim() !== "") {
        const t = parseNumber(targetSingle);
        const tol = parseNumber(tolerance) / 100;
        if (!(t > 0) || !(tol >= 0 && tol < 1)) {
          inputErrors.push({ field: "target", row: null, ...message("target_invalid") });
        } else {
          target = bandFromTarget(t, tol);
        }
      }
    } else {
      target = bandFromInputs(targetLow, targetHigh, "target range", inputErrors);
    }
    const market = bandFromInputs(marketLow, marketHigh, "market range", inputErrors);

    const tol = parseNumber(ownTolerance) / 100;
    if (parsedDeals) {
      inputErrors.push(...parsedDeals.errors.map((e) => ({ ...e, field: `deals ${e.field}` })));
      if (!(tol >= 0 && tol < 1)) inputErrors.push({ field: "deals", row: null, ...message("own_tolerance_invalid") });
    }

    if (inputErrors.length > 0) return { state: "errors" as const, errors: inputErrors, warnings };

    const quote = {
      platform,
      followers: parseNumber(followers),
      deliverable,
      rateIdr: parseNumber(rate),
    };
    const result = runCheck({
      quote,
      posts: mode === "full" ? posts : undefined,
      quick: mode === "quick" ? quickStats : undefined,
      targetBand: target,
      marketBand: market,
      asOf,
      settings: {
        maturityDays: parseNumber(maturityDays),
        brandedFactor: parseNumber(factor),
        priceOn,
        includeOutlierIds,
      },
    });
    if (!result.ok) return { state: "errors" as const, errors: result.errors, warnings };

    const deals = parsedDeals?.deals ?? [];
    let lens2 = null;
    if (parsedDeals) {
      const l2 = runLens2({
        quote,
        creatorId: dealCreatorId,
        deals,
        settings: { tolerance: tol, keywords: keywords.split(","), includeDealIds },
      });
      if (!l2.ok) return { state: "errors" as const, errors: l2.errors.map((e) => ({ ...e, field: `deals ${e.field}` })), warnings };
      lens2 = l2;
    }
    return { state: "ok" as const, result, lens2, deals, quote, target, market, posts, warnings };
  }, [
    asOf,
    rate,
    mode,
    postsText,
    form.quickMedian,
    form.quickLow,
    form.quickHigh,
    form.quickEngagements,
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
    priceOn,
    includeOutlierIds,
    parsedDeals,
    dealCreatorId,
    ownTolerance,
    keywords,
    includeDealIds,
  ]);

  const toggleOutlier = (id: string) => dispatch({ type: "toggleOutlier", id });

  return (
    <div className="layout">
      <form className="inputs" onSubmit={(e) => e.preventDefault()} aria-label={t.formLabel}>
        <p className="col-label">{t.inputs}</p>
        {openedFromLink && asOfOverride && <p className="notice">{t.openedFromLink(asOfOverride)}</p>}
        <div className="inputs-grid">
          <div className="card demo">
            <label>
              {t.demoLabel}
              <select value={demoId} onChange={(e) => today && dispatch({ type: "demo", id: e.target.value, today })} disabled={!today}>
                <option value="">{t.demoPlaceholder}</option>
                {DEMO_CREATORS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === "id" ? `${DEMO_ID[c.id].label}: ${DEMO_ID[c.id].story}` : `${c.label}: ${c.story}`}
                  </option>
                ))}
              </select>
            </label>
            <div className="demo-foot">
              <p className="hint">{t.demoHint}</p>
              <button type="button" className="link-btn" onClick={() => dispatch({ type: "clear" })} disabled={form === DEFAULT_FORM}>
                {t.clearForm}
              </button>
            </div>
          </div>

          <fieldset className="card">
            <legend>
              <span className="step">1</span>
              {t.stepQuote}
            </legend>
            <div className="grid2">
              <label>
                {t.platform}
                <select value={platform} onChange={(e) => dispatch({ type: "platform", platform: e.target.value as Platform })}>
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {PLATFORM_LABEL[lang][p]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.followers}
                <input inputMode="numeric" value={followers} onChange={(e) => set({ followers: e.target.value })} placeholder="250000" />
                <Echo value={followers} kind="count" t={t} lang={lang} />
              </label>
              <div>
                <label>
                  {t.deliverable}
                  <select value={deliverableChoice} onChange={(e) => set({ deliverableChoice: e.target.value })}>
                    {DELIVERABLES[platform].map((d) => (
                      <option key={d} value={d}>
                        {deliverableLabel(d, lang)}
                      </option>
                    ))}
                    <option value={OTHER}>{t.other}</option>
                  </select>
                </label>
                {deliverableChoice === OTHER && (
                  <label className="sr-label">
                    <span className="sr-only">{t.describeDeliverable}</span>
                    <input
                      value={deliverableCustom}
                      onChange={(e) => set({ deliverableCustom: e.target.value })}
                      placeholder={t.deliverablePlaceholder}
                      autoFocus
                    />
                  </label>
                )}
              </div>
              <label>
                {t.quotedRate}
                <Affixed pre="Rp" inputMode="numeric" value={rate} onChange={(e) => set({ rate: e.target.value })} placeholder="9000000" />
                <Echo value={rate} kind="idr" t={t} lang={lang} />
              </label>
            </div>
            <label style={{ marginTop: 4 }}>
              {t.creatorName}
              <input value={creatorName} onChange={(e) => set({ creatorName: e.target.value })} />
            </label>
          </fieldset>

          <fieldset className="card">
            <legend>
              <span className="step">2</span>
              {t.stepPosts}
            </legend>
            <div className="seg" role="group" aria-label={t.inputMode}>
              <button type="button" aria-pressed={mode === "full"} onClick={() => set({ mode: "full" })}>
                {t.modeCsv}
              </button>
              <button type="button" aria-pressed={mode === "quick"} onClick={() => set({ mode: "quick" })}>
                {t.modeQuick}
              </button>
            </div>
            {mode === "full" ? (
              <>
                <label>
                  {t.pasteCsv}
                  <textarea
                    value={postsText}
                    onChange={(e) => set({ postsText: e.target.value, demoId: "" })}
                    spellCheck={false}
                    placeholder={"post_date,views,likes,comments,shares,is_pinned,is_sponsored\n2026-11-02,120000,5400,210,90,false,false"}
                  />
                </label>
                <div className="row" style={{ marginTop: 8 }}>
                  <label className="btn">
                    <UploadIcon />
                    {t.uploadCsv}
                    <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e, "posts")} className="sr-only" />
                  </label>
                  <a className="link-sm row" style={{ gap: 5 }} href="/templates/posts.csv" download>
                    <DownloadIcon />
                    {t.downloadTemplate}
                  </a>
                </div>
                <p className="hint">{t.csvHint}</p>
              </>
            ) : (
              <>
                <div className="grid2">
                  <label>
                    {t.medianViews}
                    <input inputMode="numeric" value={form.quickMedian} onChange={(e) => set({ quickMedian: e.target.value })} />
                  </label>
                  <label>
                    {t.medianEngagements}
                    <input
                      inputMode="numeric"
                      value={form.quickEngagements}
                      onChange={(e) => set({ quickEngagements: e.target.value })}
                    />
                  </label>
                  <label>
                    {t.lowViews}
                    <input inputMode="numeric" value={form.quickLow} onChange={(e) => set({ quickLow: e.target.value })} />
                  </label>
                  <label>
                    {t.highViews}
                    <input inputMode="numeric" value={form.quickHigh} onChange={(e) => set({ quickHigh: e.target.value })} />
                  </label>
                </div>
                <p className="hint">{t.quickHint}</p>
              </>
            )}
          </fieldset>

          <fieldset className="card">
            <legend>
              <span className="step">3</span>
              {t.stepBudget}
            </legend>
            <div className="seg" role="group" aria-label={t.targetType}>
              <button type="button" aria-pressed={targetMode === "single"} onClick={() => set({ targetMode: "single" })}>
                {t.oneTarget}
              </button>
              <button type="button" aria-pressed={targetMode === "range"} onClick={() => set({ targetMode: "range" })}>
                {t.range}
              </button>
            </div>
            {targetMode === "single" ? (
              <div className="grid2">
                <label>
                  {t.targetCpm}
                  <Affixed
                    pre="Rp"
                    inputMode="numeric"
                    value={targetSingle}
                    onChange={(e) => set({ targetSingle: e.target.value })}
                    placeholder="20000"
                  />
                </label>
                <label>
                  {t.tolerance}
                  <span className="assume">{t.assumption}</span>
                  <Affixed suf="%" inputMode="numeric" value={tolerance} onChange={(e) => set({ tolerance: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="grid2">
                <label>
                  {t.lowestCpm}
                  <Affixed pre="Rp" inputMode="numeric" value={targetLow} onChange={(e) => set({ targetLow: e.target.value })} />
                </label>
                <label>
                  {t.highestCpm}
                  <Affixed pre="Rp" inputMode="numeric" value={targetHigh} onChange={(e) => set({ targetHigh: e.target.value })} />
                </label>
              </div>
            )}
            <p className="hint">{t.cpmHint}</p>
          </fieldset>

          <details className="card">
            <summary>
              {t.pastDeals}{" "}
              <span className="sum-note">
                {t.pastDealsNote}
                {parsedDeals && parsedDeals.deals.length > 0 ? ` · ${t.dealsCount(parsedDeals.deals.length)}` : ""}
              </span>
            </summary>
            <div className="body">
              <label>
                {t.pasteDeals}
                <textarea
                  value={dealsText}
                  onChange={(e) => set({ dealsText: e.target.value, demoId: "" })}
                  spellCheck={false}
                  placeholder={"creator_id,platform,deliverable,rate_idr,period,brand,notes,followers\ncreator_a,tiktok,video,6500000,2026-06,Brand A,,240000"}
                />
              </label>
              <div className="row" style={{ marginTop: 8 }}>
                <label className="btn">
                  <UploadIcon />
                  {t.uploadCsv}
                  <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e, "deals")} className="sr-only" />
                </label>
                <a className="link-sm row" style={{ gap: 5 }} href="/templates/past-deals.csv" download>
                  <DownloadIcon />
                  {t.downloadTemplate}
                </a>
              </div>
              <p className="hint">{t.dealsHint}</p>
              <div className="grid2" style={{ marginTop: 12 }}>
                <label>
                  {t.dealCreator}
                  <select value={dealCreatorId} onChange={(e) => set({ dealCreatorId: e.target.value })}>
                    <option value="">{t.dealCreatorNone}</option>
                    {(parsedDeals?.creatorIds ?? []).map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                    {dealCreatorId && !parsedDeals?.creatorIds.includes(dealCreatorId) && <option value={dealCreatorId}>{dealCreatorId}</option>}
                  </select>
                </label>
                <label>
                  {t.ownTolerance}
                  <span className="assume">{t.assumption}</span>
                  <Affixed suf="%" inputMode="numeric" value={ownTolerance} onChange={(e) => set({ ownTolerance: e.target.value })} />
                </label>
              </div>
              <label>
                {t.keywordsLabel}
                <span className="assume">{t.assumption}</span>
                <input value={keywords} onChange={(e) => set({ keywords: e.target.value })} spellCheck={false} />
              </label>
              <p className="hint">{t.keywordsHint}</p>
            </div>
          </details>

          <details className="card half">
            <summary>
              {t.marketRange} <span className="sum-note">{t.marketNote}</span>
            </summary>
            <div className="body">
              <div className="grid2">
                <label>
                  {t.lowestCpm}
                  <Affixed pre="Rp" inputMode="numeric" value={marketLow} onChange={(e) => set({ marketLow: e.target.value })} />
                </label>
                <label>
                  {t.highestCpm}
                  <Affixed pre="Rp" inputMode="numeric" value={marketHigh} onChange={(e) => set({ marketHigh: e.target.value })} />
                </label>
              </div>
              <p className="hint">{t.marketHint}</p>
            </div>
          </details>

          <details className="card half">
            <summary>
              {t.settings} <span className="sum-note">{t.settingsNote}</span>
            </summary>
            <div className="body">
              <div className="grid2">
                <label>
                  {t.maturity}
                  <span className="assume">{t.assumption}</span>
                  <input inputMode="numeric" value={maturityDays} onChange={(e) => set({ maturityDays: e.target.value })} />
                </label>
                <label>
                  {t.brandedFactor}
                  <span className="assume">{t.assumption}</span>
                  <input inputMode="decimal" value={factor} onChange={(e) => set({ factor: e.target.value })} />
                </label>
                <label>
                  {t.asOf}
                  <input type="date" value={asOfOverride || today || ""} onChange={(e) => set({ asOfOverride: e.target.value })} />
                </label>
                <label>
                  {t.priceOn}
                  <span className="assume">{t.assumption}</span>
                  <select value={priceOn} onChange={(e) => set({ priceOn: e.target.value as FormState["priceOn"] })}>
                    <option value="typical">{t.priceTypical}</option>
                    <option value="weak">{t.priceWeak}</option>
                  </select>
                </label>
              </div>
              <p className="hint">{t.settingsHint}</p>
              <p className="hint">{t.priceOnHint}</p>
            </div>
          </details>
        </div>
      </form>

      <div className="results">
        <div className="results-head">
          <p className="col-label">{t.result}</p>
          {computed.state === "ok" && (
            <button type="button" className="btn sm" onClick={copyLink} title={t.shareHint}>
              <LinkIcon />
              {shareStatus === "copied" ? t.linkCopied : t.copyLink}
            </button>
          )}
        </div>
        <p className="sr-only" role="status">
          {shareStatus === "copied" ? t.linkCopied : ""}
        </p>
        {shareStatus === "tooLong" && <p className="notice">{t.linkTooLong}</p>}
        {shareStatus === "failed" && <p className="notice">{t.linkFailed}</p>}
        {computed.state === "empty" && (
          <div className="card empty-state">
            <div className="icon">
              <LensMark size={26} />
            </div>
            <h2>{t.emptyTitle}</h2>
            <p>{t.emptyBody}</p>
            <ol className="empty-steps">
              <li>
                <span className="step">1</span>
                {t.emptyStep1}
              </li>
              <li>
                <span className="step">2</span>
                {t.emptyStep2}
              </li>
              <li>
                <span className="step">3</span>
                {t.emptyStep3}
              </li>
            </ol>
            <p className="hint">{t.emptyHint}</p>
          </div>
        )}
        {computed.state !== "empty" && computed.warnings.length > 0 && (
          <div className="warnings" role="status">
            <AlertIcon />
            <ul>
              {computed.warnings.map((w) => (
                <li key={w.code}>{messageText(w, lang)}</li>
              ))}
            </ul>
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
          <Results
            quote={computed.quote}
            result={computed.result}
            lens2={computed.lens2}
            deals={computed.deals}
            dealCreatorId={dealCreatorId}
            onToggleDeal={(id) => dispatch({ type: "toggleDeal", id })}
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
