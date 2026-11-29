import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { adminClient, createTempUser, deleteListings, noHorizontalScroll, seedListing, signIn } from "./helpers";

test.setTimeout(240_000);
const serious = async (page: Page) => (await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
const SAID = "บ้านเดี่ยวนนทบุรี งบสี่ล้าน";

/** เบราว์เซอร์จำลอง Web Speech API: ok = ฟังแล้วได้ข้อความ, denied = ไม่อนุญาตไมค์, none = ไม่รองรับ */
async function mockSpeech(page: Page, mode: "ok" | "denied" | "none") {
  await page.addInitScript(({ mode, said }) => {
    const w = window as unknown as Record<string, unknown>;
    if (mode === "none") { delete w.SpeechRecognition; delete w.webkitSpeechRecognition; return; }
    class Fake {
      lang = ""; interimResults = false; continuous = false; maxAlternatives = 1;
      onstart: (() => void) | null = null; onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      onresult: ((e: { results: unknown }) => void) | null = null;
      start() {
        w.__lastLang = this.lang;
        setTimeout(() => {
          this.onstart?.();
          if (mode === "denied") { this.onerror?.({ error: "not-allowed" }); this.onend?.(); return; }
          this.onresult?.({ results: [[{ transcript: said }]] });
        }, 60);
      }
      stop() { setTimeout(() => this.onend?.(), 10); }
      abort() { this.onend?.(); }
    }
    w.SpeechRecognition = Fake; w.webkitSpeechRecognition = Fake;
  }, { mode, said: SAID });
}

test("voice input: AI assistant — speak fills the box (keeps typed text), spinner/listening states, denied + unsupported, locale follows UI language", async ({ page, context }) => {
  const u = await createTempUser({ admin: false });
  try {
    await mockSpeech(page, "ok");
    await signIn(page, u.email, u.password);
    await page.goto("/assistant");
    const box = page.getByTestId("as-input"), mic = page.getByTestId("as-voice");
    await expect(mic).toBeVisible();
    expect(await mic.evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await box.fill("สวัสดี");
    await mic.click();
    await expect(mic).toHaveAttribute("data-state", "listening");
    await expect(box).toHaveValue(`สวัสดี ${SAID}`);
    expect(await page.evaluate(() => (window as unknown as { __lastLang: string }).__lastLang)).toBe("th-TH");
    await expect(page.getByTestId("as-voice-status")).toContainText("กำลังฟัง");
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);
    await mic.click();
    await expect(mic).toHaveAttribute("data-state", "idle");
    await expect(box).toHaveValue(`สวัสดี ${SAID}`);          // หยุดฟังแล้วข้อความยังอยู่ ให้ผู้ใช้แก้ก่อนส่ง

    // ภาษาจีน → zh-CN, อังกฤษ → en-US
    for (const [ui, loc] of [["zh", "zh-CN"], ["en", "en-US"]] as const) {
      await context.addCookies([{ name: "ns_lang", value: ui, url: process.env.E2E_BASE_URL ?? "http://localhost:3100" }]);
      await page.goto("/assistant");
      await page.getByTestId("as-voice").click();
      await expect(page.getByTestId("as-voice")).toHaveAttribute("data-state", "listening");
      expect(await page.evaluate(() => (window as unknown as { __lastLang: string }).__lastLang)).toBe(loc);
    }
    await context.clearCookies({ name: "ns_lang" });
  } finally { await u.cleanup(); }
});

test("voice input: mic denied explains itself and never leaves the button stuck", async ({ page }) => {
  const u = await createTempUser({ admin: false });
  try {
    await mockSpeech(page, "denied");
    await signIn(page, u.email, u.password);
    await page.goto("/assistant");
    await page.getByTestId("as-voice").click();
    await expect(page.getByTestId("as-voice-status")).toContainText("ไมโครโฟน");
    await expect(page.getByTestId("as-voice")).toHaveAttribute("data-state", "idle");
  } finally { await u.cleanup(); }
});

test("voice input: unsupported browser shows no button but typing still works", async ({ page }) => {
  const u = await createTempUser({ admin: false });
  try {
    await mockSpeech(page, "none");
    await signIn(page, u.email, u.password);
    await page.goto("/assistant");
    await expect(page.getByTestId("as-input")).toBeVisible();
    await expect(page.getByTestId("as-voice")).toHaveCount(0);
    await page.getByTestId("as-input").fill("พิมพ์ได้ปกติ");
    await expect(page.getByTestId("as-send")).toBeEnabled();
  } finally { await u.cleanup(); }
});

test("voice input: natural-language search box on /search", async ({ page }) => {
  const u = await createTempUser({ admin: false });
  try {
    await mockSpeech(page, "ok");
    await signIn(page, u.email, u.password);
    await page.goto("/search");
    await page.getByTestId("nl-voice").click();
    await expect(page.getByTestId("nl-q")).toHaveValue(SAID);
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
  } finally { await u.cleanup(); }
});

test("avatar on the listing page: embed room (lazy, mic allowed), fallback assistant, hidden when fallback off, guest sees sign-in", async ({ page, browser }) => {
  const sb = adminClient();
  const owner = await createTempUser({ admin: false, roles: ["owner"] });
  const viewer = await createTempUser({ admin: false });
  const orig = (await sb.from("takra_settings").select("mode, embed_url, api_base, fallback_assistant").eq("id", 1).single()).data!;
  const set = async (p: Record<string, unknown>) => { const r = await sb.from("takra_settings").update(p).eq("id", 1).select("id"); expect(r.data).toHaveLength(1); };
  const listing = await seedListing({ ownerId: owner.id, title: "QA9 อวตาร", offers: [{ type: "sale", price: 4_000_000 }] });
  try {
    await page.route("https://takra.ai/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<html><body>avatar room</body></html>" }));
    await signIn(page, viewer.email, viewer.password);

    // 1) โหมด embed → การ์ดอวตาร, ยังไม่โหลด iframe จนกดเริ่ม
    await set({ mode: "embed", embed_url: "https://takra.ai/service-takra-ai", fallback_assistant: true });
    const res = await page.goto(`/p/${listing.slug}`);
    expect(res!.headers()["permissions-policy"]).toMatch(/microphone=\(self "https:\/\/takra\.ai"/);
    const panel = page.getByTestId("avatar-panel");
    await expect(panel).toHaveAttribute("data-mode", "embed");
    await expect(page.getByTestId("avatar-embed")).toHaveCount(0);
    await page.getByTestId("avatar-start").click();
    const frame = page.getByTestId("avatar-embed").locator("iframe");
    await expect(frame).toHaveAttribute("src", "https://takra.ai/service-takra-ai");
    await expect(frame).toHaveAttribute("allow", /microphone/);
    expect(await serious(page)).toEqual([]);
    expect(await noHorizontalScroll(page)).toBe(true);

    // 2) ห้องไม่พร้อม (โหมดปิด) + เปิดโหมดสำรอง → กล่องถามผู้ช่วย AI พร้อมไมค์; ส่งแล้วไปหน้าผู้ช่วยพร้อมคำถาม
    await mockSpeech(page, "ok");
    await set({ mode: "off", fallback_assistant: true });
    await page.goto(`/p/${listing.slug}`);
    await expect(panel).toHaveAttribute("data-mode", "fallback");
    await expect(page.getByTestId("avatar-embed")).toHaveCount(0);
    await page.getByTestId("avatar-voice").click();
    await expect(page.getByTestId("avatar-q")).toHaveValue(SAID);
    expect(await serious(page)).toEqual([]);
    await page.getByTestId("avatar-send").click();
    await page.waitForURL(/\/assistant\?q=/);
    await expect(page.getByTestId("as-input")).toHaveValue(new RegExp(SAID));
    expect(await noHorizontalScroll(page)).toBe(true);

    // 3) ผู้เยี่ยมชมที่ยังไม่ล็อกอิน → ลิงก์เข้าสู่ระบบ ไม่มีกล่องถาม
    const g = await browser.newContext(); const gp = await g.newPage();
    await gp.goto(`/p/${listing.slug}`);
    await expect(gp.getByTestId("avatar-login")).toBeVisible();
    await expect(gp.getByTestId("avatar-ask")).toHaveCount(0);
    await g.close();

    // 4) ปิดโหมดสำรอง + ห้องไม่พร้อม → ไม่แสดงอะไร
    await set({ mode: "off", fallback_assistant: false });
    await page.goto(`/p/${listing.slug}`);
    await expect(page.getByTestId("avatar-panel")).toHaveCount(0);

    // 5) ตั้งค่า embed แต่ URL ไม่อยู่ใน allow-list → ไม่ฝัง (ไม่ใช่ iframe ของโดเมนแปลก)
    await set({ mode: "embed", embed_url: "https://evil.example.com/room", fallback_assistant: true });
    await page.goto(`/p/${listing.slug}`);
    await expect(page.getByTestId("avatar-panel")).toHaveAttribute("data-mode", "fallback");
    expect(await page.locator('iframe[src*="evil.example.com"]').count()).toBe(0);
  } finally {
    await set({ mode: orig.mode, embed_url: orig.embed_url, api_base: orig.api_base, fallback_assistant: orig.fallback_assistant });
    await deleteListings([listing.id]);
    await owner.cleanup(); await viewer.cleanup();
  }
});

/** เลย์เอาต์ช่องถาม AI: มือถือ = ปุ่มส่งอยู่บรรทัดใหม่ใต้ไมค์+กล่องข้อความ; เดสก์ท็อป = บรรทัดเดียวกัน · ปุ่มส่งต้องไม่ใช่ข้อความของสัญญาเช่า */
test("AI boxes layout: send button below on phones, same row on desktop; button says Send not the lease wording", async ({ page }, info) => {
  const u = await createTempUser({ admin: false });
  const phone = info.project.name === "mobile";
  const box = async (id: string) => { const b = await page.getByTestId(id).boundingBox(); expect(b, id).toBeTruthy(); return b!; };
  const check = async (input: string, mic: string, send: string, name: string) => {
    const [i, m, s] = [await box(input), await box(mic), await box(send)];
    expect(Math.abs(m.y + m.height / 2 - (i.y + i.height / 2)) < i.height, `${name}: mic on the same row as the box`).toBe(true);
    expect(m.x + m.width <= i.x + 1 || i.x + i.width <= m.x + 1, `${name}: mic does not overlap the box`).toBe(true);
    if (phone) {
      expect(s.y >= i.y + i.height - 1, `${name}: send is below the box on phones`).toBe(true);
      expect(s.width, `${name}: send is full width on phones`).toBeGreaterThan(300);
    } else {
      expect(s.y < i.y + i.height && s.y + s.height > i.y, `${name}: send shares the row on desktop`).toBe(true);
    }
    expect(s.x + s.width <= (page.viewportSize()?.width ?? 0) + 1, `${name}: inside the viewport`).toBe(true);
  };
  try {
    await mockSpeech(page, "ok");
    await signIn(page, u.email, u.password);
    await page.goto("/assistant");
    await page.getByTestId("as-input").fill("ทดสอบ");
    await expect(page.getByTestId("as-send")).toHaveText("ส่ง");
    await check("as-input", "as-voice", "as-send", "assistant");
    expect(await noHorizontalScroll(page)).toBe(true);
    await page.goto("/search");
    await page.getByTestId("nl-q").fill("บ้านเดี่ยวนนทบุรี");
    await check("nl-q", "nl-voice", "nl-go", "nl-search");
    expect(await noHorizontalScroll(page)).toBe(true);
    expect(await serious(page)).toEqual([]);
  } finally { await u.cleanup(); }
});
