import { describe, expect, it } from "vitest";
import { runCheck, validateQuote } from "@/engine";
import { DEMO_CREATORS } from "@/lib/demo";
import { DELIVERABLES } from "@/lib/deliverables";
import { DEMO_ID, deliverableLabel, fieldLabel, STRINGS, translateMessage } from "@/lib/i18n";
import { parsePostsCsv } from "@/lib/parse";

/** Calls every string or string function, so a missing or empty translation shows up. */
function render(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (typeof v === "function") return [String(v(...Array(v.length).fill(2)))];
  if (v && typeof v === "object") return Object.values(v).flatMap(render);
  return [];
}

describe("interface strings", () => {
  it("both languages have the same keys and no empty text", () => {
    expect(Object.keys(STRINGS.id).sort()).toEqual(Object.keys(STRINGS.en).sort());
    for (const lang of ["en", "id"] as const) {
      for (const text of render(STRINGS[lang])) expect(text.trim()).not.toBe("");
    }
  });

  it("borderline lean wording differs by language", () => {
    expect(STRINGS.en.leans("over")).toBe("leans over");
    expect(STRINGS.en.leans("under")).toBe("leans under");
    expect(STRINGS.id.leans("over")).toBe("cenderung mahal");
    expect(STRINGS.id.leans("under")).toBe("cenderung murah");
  });

  it("every demo creator has an Indonesian name", () => {
    for (const c of DEMO_CREATORS) expect(DEMO_ID[c.id]?.label).toBeTruthy();
  });

  it("every deliverable option has an Indonesian label; free text is shown as typed", () => {
    for (const d of Object.values(DELIVERABLES).flat()) expect(deliverableLabel(d, "id")).toBeTruthy();
    expect(deliverableLabel("photo carousel", "id")).toBe("Carousel foto");
    expect(deliverableLabel("live session", "id")).toBe("live session");
    expect(deliverableLabel("reel", "en")).toBe("Reel");
  });

  it("field labels", () => {
    expect(fieldLabel("market range", "id")).toBe("rentang pasar");
    expect(fieldLabel("is_pinned", "id")).toBe("is pinned");
    expect(fieldLabel("market range", "en")).toBe("market range");
  });
});

describe("translateMessage", () => {
  it("leaves English as it is", () => {
    expect(translateMessage("deliverable is required", "en")).toBe("deliverable is required");
  });

  it("translates exact and patterned engine and parser messages", () => {
    expect(translateMessage("deliverable is required", "id")).toBe("jenis konten wajib diisi");
    expect(translateMessage("likes must be a number of 0 or more", "id")).toBe("likes harus berupa angka 0 atau lebih");
    expect(translateMessage('missing column "views"', "id")).toBe('kolom "views" tidak ada');
    expect(translateMessage("platform must be one of tiktok, youtube", "id")).toBe("platform harus salah satu dari tiktok, youtube");
    expect(translateMessage("target band needs low > 0 and high ≥ low", "id")).toBe(
      "target band perlu nilai terendah > 0 dan tertinggi ≥ terendah",
    );
    expect(translateMessage("found 2 creators (a, b…); a single check takes one creator at a time", "id")).toBe(
      "ada 2 kreator (a, b…); satu pengecekan hanya untuk satu kreator",
    );
  });

  it("falls back to English for a message it does not know", () => {
    expect(translateMessage("something new", "id")).toBe("something new");
  });

  it("covers the messages the parser and engine actually produce", () => {
    const parsed = parsePostsCsv("post_date,views\nyesterday,-5");
    const warnings = parsed.warnings.map((w) => translateMessage(w, "id"));
    expect(warnings.every((w) => w.startsWith("Tidak ada kolom"))).toBe(true);
    for (const e of parsed.errors) expect(translateMessage(e.message, "id")).not.toBe(e.message);

    const quoteErrors = validateQuote({ platform: "tiktok", followers: 0, deliverable: " ", rateIdr: -1 });
    for (const e of quoteErrors) expect(translateMessage(e.message, "id")).not.toBe(e.message);

    const noBand = runCheck({
      quote: { platform: "tiktok", followers: 1000, deliverable: "video", rateIdr: 1_000_000 },
      quick: { medianViews: 10_000 },
      targetBand: null,
      marketBand: null,
      asOf: "2026-12-01",
    });
    if (!noBand.ok) throw new Error("expected ok");
    expect(translateMessage(noBand.lens1.reason ?? "", "id")).toBe("belum ada rentang");
  });
});
