import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://nspace.live";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/owner", "/account", "/api", "/auth", "/sso", "/welcome", "/reset-password"] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
