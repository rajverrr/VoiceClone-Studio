import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://voiceclone-studio.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: ["/studio", "/login", "/signup", "/forgot-password", "/reset-password"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
