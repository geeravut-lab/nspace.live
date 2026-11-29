import { describe, expect, it } from "vitest";
import { pickText } from "@/lib/listings/text";

describe("pickText", () => {
  const v = { th: "ไทย", en: "English", zh: "中文" };
  it("prefers the UI language", () => {
    expect(pickText(v, "th")).toBe("ไทย");
    expect(pickText(v, "en")).toBe("English");
    expect(pickText(v, "zh")).toBe("中文");
  });
  it("falls back: zh → en → th, en → th, th → en", () => {
    expect(pickText({ th: "ไทย", en: "English", zh: null }, "zh")).toBe("English");
    expect(pickText({ th: "ไทย", en: "", zh: "  " }, "zh")).toBe("ไทย");
    expect(pickText({ th: "ไทย", en: null }, "en")).toBe("ไทย");
    expect(pickText({ th: null, en: "English" }, "th")).toBe("English");
  });
  it("never returns undefined/null", () => {
    expect(pickText({}, "zh")).toBe("");
    expect(pickText({ th: null, en: null, zh: null }, "en")).toBe("");
  });
});
