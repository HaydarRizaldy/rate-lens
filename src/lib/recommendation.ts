import type { FairRate, Quote, Reach, VerdictResult } from "../engine/index.ts";
import { formatCount, formatIdr, type Lang } from "./format.ts";

export type Recommendation =
  | { kind: "counter"; text: string; suggested: number }
  | { kind: "accept"; text: string; suggested: number }
  | null;

/**
 * PRD §7.5: a counteroffer only when the quote is above the suggested rate and the verdict
 * (from the lens whose band set the fair rate) is Overpriced or leans over. A Fair quote above
 * the suggested rate (or, priced on the weak case, one that leans under) gets "fine to accept,
 * or try X", so the advice never contradicts the verdict.
 * At or below the suggested rate: accept (never ask a KOL for a higher price).
 * Null when there is no fair rate (no band or no usable reach).
 */
export function recommend(
  quote: Quote,
  reach: Reach,
  fair: FairRate | null,
  { verdict, lean }: Pick<VerdictResult, "verdict" | "lean">,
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

  const weak = fair.pricedOn === "weak";
  if (weak && (verdict === "fair" || lean === "under")) {
    const text =
      lang === "id"
        ? `Aman untuk diterima. Dengan views umumnya, ${formatIdr(quote.rateIdr, "id")} ${verdict === "fair" ? "masih dalam" : "di bawah"} rentang kamu. Untuk berjaga-jaga kalau postingannya sepi, kamu bisa coba ${formatIdr(suggested, "id")}.`
        : `Fine to accept. At typical views, ${formatIdr(quote.rateIdr)} is ${verdict === "fair" ? "within" : "below"} your range. To allow for a weak post, you could try ${formatIdr(suggested)}.`;
    return { kind: "accept", text, suggested };
  }
  if (verdict === "fair") {
    const text =
      lang === "id"
        ? `Wajar. ${formatIdr(quote.rateIdr, "id")} masih dalam rentang kamu, jadi aman untuk diterima. Kalau mau menawar, kamu bisa coba ${formatIdr(suggested, "id")}, titik tengah rentang kamu.`
        : `Fair. ${formatIdr(quote.rateIdr)} is within your range, so it's fine to accept. If you'd like to negotiate, you could try ${formatIdr(suggested)}, the middle of your range.`;
    return { kind: "accept", text, suggested };
  }

  const views = formatCount(weak ? reach.views.p25 : reach.views.p50);
  const deliverable = quote.deliverable.trim();
  const text =
    lang === "id"
      ? `Halo${name ? ` ${name}` : ""}, terima kasih atas penawarannya. ${weak ? "Konten terbaru kamu yang lebih sepi" : "Konten terbaru kamu biasanya"} dapat sekitar ${views} views, jadi budget kami untuk 1 ${deliverable} ada di ${formatIdr(fair.low, "id")}–${formatIdr(fair.high, "id")}. Kalau di ${formatIdr(suggested, "id")}, apakah bisa?`
      : `Hi${name ? ` ${name}` : ""}, thanks for the quote. ${weak ? "Your quieter recent posts" : "Your recent posts typically"} get around ${views} views, so our budget for one ${deliverable} is ${formatIdr(fair.low)}–${formatIdr(fair.high)}. Would ${formatIdr(suggested)} work for you?`;
  const history = !own
    ? ""
    : lang === "id"
      ? ` Sebagai referensi, kerja sama ${deliverable} terakhir kita (${own.period}) di harga ${formatIdr(own.rate, "id")}.`
      : ` For reference, our last ${deliverable} together (${own.period}) was ${formatIdr(own.rate)}.`;
  return { kind: "counter", text: text + history, suggested };
}
