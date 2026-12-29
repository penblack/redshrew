import type { NextConfig } from "next";

// The RedShrew API (Flask) ships in this same Vercel project as a Python
// Function at api/index.py. In production every /api/* request is rewritten
// to it and Flask routes on the original path.
// Local dev: run the Flask app on :5001 (see ../start-all.sh).
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // Decoy API endpoints are called by SDKs that add trailing slashes; never redirect them.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      // api.redshrew.com now points at this project too; keep it, the API and demo consoles out of search.
      { source: "/:path*", has: [{ type: "host", value: "api.redshrew.com" }], headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      ...["/suite", "/demo-hub", "/hp-demo", "/easter-egg", "/solutions"].map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: isDev ? "http://127.0.0.1:5001/api/:path*" : "/api/",
      },
    ];
  },
};

export default nextConfig;
