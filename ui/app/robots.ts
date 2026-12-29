import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/suite", "/demo-hub", "/hp-demo", "/easter-egg", "/solutions"],
      },
    ],
    sitemap: "https://www.redshrew.com/sitemap.xml",
    host: "https://www.redshrew.com",
  };
}
