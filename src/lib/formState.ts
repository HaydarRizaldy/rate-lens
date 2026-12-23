// Everything typed into the single-check form, as one object with one reducer. Keeping it in one
// place is what makes the saved draft and the shareable link cheap: both are just this object.
import { DEFAULT_KEYWORDS, DEFAULT_LENS2, DEFAULT_SETTINGS, PLATFORMS, type Platform, type Settings } from "../engine/index.ts";
import { DEMO_CREATORS, DEMO_TARGET_CPM, demoDealsCsv, demoPostsCsv } from "./demo.ts";
import { choiceAfterPlatformChange, DELIVERABLES, OTHER, toChoice } from "./deliverables.ts";

export type FormState = {
  creatorName: string;
  platform: Platform;
  followers: string;
  deliverableChoice: string;
  deliverableCustom: string;
  rate: string;
  mode: "full" | "quick";
  postsText: string;
  quickMedian: string;
  quickLow: string;
  quickHigh: string;
  quickEngagements: string;
  targetMode: "single" | "range";
  targetSingle: string;
  tolerance: string;
  targetLow: string;
  targetHigh: string;
  marketLow: string;
  marketHigh: string;
  maturityDays: string;
  factor: string;
  priceOn: Settings["priceOn"];
  asOfOverride: string;
  includeOutlierIds: string[];
  dealsText: string;
  /** Which creator in the deals file this quote is from ("" = none; every creator is then a peer). */
  dealCreatorId: string;
  ownTolerance: string;
  keywords: string;
  includeDealIds: string[];
  demoId: string;
};

export const DEFAULT_FORM: FormState = {
  creatorName: "",
  platform: "tiktok",
  followers: "",
  deliverableChoice: DELIVERABLES.tiktok[0],
  deliverableCustom: "",
  rate: "",
  mode: "full",
  postsText: "",
  quickMedian: "",
  quickLow: "",
  quickHigh: "",
  quickEngagements: "",
  targetMode: "single",
  targetSingle: "",
  tolerance: "15",
  targetLow: "",
  targetHigh: "",
  marketLow: "",
  marketHigh: "",
  maturityDays: String(DEFAULT_SETTINGS.maturityDays),
  factor: String(DEFAULT_SETTINGS.brandedFactor),
  priceOn: DEFAULT_SETTINGS.priceOn,
  asOfOverride: "",
  includeOutlierIds: [],
  dealsText: "",
  dealCreatorId: "",
  ownTolerance: String(DEFAULT_LENS2.tolerance * 100),
  keywords: DEFAULT_KEYWORDS.join(", "),
  includeDealIds: [],
  demoId: "",
};

export type FormAction =
  | { type: "set"; patch: Partial<FormState> }
  | { type: "platform"; platform: Platform }
  | { type: "demo"; id: string; today: string }
  | { type: "toggleOutlier"; id: string }
  | { type: "toggleDeal"; id: string }
  | { type: "replace"; state: FormState }
  | { type: "clear" };

export function formReducer(s: FormState, a: FormAction): FormState {
  switch (a.type) {
    case "set":
      return { ...s, ...a.patch };
    case "platform":
      return { ...s, platform: a.platform, deliverableChoice: choiceAfterPlatformChange(a.platform, s.deliverableChoice) };
    case "demo": {
      const c = DEMO_CREATORS.find((d) => d.id === a.id);
      if (!c) return { ...s, demoId: a.id };
      const d = toChoice(c.platform, c.deliverable);
      return {
        ...s,
        demoId: c.id,
        creatorName: "",
        platform: c.platform,
        followers: String(c.followers),
        deliverableChoice: d.choice,
        deliverableCustom: d.custom,
        rate: String(c.rateIdr),
        mode: "full",
        postsText: demoPostsCsv(c.id, a.today),
        targetMode: "single",
        targetSingle: String(DEMO_TARGET_CPM),
        tolerance: "15",
        includeOutlierIds: [],
        dealsText: demoDealsCsv(c.id),
        dealCreatorId: c.id,
        includeDealIds: [],
      };
    }
    case "toggleOutlier":
      return {
        ...s,
        includeOutlierIds: s.includeOutlierIds.includes(a.id)
          ? s.includeOutlierIds.filter((x) => x !== a.id)
          : [...s.includeOutlierIds, a.id],
      };
    case "toggleDeal":
      return {
        ...s,
        includeDealIds: s.includeDealIds.includes(a.id) ? s.includeDealIds.filter((x) => x !== a.id) : [...s.includeDealIds, a.id],
      };
    case "replace":
      return a.state;
    case "clear":
      return DEFAULT_FORM;
  }
}

const MAX_TEXT = 500_000;
const MAX_IDS = 500;

/**
 * Rebuilds a FormState from untrusted data (a saved draft or a shared link): unknown keys are
 * dropped, wrong types fall back to the default, and enums are checked against their allowed values.
 */
export function sanitizeForm(raw: unknown): FormState {
  const out: FormState = { ...DEFAULT_FORM, includeOutlierIds: [], includeDealIds: [] };
  if (typeof raw !== "object" || raw === null) return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_FORM) as (keyof FormState)[]) {
    const v = r[key];
    if (key === "includeOutlierIds" || key === "includeDealIds") {
      if (Array.isArray(v)) out[key] = v.filter((x): x is string => typeof x === "string" && x.length < 200).slice(0, MAX_IDS);
    } else if (typeof v === "string" && v.length <= MAX_TEXT) {
      (out as Record<string, unknown>)[key] = v;
    }
  }
  if (!PLATFORMS.includes(out.platform)) out.platform = DEFAULT_FORM.platform;
  if (out.mode !== "full" && out.mode !== "quick") out.mode = DEFAULT_FORM.mode;
  if (out.targetMode !== "single" && out.targetMode !== "range") out.targetMode = DEFAULT_FORM.targetMode;
  if (out.priceOn !== "typical" && out.priceOn !== "weak") out.priceOn = DEFAULT_FORM.priceOn;
  if (out.deliverableChoice !== OTHER && !DELIVERABLES[out.platform].includes(out.deliverableChoice)) {
    const d = toChoice(out.platform, out.deliverableChoice);
    out.deliverableChoice = d.choice;
    out.deliverableCustom = d.custom || out.deliverableCustom;
  }
  return out;
}

// Shareable link: the form goes after "#" (browsers never send that part to a server), as
// deflate-compressed JSON in base64url. Version 1 so the format can change later.
const SHARE_PREFIX = "c1.";
/** Longer links break in chat apps and some browsers; above this we tell the user instead. */
export const MAX_SHARE_HASH = 60_000;

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export async function encodeShare(state: FormState): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(state));
  return SHARE_PREFIX + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Null when the hash isn't a RateLens link or can't be read. */
export async function decodeShare(hash: string): Promise<FormState | null> {
  const h = hash.replace(/^#/, "");
  if (!h.startsWith(SHARE_PREFIX) || h.length > MAX_SHARE_HASH + SHARE_PREFIX.length) return null;
  try {
    const bytes = await pipe(fromBase64Url(h.slice(SHARE_PREFIX.length)), new DecompressionStream("deflate-raw"));
    return sanitizeForm(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

/** The saved draft lives in this browser only (localStorage); reads and writes never throw. */
export const DRAFT_KEY = "rl-draft-v1";

export function readDraft(): FormState | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? sanitizeForm(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeDraft(state: FormState | null): void {
  try {
    if (state === null) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked or full: the form still works, it just won't survive a reload.
  }
}
