import { describe, expect, it } from "vitest";
import { DEMO_CREATORS } from "@/lib/demo";
import { OTHER } from "@/lib/deliverables";
import { decodeShare, DEFAULT_FORM, encodeShare, formReducer, sanitizeForm, type FormState } from "@/lib/formState";

describe("formReducer", () => {
  it("keeps a deliverable the new platform also has, otherwise picks its first option", () => {
    const reels = formReducer(DEFAULT_FORM, { type: "platform", platform: "instagram_reels" });
    expect(reels.deliverableChoice).toBe("reel");
    const other = formReducer({ ...DEFAULT_FORM, deliverableChoice: OTHER }, { type: "platform", platform: "youtube" });
    expect(other.deliverableChoice).toBe(OTHER);
  });

  it("loads a demo and resets outlier choices", () => {
    const c = DEMO_CREATORS[1];
    const s = formReducer({ ...DEFAULT_FORM, includeOutlierIds: ["row-3"], creatorName: "Sam" }, { type: "demo", id: c.id, today: "2026-12-20" });
    expect(s).toMatchObject({ demoId: c.id, platform: c.platform, rate: String(c.rateIdr), creatorName: "", includeOutlierIds: [] });
    expect(s.postsText.split("\n").length).toBeGreaterThan(5);
  });

  it("toggles an outlier in and out, and clears back to the default", () => {
    const on = formReducer(DEFAULT_FORM, { type: "toggleOutlier", id: "row-2" });
    expect(on.includeOutlierIds).toEqual(["row-2"]);
    expect(formReducer(on, { type: "toggleOutlier", id: "row-2" }).includeOutlierIds).toEqual([]);
    expect(formReducer(on, { type: "clear" })).toBe(DEFAULT_FORM);
  });
});

describe("sanitizeForm", () => {
  it("keeps weak-case pricing, and older drafts without it get the default", () => {
    expect(sanitizeForm({ priceOn: "weak" }).priceOn).toBe("weak");
    expect(sanitizeForm({ priceOn: "free" }).priceOn).toBe("typical");
    expect(sanitizeForm({}).priceOn).toBe("typical");
  });

  it("drops unknown keys, wrong types and values outside the allowed set", () => {
    const s = sanitizeForm({
      rate: "9000000",
      followers: 250000,
      platform: "myspace",
      mode: "batch",
      includeOutlierIds: ["row-1", 7],
      evil: "<script>",
    });
    expect(s.rate).toBe("9000000");
    expect(s.followers).toBe("");
    expect(s.platform).toBe("tiktok");
    expect(s.mode).toBe("full");
    expect(s.includeOutlierIds).toEqual(["row-1"]);
    expect("evil" in s).toBe(false);
  });

  it("turns an unknown deliverable into Other with its text", () => {
    const s = sanitizeForm({ platform: "tiktok", deliverableChoice: "live session" });
    expect(s).toMatchObject({ deliverableChoice: OTHER, deliverableCustom: "live session" });
  });

  it("returns the default for anything that isn't an object", () => {
    expect(sanitizeForm(null)).toEqual(DEFAULT_FORM);
    expect(sanitizeForm("x")).toEqual(DEFAULT_FORM);
  });
});

describe("share link", () => {
  it("round-trips the whole form", async () => {
    const state: FormState = { ...DEFAULT_FORM, rate: "45000000", postsText: "post_date,views\n2026-11-01,1000\n".repeat(50), includeOutlierIds: ["row-4"] };
    const hash = await encodeShare(state);
    expect(hash).toMatch(/^c1\.[A-Za-z0-9_-]+$/);
    expect(hash.length).toBeLessThan(JSON.stringify(state).length / 3); // repetitive CSV compresses well
    expect(await decodeShare(`#${hash}`)).toEqual(state);
  });

  it("ignores hashes that aren't RateLens links or are corrupted", async () => {
    expect(await decodeShare("#section-2")).toBeNull();
    expect(await decodeShare("#c1.not-really-deflate")).toBeNull();
  });
});
