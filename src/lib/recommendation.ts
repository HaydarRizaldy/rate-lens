import type { FairRate, Quote, Reach, Verdict } from "../engine/index.ts";
import { formatCount, formatIdr, type Lang } from "./format.ts";

export type Recommendation =
  | { kind: "counter"; text: string; suggested: number }
  | { kind: "accept"; text: string; suggested: number }
  | null;

/**
 * PRD §7.5: a counteroffer only when the quote is above the suggested rate and the verdict
 * (from the lens whose band set the fair rate) isn't Fair. A Fair quote above the suggested
 * rate gets "fine to accept, or try X", so the advice never contradicts the verdict.
 * At or below the suggested rate: accept (never ask a KOL for a higher price).
 * Null when there is no fair rate (no band or no usable reach).
 */
export function recommend(
  quote: Quote,
  reach: Reach,
  fair: FairRate | null,
  verdict: Verdict,
  lang: Lang,
  creatorName = "",
  /** The creator's latest clean rate from Lens 2, cited in a counteroffer (PRD §7.5). */
  own: { rate: number; period: string } | null = null,
): Recommendation {
  if (fair === null || reach.views === null) return null;
  const suggested = Math.round(fair.suggested / 1000) * 1000;
  const name = creatorName.trim();

  if (quote.rateIdr <= suggested) {
    const text =
      lang === "id"
        ? `Terima. ${formatIdr(quote.rateIdr, "id")} sudah di bawah atau sama dengan harga yang disarankan (${formatIdr(suggested, "id")}).`
        : `Accept. ${formatIdr(quote.rateIdr)} is at or below the suggested rate (${formatIdr(suggested)}).`;
    return { kind: "accept", text, suggested };
  }

  if (verdict === "fair") {
    const text =
      lang === "id"
        ? `Wajar. ${formatIdr(quote.rateIdr, "id")} masih dalam rentang kamu, jadi aman untuk diterima. Kalau mau menawar, kamu bisa coba ${formatIdr(suggested, "id")}, titik tengah rentang kamu.`
        : `Fair. ${formatIdr(quote.rateIdr)} is within your range, so it's fine to accept. If you'd like to negotiate, you could try ${formatIdr(suggested)}, the middle of your range.`;
    return { kind: "accept", text, suggested };
  }

  const views = formatCount(reach.views.p50);
  const deliverable = quote.deliverable.trim();
  const text =
    lang === "id"
      ? `Halo${name ? ` ${name}` : ""}, terima kasih atas penawarannya. Konten terbaru kamu biasanya dapat sekitar ${views} views, jadi budget kami untuk 1 ${deliverable} ada di ${formatIdr(fair.low, "id")}–${formatIdr(fair.high, "id")}. Kalau di ${formatIdr(suggested, "id")}, apakah bisa?`
      : `Hi${name ? ` ${name}` : ""}, thanks for the quote. Your recent posts typically get around ${views} views, so our budget for one ${deliverable} is ${formatIdr(fair.low)}–${formatIdr(fair.high)}. Would ${formatIdr(suggested)} work for you?`;
  const history = !own
    ? ""
    : lang === "id"
      ? ` Sebagai referensi, kerja sama ${deliverable} terakhir kita (${own.period}) di harga ${formatIdr(own.rate, "id")}.`
      : ` For reference, our last ${deliverable} together (${own.period}) was ${formatIdr(own.rate)}.`;
  return { kind: "counter", text: text + history, suggested };
}
