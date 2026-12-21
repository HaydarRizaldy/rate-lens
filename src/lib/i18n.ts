// Interface text in English and Bahasa Indonesia. The engine and parser keep English messages
// (they are tested and cross-checked as they are); translateMessage() maps them for display.
import type { ExclusionReason, Platform, Tier, Verdict } from "../engine/index.ts";
import { DELIVERABLES } from "./deliverables.ts";
import type { Lang } from "./format.ts";

const en = {
  tagline: "Is this KOL's quote fair for the views they're likely to get?",
  privacy: "Runs in your browser · nothing is uploaded",
  footer:
    "These are estimates from the creator's recent posts and your own target, not guarantees. Defaults marked “assumption” are not from a cited source. All demo data is synthetic.",
  langGroup: "Interface language",
  themeGroup: "Theme",
  themeLight: "Light theme",
  themeDark: "Dark theme",
  themeSystem: "Match system theme",

  inputs: "Inputs",
  result: "Result",
  formLabel: "Quote details",
  demoLabel: "Try an example (synthetic data)",
  demoPlaceholder: "Choose a demo creator…",
  demoHint: "Each demo fills the form below. Edit any field and the result updates live.",

  stepQuote: "The quote",
  platform: "Platform",
  followers: "Followers",
  followersEcho: (n: string) => `${n} followers`,
  notANumber: "Not a number yet",
  deliverable: "Deliverable",
  other: "Other…",
  describeDeliverable: "Describe the deliverable",
  deliverablePlaceholder: "e.g. live session",
  quotedRate: "Quoted rate (IDR)",
  creatorName: "Creator name (optional, used in the message)",

  stepPosts: "Their recent posts",
  inputMode: "Input mode",
  modeCsv: "Post list (CSV)",
  modeQuick: "Quick numbers",
  pasteCsv: "Paste CSV rows",
  uploadCsv: "Upload CSV",
  downloadTemplate: "Download the template",
  csvHint: "Needs post_date and views. Likes, comments, shares, is_pinned and is_sponsored are optional.",
  medianViews: "Median views",
  medianEngagements: "Median engagements (optional)",
  lowViews: "Low views (optional)",
  highViews: "High views (optional)",
  quickHint: "Quick mode always counts as low data quality. Adding their lowest and highest views makes the range more realistic.",

  stepBudget: "Your budget (Lens 1)",
  targetType: "Target type",
  oneTarget: "One target",
  range: "Range",
  targetCpm: "Target cost per 1,000 views (IDR)",
  tolerance: "Tolerance ± %",
  assumption: "assumption",
  lowestCpm: "Lowest CPM (IDR)",
  highestCpm: "Highest CPM (IDR)",
  cpmHint: "CPM is what you pay for every 1,000 views. Use your own number here, not a market rate.",

  marketRange: "Market range",
  marketNote: "Lens 3 · optional",
  marketHint: "Use a range from a source you trust and note where it came from.",
  settings: "Settings",
  settingsNote: "post age, branded factor",
  maturity: "Ignore posts younger than (days)",
  brandedFactor: "Branded factor (1 = off)",
  asOf: "Measure post age as of",
  settingsHint:
    "The branded factor scales reach for normal posts when the creator has fewer than 3 sponsored posts. Sponsored posts often get fewer views; set it only if you have a reason.",

  emptyTitle: "Your verdict will appear here",
  emptyBody: "Fill in three things and RateLens works out what the quote costs per view, and whether that fits your budget.",
  emptyStep1: "The quoted rate and follower count",
  emptyStep2: "Their recent posts, or a few quick numbers",
  emptyStep3: "Your target cost per 1,000 views",
  emptyHint: "Not sure where to start? Pick a demo creator at the top.",
  fixThese: "Fix these to see the verdict:",
  row: (n: number) => `Row ${n}, `,
  andMore: (n: number) => `…and ${n} more`,

  verdict: {
    fair: "Fair",
    overpriced: "Overpriced",
    underpriced: "Underpriced",
    borderline: "Borderline",
    unrated: "Unrated",
  } satisfies Record<Verdict, string>,
  leans: (lean: "over" | "under"): string => (lean === "over" ? "leans over" : "leans under"),
  notRated: "Not rated",
  notRatedYet: "Not rated yet",
  againstTarget: "Against your target",
  noTarget: "No target set",
  againstMarket: "Against the market range",
  confidenceLevel: { low: "low data quality", medium: "medium data quality", high: "high data quality" },
  confidenceShort: { low: "data quality: low", medium: "data quality: medium", high: "data quality: high" },
  confidenceNote: {
    low: "Low: quick mode, fewer than 6 usable posts, or views vary more than 3× between weak and strong posts.",
    medium: "Medium: 6–9 usable posts with a normal spread.",
    high: "High: 10 or more usable posts with a normal spread.",
  },
  gapTimes: (x: string) => `The quote is ${x}× the suggested rate.`,
  gapSame: "The quote matches the suggested rate.",
  gapAbove: (pct: number) => `The quote is ${pct}% above the suggested rate.`,
  gapBelow: (pct: number) => `The quote is ${pct}% below the suggested rate.`,
  typicalCost: (cpm: string) => ` Typical cost is ${cpm} per 1,000 views.`,
  unratedBecause: (reason: string) => `Unrated because ${reason}.`,
  setTargetFirst: "Set your target cost per 1,000 views (step 3) to get a verdict.",
  notEnoughData: "there is not enough data",

  quoted: "Quoted",
  suggestedRate: "Suggested rate",
  rangeOf: (low: string, high: string) => `range ${low} – ${high}`,
  needsBand: "needs a target or market range",
  expectedViews: "Expected views",
  likelyRange: (low: string, high: string) => `${low} – ${high} likely range`,
  noUsablePosts: "no usable posts",

  threeLenses: "Three lenses",
  lens1: "Lens 1 · your target",
  lens2: "Lens 2 · past deals",
  lens3: "Lens 3 · market",
  setTargetCpm: "set a target CPM",
  comingSoon: "coming soon",
  noRangeSet: "no range set",
  agreeNone: "No lens is rated yet: set your target CPM range.",
  agreeOne: (v: string) => `1 lens rated: ${v}.`,
  agreeBoth: (v: string) => `Both rated lenses agree: ${v}.`,
  disagree: (a: string, b: string) => `The lenses disagree: your target says ${a}, the market says ${b}.`,

  chartTitle: "Cost per 1,000 views",
  best: "best",
  typical: "typical",
  worst: "worst",
  legendRange: "Best to worst case",
  legendTypical: "Typical",
  legendTarget: "Your range",
  legendMarket: "Market range",
  chartLabel: (best: string, typ: string, worst: string) => `Cost per 1,000 views: best ${best}, typical ${typ}, worst ${worst}`,
  chartTarget: (low: string, high: string) => `; your range ${low} to ${high}`,
  chartMarket: (low: string, high: string) => `; market range ${low} to ${high}`,

  recommendation: "Recommendation",
  counteroffer: "Counteroffer",
  messageLang: "Message in",
  copy: "Copy message",
  copied: "Copied",

  numbers: "The numbers",
  fairRate: "Fair rate",
  fromMarket: "From the market range (no target set)",
  valueScore: "Value score",
  valueBetter: "better than the middle of your range",
  valueWorse: "worse than the middle of your range",
  glance: "At a glance",
  dataQuality: "Data quality",
  levels: { low: "Low", medium: "Medium", high: "High" },
  tier: "Tier",
  tiers: { nano: "Nano", micro: "Micro", mid: "Mid-tier", macro: "Macro", mega: "Mega" } satisfies Record<Tier, string>,
  confidence: "Data quality",
  impliedPrices: "Implied prices",
  price: "Price",
  bestCase: "Best case",
  worstCase: "Worst case",
  perCpm: "Per 1,000 views (CPM)",
  perCpv: "Per view (CPV)",
  perCpe: "Per engagement (CPE)",
  casesNote: "Best case uses the higher view estimate (P75), worst case the lower one (P25). Money is rounded for display.",
  factorNote: (f: number) => `Reach is multiplied by your branded factor ×${f}`,
  sponsoredPool: "Using the creator's own sponsored posts (3 or more), so no branded factor is applied.",
  sponsoredHint: (x: string) => `This creator's sponsored posts get about ${x}× the views of their normal posts.`,

  postsUsed: (used: number, aside: number) => `Posts used: ${used} · set aside: ${aside}`,
  postsNote: "Posts left out of the estimate, and why.",
  allUsed: "Every post was used.",
  post: "Post",
  date: "Date",
  views: "Views",
  reason: "Reason",
  useAnyway: "Outlier: use anyway",
  reasons: {
    pinned: "Pinned",
    too_recent: "Too recent, still growing",
    duplicate: "Duplicate row",
    sponsored_too_few: "Sponsored, but fewer than 3",
    not_sponsored: "Normal post (sponsored posts used)",
    older_than_newest_n: "Older than the newest 12",
    outlier: "Outlier",
  } satisfies Record<ExclusionReason, string>,
};

export type Strings = typeof en;

const id: Strings = {
  tagline: "Apakah harga KOL ini wajar untuk views yang kemungkinan didapat?",
  privacy: "Berjalan di browser kamu · tidak ada yang diunggah",
  footer:
    "Ini perkiraan dari postingan terbaru kreator dan target kamu sendiri, bukan jaminan. Nilai bawaan bertanda “asumsi” tidak berasal dari sumber yang dikutip. Semua data demo adalah data sintetis.",
  langGroup: "Bahasa tampilan",
  themeGroup: "Tema",
  themeLight: "Tema terang",
  themeDark: "Tema gelap",
  themeSystem: "Ikuti tema sistem",

  inputs: "Masukan",
  result: "Hasil",
  formLabel: "Detail penawaran",
  demoLabel: "Coba contoh (data sintetis)",
  demoPlaceholder: "Pilih kreator demo…",
  demoHint: "Setiap demo mengisi formulir di bawah. Ubah isian apa pun, hasilnya langsung ikut berubah.",

  stepQuote: "Penawaran",
  platform: "Platform",
  followers: "Pengikut",
  followersEcho: (n) => `${n} pengikut`,
  notANumber: "Belum berupa angka",
  deliverable: "Jenis konten",
  other: "Lainnya…",
  describeDeliverable: "Jelaskan jenis kontennya",
  deliverablePlaceholder: "mis. sesi live",
  quotedRate: "Harga penawaran (IDR)",
  creatorName: "Nama kreator (opsional, dipakai di pesan)",

  stepPosts: "Postingan terbaru",
  inputMode: "Cara input",
  modeCsv: "Daftar postingan (CSV)",
  modeQuick: "Angka cepat",
  pasteCsv: "Tempel baris CSV",
  uploadCsv: "Unggah CSV",
  downloadTemplate: "Unduh template",
  csvHint: "Wajib ada post_date dan views. Likes, comments, shares, is_pinned dan is_sponsored opsional.",
  medianViews: "Median views",
  medianEngagements: "Median engagement (opsional)",
  lowViews: "Views terendah (opsional)",
  highViews: "Views tertinggi (opsional)",
  quickHint: "Mode cepat selalu dihitung sebagai kualitas data rendah. Isi views terendah dan tertinggi supaya rentangnya lebih realistis.",

  stepBudget: "Budget kamu (Lensa 1)",
  targetType: "Jenis target",
  oneTarget: "Satu target",
  range: "Rentang",
  targetCpm: "Target biaya per 1.000 views (IDR)",
  tolerance: "Toleransi ± %",
  assumption: "asumsi",
  lowestCpm: "CPM terendah (IDR)",
  highestCpm: "CPM tertinggi (IDR)",
  cpmHint: "CPM adalah biaya yang kamu bayar untuk setiap 1.000 views. Pakai angka kamu sendiri di sini, bukan harga pasar.",

  marketRange: "Rentang pasar",
  marketNote: "Lensa 3 · opsional",
  marketHint: "Pakai rentang dari sumber yang kamu percaya, lalu catat sumbernya.",
  settings: "Pengaturan",
  settingsNote: "umur postingan, faktor branded",
  maturity: "Abaikan postingan lebih muda dari (hari)",
  brandedFactor: "Faktor branded (1 = nonaktif)",
  asOf: "Hitung umur postingan per tanggal",
  settingsHint:
    "Faktor branded mengalikan jangkauan postingan biasa jika kreator punya kurang dari 3 postingan bersponsor. Postingan bersponsor sering dapat views lebih sedikit; ubah hanya kalau kamu punya alasan.",

  emptyTitle: "Hasil penilaian akan muncul di sini",
  emptyBody: "Isi tiga hal ini, lalu RateLens menghitung biaya penawaran per view dan apakah masih masuk budget kamu.",
  emptyStep1: "Harga penawaran dan jumlah pengikut",
  emptyStep2: "Postingan terbaru, atau beberapa angka cepat",
  emptyStep3: "Target biaya per 1.000 views",
  emptyHint: "Bingung mulai dari mana? Pilih kreator demo di bagian atas.",
  fixThese: "Perbaiki ini untuk melihat hasilnya:",
  row: (n) => `Baris ${n}, `,
  andMore: (n) => `…dan ${n} lainnya`,

  verdict: { fair: "Wajar", overpriced: "Kemahalan", underpriced: "Murah", borderline: "Di batas", unrated: "Belum dinilai" },
  leans: (lean) => (lean === "over" ? "cenderung mahal" : "cenderung murah"),
  notRated: "Belum dinilai",
  notRatedYet: "Belum dinilai",
  againstTarget: "Dibanding target kamu",
  noTarget: "Belum ada target",
  againstMarket: "Dibanding rentang pasar",
  confidenceLevel: { low: "kualitas data rendah", medium: "kualitas data sedang", high: "kualitas data tinggi" },
  confidenceShort: { low: "kualitas data: rendah", medium: "kualitas data: sedang", high: "kualitas data: tinggi" },
  confidenceNote: {
    low: "Rendah: mode cepat, kurang dari 6 postingan yang bisa dipakai, atau views berbeda lebih dari 3× antara postingan lemah dan kuat.",
    medium: "Sedang: 6–9 postingan yang bisa dipakai dengan sebaran normal.",
    high: "Tinggi: 10 postingan atau lebih yang bisa dipakai dengan sebaran normal.",
  },
  gapTimes: (x) => `Penawaran ini ${x}× harga yang disarankan.`,
  gapSame: "Penawaran ini sama dengan harga yang disarankan.",
  gapAbove: (pct) => `Penawaran ini ${pct}% di atas harga yang disarankan.`,
  gapBelow: (pct) => `Penawaran ini ${pct}% di bawah harga yang disarankan.`,
  typicalCost: (cpm) => ` Biaya umumnya ${cpm} per 1.000 views.`,
  unratedBecause: (reason) => `Belum dinilai karena ${reason}.`,
  setTargetFirst: "Isi target biaya per 1.000 views (langkah 3) untuk mendapat penilaian.",
  notEnoughData: "datanya belum cukup",

  quoted: "Penawaran",
  suggestedRate: "Harga disarankan",
  rangeOf: (low, high) => `rentang ${low} – ${high}`,
  needsBand: "perlu target atau rentang pasar",
  expectedViews: "Perkiraan views",
  likelyRange: (low, high) => `rentang wajar ${low} – ${high}`,
  noUsablePosts: "tidak ada postingan yang bisa dipakai",

  threeLenses: "Tiga lensa",
  lens1: "Lensa 1 · target kamu",
  lens2: "Lensa 2 · deal sebelumnya",
  lens3: "Lensa 3 · pasar",
  setTargetCpm: "isi target CPM",
  comingSoon: "segera hadir",
  noRangeSet: "belum ada rentang",
  agreeNone: "Belum ada lensa yang dinilai: isi rentang target CPM kamu.",
  agreeOne: (v) => `1 lensa dinilai: ${v}.`,
  agreeBoth: (v) => `Kedua lensa sepakat: ${v}.`,
  disagree: (a, b) => `Lensa tidak sepakat: target kamu menyebut ${a}, pasar menyebut ${b}.`,

  chartTitle: "Biaya per 1.000 views",
  best: "terbaik",
  typical: "umumnya",
  worst: "terburuk",
  legendRange: "Kasus terbaik sampai terburuk",
  legendTypical: "Umumnya",
  legendTarget: "Rentang kamu",
  legendMarket: "Rentang pasar",
  chartLabel: (best, typ, worst) => `Biaya per 1.000 views: terbaik ${best}, umumnya ${typ}, terburuk ${worst}`,
  chartTarget: (low, high) => `; rentang kamu ${low} sampai ${high}`,
  chartMarket: (low, high) => `; rentang pasar ${low} sampai ${high}`,

  recommendation: "Rekomendasi",
  counteroffer: "Tawaran balik",
  messageLang: "Pesan dalam",
  copy: "Salin pesan",
  copied: "Sudah disalin",

  numbers: "Angka-angkanya",
  fairRate: "Harga wajar",
  fromMarket: "Dari rentang pasar (belum ada target)",
  valueScore: "Skor nilai",
  valueBetter: "lebih baik dari titik tengah rentang kamu",
  valueWorse: "lebih buruk dari titik tengah rentang kamu",
  glance: "Sekilas",
  dataQuality: "Kualitas data",
  levels: { low: "Rendah", medium: "Sedang", high: "Tinggi" },
  tier: "Tier",
  tiers: { nano: "Nano", micro: "Mikro", mid: "Menengah", macro: "Makro", mega: "Mega" },
  confidence: "Kualitas data",
  impliedPrices: "Harga tersirat",
  price: "Harga",
  bestCase: "Terbaik",
  worstCase: "Terburuk",
  perCpm: "Per 1.000 views (CPM)",
  perCpv: "Per view (CPV)",
  perCpe: "Per engagement (CPE)",
  casesNote:
    "Kasus terbaik memakai perkiraan views yang lebih tinggi (P75), kasus terburuk yang lebih rendah (P25). Nominal uang dibulatkan untuk tampilan.",
  factorNote: (f) => `Jangkauan dikalikan faktor branded kamu ×${f}`,
  sponsoredPool: "Memakai postingan bersponsor milik kreator sendiri (3 atau lebih), jadi faktor branded tidak dipakai.",
  sponsoredHint: (x) => `Postingan bersponsor kreator ini dapat sekitar ${x}× views postingan biasanya.`,

  postsUsed: (used, aside) => `Postingan dipakai: ${used} · disisihkan: ${aside}`,
  postsNote: "Postingan yang tidak dihitung, dan alasannya.",
  allUsed: "Semua postingan dipakai.",
  post: "Postingan",
  date: "Tanggal",
  views: "Views",
  reason: "Alasan",
  useAnyway: "Outlier: tetap pakai",
  reasons: {
    pinned: "Disematkan",
    too_recent: "Terlalu baru, masih bertambah",
    duplicate: "Baris ganda",
    sponsored_too_few: "Bersponsor, tapi kurang dari 3",
    not_sponsored: "Postingan biasa (memakai yang bersponsor)",
    older_than_newest_n: "Lebih lama dari 12 terbaru",
    outlier: "Outlier",
  },
};

export const STRINGS: Record<Lang, Strings> = { en, id };

export const PLATFORM_LABEL: Record<Lang, Record<Platform, string>> = {
  en: { tiktok: "TikTok", instagram_reels: "Instagram Reels", instagram_feed: "Instagram feed", youtube: "YouTube" },
  id: { tiktok: "TikTok", instagram_reels: "Instagram Reels", instagram_feed: "Feed Instagram", youtube: "YouTube" },
};

/** Display names for the deliverable options; the stored value stays the English key. */
const DELIVERABLE_ID: Record<string, string> = {
  video: "Video",
  "photo carousel": "Carousel foto",
  reel: "Reel",
  "collab reel": "Reel kolaborasi",
  "feed post": "Postingan feed",
  carousel: "Carousel",
  integration: "Integrasi",
  "dedicated video": "Video khusus",
  short: "Short",
};

export function deliverableLabel(key: string, lang: Lang): string {
  if (!Object.values(DELIVERABLES).some((list) => list.includes(key))) return key; // free text from "Other": shown as typed
  if (lang === "id") return DELIVERABLE_ID[key];
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** Indonesian names for demo creators, by demo id. */
export const DEMO_ID: Record<string, { label: string; story: string }> = {
  "demo-01": { label: "Mid-tier stabil", story: "Views konsisten, harga wajar" },
  "demo-02": { label: "Makro kemahalan", story: "Pengikut banyak, views tertinggal dari harganya" },
  "demo-03": { label: "Mikro murah", story: "Akun kecil dengan performa di atas ukurannya" },
  "demo-04": { label: "Kreator naik-turun", story: "Kadang tinggi kadang rendah: kualitas data rendah" },
  "demo-05": { label: "Satu postingan viral", story: "Outlier yang disisihkan mesin" },
  "demo-06": { label: "Banyak postingan bersponsor", story: "Cukup postingan bersponsor untuk dipakai menggantikan yang biasa" },
  "demo-07": { label: "Kreator postingan feed", story: "Feed Instagram, jangkauan per postingan lebih rendah" },
  "demo-08": { label: "Integrasi YouTube", story: "Konten lebih panjang, views stabil" },
  "demo-09": { label: "Kreator nano", story: "Audiens kecil, harga menyesuaikan" },
  "demo-10": { label: "Selebriti mega", story: "Jangkauan besar, harga premium" },
};

/** Field names as shown in error messages. CSV column names stay as they are in the file. */
const FIELD_ID: Record<string, string> = {
  "target range": "rentang target",
  "market range": "rentang pasar",
  target: "target",
  input: "input",
  deliverable: "jenis konten",
  followers: "pengikut",
  platform: "platform",
};

export function fieldLabel(field: string, lang: Lang): string {
  if (lang === "id" && field in FIELD_ID) return FIELD_ID[field];
  return field.replace(/_/g, " ");
}

const EXACT_ID: Record<string, string> = {
  "give either posts (full mode) or quick stats (quick mode), not both":
    "isi postingan (mode lengkap) atau angka cepat (mode cepat), jangan keduanya",
  "followers must be a number above 0": "pengikut harus berupa angka di atas 0",
  "deliverable is required": "jenis konten wajib diisi",
  "rate_idr must be a number above 0": "harga harus berupa angka di atas 0",
  "post_date must be a real date in YYYY-MM-DD format": "post_date harus tanggal yang valid dengan format YYYY-MM-DD",
  "post_date must be YYYY-MM-DD or DD/MM/YYYY": "post_date harus berformat YYYY-MM-DD atau DD/MM/YYYY",
  "is_pinned must be true or false": "is_pinned harus true atau false",
  "is_sponsored must be true, false or empty": "is_sponsored harus true, false atau kosong",
  "median_views must be a number above 0": "median views harus berupa angka di atas 0",
  "low_views cannot be above median_views": "views terendah tidak boleh di atas median views",
  "high_views cannot be below median_views": "views tertinggi tidak boleh di bawah median views",
  "branded factor must be above 0 and at most 1": "faktor branded harus di atas 0 dan paling besar 1",
  "maturity window must be a whole number of days, 0 or more": "batas umur postingan harus bilangan bulat hari, 0 atau lebih",
  "max posts must be a whole number of 1 or more": "jumlah postingan maksimum harus bilangan bulat 1 atau lebih",
  "enter both numbers, with the low value above 0 and not above the high value":
    "isi kedua angka, dengan nilai terendah di atas 0 dan tidak melebihi nilai tertinggi",
  "target CPM must be above 0 and tolerance between 0 and 99%": "target CPM harus di atas 0 dan toleransi antara 0 dan 99%",
  "no band set": "belum ada rentang",
  "no usable reach (no posts, or P25 views = 0)": "tidak ada jangkauan yang bisa dipakai (tidak ada postingan, atau views P25 = 0)",
  "No is_pinned column: every post is treated as not pinned.": "Tidak ada kolom is_pinned: semua postingan dianggap tidak disematkan.",
};

const PATTERNS_ID: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(\w+) must be a number of 0 or more$/, (m) => `${m[1]} harus berupa angka 0 atau lebih`],
  [/^missing column "(.+)"$/, (m) => `kolom "${m[1]}" tidak ada`],
  [/^platform must be one of (.+)$/, (m) => `platform harus salah satu dari ${m[1]}`],
  [/^(.+) needs low > 0 and high ≥ low$/, (m) => `${m[1]} perlu nilai terendah > 0 dan tertinggi ≥ terendah`],
  [
    /^found (\d+) creators \((.+)\); a single check takes one creator at a time$/,
    (m) => `ada ${m[1]} kreator (${m[2]}); satu pengecekan hanya untuk satu kreator`,
  ],
  [
    /^No (.+) column: counted as 0, so engagements are undercounted and cost per engagement looks higher than it is\.$/,
    (m) =>
      `Tidak ada kolom ${m[1]}: dihitung 0, jadi engagement terhitung lebih sedikit dan biaya per engagement terlihat lebih tinggi dari sebenarnya.`,
  ],
];

/** Translates an engine or parser message for display; anything unknown is shown in English. */
export function translateMessage(message: string, lang: Lang): string {
  if (lang === "en") return message;
  if (message in EXACT_ID) return EXACT_ID[message];
  for (const [re, f] of PATTERNS_ID) {
    const m = message.match(re);
    if (m) return f(m);
  }
  return message;
}
