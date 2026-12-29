import type { MetadataRoute } from "next";

const BASE = "https://www.redshrew.com";

// Public pages only. Demo consoles, internal tools and the API stay out.
const pages: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1.0, changeFrequency: "weekly" },
  { path: "/dashboard", priority: 0.9, changeFrequency: "weekly" },
  { path: "/get-started", priority: 0.8, changeFrequency: "monthly" },
  { path: "/docs", priority: 0.8, changeFrequency: "monthly" },
  { path: "/platforms", priority: 0.6, changeFrequency: "monthly" },
  { path: "/demo", priority: 0.6, changeFrequency: "monthly" },
  { path: "/playbook", priority: 0.5, changeFrequency: "monthly" },
  { path: "/security", priority: 0.5, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.6, changeFrequency: "weekly" },
  { path: "/blog/phantomkey", priority: 0.5, changeFrequency: "yearly" },
  { path: "/blog/why-redshrew", priority: 0.5, changeFrequency: "yearly" },
  { path: "/blog/deception-future", priority: 0.4, changeFrequency: "yearly" },
  { path: "/blog/honeypitch", priority: 0.4, changeFrequency: "yearly" },
  { path: "/contact", priority: 0.4, changeFrequency: "yearly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-29");
  return pages.map((p) => ({
    url: p.path === "/" ? BASE : `${BASE}${p.path}`,
    lastModified,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
