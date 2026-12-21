import { describe, expect, it } from "vitest";
import { PLATFORMS } from "@/engine";
import { DEMO_CREATORS } from "@/lib/demo";
import { choiceAfterPlatformChange, DELIVERABLES, OTHER, toChoice } from "@/lib/deliverables";

describe("deliverable choices", () => {
  it("every platform has at least one option", () => {
    for (const p of PLATFORMS) expect(DELIVERABLES[p].length).toBeGreaterThan(0);
  });

  it("every demo creator's deliverable is in its platform's list", () => {
    for (const c of DEMO_CREATORS) expect(toChoice(c.platform, c.deliverable).choice).toBe(c.deliverable);
  });

  it("matches a listed name regardless of case and spaces", () => {
    expect(toChoice("instagram_reels", "  Reel ")).toEqual({ choice: "reel", custom: "" });
  });

  it("puts an unlisted name under Other, keeping the text", () => {
    expect(toChoice("tiktok", " live session ")).toEqual({ choice: OTHER, custom: "live session" });
  });

  it("keeps a choice the new platform also has, or Other", () => {
    expect(choiceAfterPlatformChange("instagram_feed", "carousel")).toBe("carousel");
    expect(choiceAfterPlatformChange("youtube", OTHER)).toBe(OTHER);
  });

  it("falls back to the new platform's first option otherwise", () => {
    expect(choiceAfterPlatformChange("youtube", "reel")).toBe("integration");
  });
});
