// แปลงลิงก์วิดีโอ/ทัวร์ 360° เป็น URL ที่ฝัง iframe ได้ — ผู้ให้บริการที่รู้จักเท่านั้น (ไม่รู้จัก = ไม่ฝัง แสดงเป็นลิงก์)
export function embedUrl(kind: "video" | "tour360", raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (kind === "video") {
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "youtube.com") {
      const v = u.searchParams.get("v");
      if (v && /^[\w-]{6,20}$/.test(v)) return `https://www.youtube-nocookie.com/embed/${v}`;
      const m = u.pathname.match(/^\/(?:embed|shorts)\/([\w-]{6,20})/);
      return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const m = u.pathname.match(/(\d{5,12})/);
      return m ? `https://player.vimeo.com/video/${m[1]}` : null;
    }
    return null;
  }
  if (host === "my.matterport.com") return u.pathname.startsWith("/show") ? u.href : null;
  if (host === "kuula.co") return /^\/(share|post)\//.test(u.pathname) ? u.href : null;
  if (host === "momento360.com" || host === "roundme.com" || host === "app.roundme.com") return u.href;
  return null;
}
