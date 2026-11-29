import http from "node:http";

export type FakeAi = { server: http.Server; calls: { path: string; key: string | null; body: Record<string, unknown> }[]; failAnthropic: { status: number } | null; failGoogle: { status: number } | null; keys: { anthropic: string; google: string } };

/** ตัวจำลอง Anthropic + Gemini (ฟังก์ชันเดียวกับที่ adapter เรียก) — ตอบตาม "งาน" ที่ดูจาก system prompt */
export function startFakeAi(port = 4477): Promise<FakeAi> {
  const state: FakeAi = { server: null as unknown as http.Server, calls: [], failAnthropic: null, failGoogle: null, keys: { anthropic: "test-anthropic-key", google: "test-google-key" } };
  const respond = (task: string, userText: string, schema: Record<string, unknown> | null): { text?: string; json?: unknown } => {
    const bad = /FORCE_BAD/.test(userText);
    switch (task) {
      case "assistant_plan":
        if (/ฮวงจุ้ย|feng/i.test(userText)) { const m = /qa-[a-z0-9-]{6,}/.exec(userText); return { json: { tool: "explain_match", args: { slug: m?.[0] ?? "x" } } }; }
        if (/เปรียบเทียบ|compare/i.test(userText)) { const all = [...userText.matchAll(/qa-[a-z0-9-]{6,}/g)].map((x) => x[0]); return { json: { tool: "compare", args: { slugs: all } } }; }
        if (/NO_FILTERS/.test(userText)) return { json: { tool: "search", args: {} } };
        return { json: { tool: "search", args: { mode: "buy", province: "nonthaburi", type: "house", max: 5_000_000 } } };
      case "assistant_answer": return { text: bad ? "รับประกันกำไร 30% แน่นอน ไม่ต้องตรวจโฉนด" : "ตามข้อมูลที่พบ: " + (/"title":"([^"]+)"/.exec(userText)?.[1] ?? "ไม่พบทรัพย์") };
      case "analysis": return { text: bad ? "การันตีผลตอบแทนสูง" : "• ราคาเหมาะสมเมื่อเทียบกับพื้นที่\n• ยังไม่มีข้อมูลบางส่วน" };
      case "write_desc": return { text: bad ? "รับประกันกำไรให้ผู้ซื้อทุกราย" : "บ้านเดี่ยวสวย ทำเลดี เหมาะกับครอบครัว (คำบรรยายจาก AI ทดสอบ)" };
      case "translate": return { text: bad ? "We guarantee profit" : "[EN] " + (/<text>\n([\s\S]*?)\n<\/text>/.exec(userText)?.[1] ?? "").slice(0, 80) };
      case "nl_search": return { json: { mode: "rent", province: "bangkok", type: "condo", max: 20000, beds: 1, q: "" } };
      case "screening": return { json: { risk: "medium", findings: [{ code: "contact_info", note: "phone in text" }] } };
      case "vision_screen": return { json: { risk: "low", findings: [] } };
      case "floorplan": return { json: { readable: true, rooms: [{ kind: "toilet", row: 1, col: 1 }, { kind: "kitchen", row: 0, col: 0 }, { kind: "bedroom", row: 2, col: 2 }] } };
      case "prompt_review": return { json: { safe: !/REVIEW_FAIL/.test(userText), reason: "fake" } };
      default: return schema ? { json: {} } : { text: "OK" };
    }
  };
  const taskOf = (system: string) => (/decide ONE tool call/.test(system) ? "assistant_plan" : /grounded in the tool results/.test(system) ? "assistant_answer" : /balanced property analysis/.test(system) ? "analysis" : /attractive, honest listing description/.test(system) ? "write_desc" : /translate the listing text/.test(system) ? "translate" : /convert the user's search request/.test(system) ? "nl_search" : /screen a listing for scam/.test(system) ? "screening" : /check listing photos/.test(system) ? "vision_screen" : /read the floor plan/.test(system) ? "floorplan" : /operator-written prompt addition/.test(system) ? "prompt_review" : "other");
  return new Promise((resolve) => {
    state.server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const url = req.url ?? "";
        const isG = url.includes("generateContent") || url.startsWith("/v1beta/models");
        const key = (isG ? req.headers["x-goog-api-key"] : req.headers["x-api-key"]) as string | undefined ?? null;
        const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        state.calls.push({ path: url, key, body });
        const send = (status: number, obj: unknown) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); };
        if (key !== (isG ? state.keys.google : state.keys.anthropic)) return send(401, { error: "bad key" });
        if (url.includes(":embedContent")) {   // เวกเตอร์จำลอง: แฮช trigram ของข้อความ → 768 มิติ (ข้อความที่มีคำร่วมกันใกล้กัน)
          const text = String((((body.content as { parts?: { text?: string }[] })?.parts ?? [])[0]?.text) ?? "").toLowerCase().replace(/\s+/g, " ");
          const v = new Array<number>(768).fill(0);
          for (let i = 0; i + 3 <= text.length; i++) { let h = 7; for (const c of text.slice(i, i + 3)) h = (h * 131 + c.charCodeAt(0)) >>> 0; v[h % 768] += 1; }
          const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
          return send(200, { embedding: { values: v.map((x) => x / n) } });
        }
        if (req.method === "GET" && url.startsWith("/v1/models")) return send(200, { data: [{ id: "claude-sonnet-5-5" }, { id: "claude-haiku-5-5" }] });
        if (req.method === "GET" && url.startsWith("/v1beta/models")) return send(200, { models: [{ name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent"] }, { name: "models/text-embedding-x", supportedGenerationMethods: ["embedContent"] }] });
        if (isG) {
          if (state.failGoogle) return send(state.failGoogle.status, {});
          const sys = ((body.systemInstruction as { parts: { text: string }[] } | undefined)?.parts?.[0]?.text) ?? "";
          const parts = ((body.contents as { parts: { text?: string }[] }[]).slice(-1)[0]?.parts ?? []).map((p) => p.text ?? "").join("\n");
          const gc = body.generationConfig as { responseJsonSchema?: Record<string, unknown> };
          const out = respond(taskOf(sys), parts, gc.responseJsonSchema ?? null);
          return send(200, { candidates: [{ content: { parts: [{ text: out.json !== undefined ? JSON.stringify(out.json) : (out.text ?? "OK") }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 5 } });
        }
        if (state.failAnthropic) return send(state.failAnthropic.status, {});
        const sys = (body.system as string | undefined) ?? "";
        const last = (body.messages as { content: { type: string; text?: string }[] }[]).slice(-1)[0];
        const text = last.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
        const tools = body.tools as { input_schema: Record<string, unknown> }[] | undefined;
        const out = respond(taskOf(sys), text, tools?.[0]?.input_schema ?? null);
        if (tools) return send(200, { content: [{ type: "tool_use", name: "record_result", input: out.json ?? {} }], usage: { input_tokens: 5, output_tokens: 5 } });
        send(200, { content: [{ type: "text", text: out.text ?? "OK" }], usage: { input_tokens: 5, output_tokens: 5 } });
      });
    });
    state.server.listen(port, "127.0.0.1", () => resolve(state));
  });
}
