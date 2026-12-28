import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "API – RedShrew",
  description: "Create PhantomKey decoy keys from any language with one HTTP request.",
};

const API = "https://www.redshrew.com/api";

const examples: { lang: string; code: string }[] = [
  {
    lang: "curl",
    code: `curl -s -X POST ${API}/phantomkey/start \\
  -H "Content-Type: application/json" \\
  -d '{"fake_skeletons": ["aws", "github"], "ttl_seconds": 604800, "max_uses": 5,
       "webhook_url": "https://your-server.example/hooks/redshrew"}'`,
  },
  {
    lang: "Python",
    code: `import requests

r = requests.post("${API}/phantomkey/start", json={
    "fake_skeletons": ["stripe"],
    "ttl_seconds": 7 * 24 * 3600,
    "webhook_url": "https://your-server.example/hooks/redshrew",
})
for key in r.json()["generated"]:
    print(key["type"], key["token"], key["tracking_id"])`,
  },
  {
    lang: "Node.js",
    code: `const res = await fetch("${API}/phantomkey/start", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ fake_skeletons: ["ssh"], ttl_seconds: 604800 }),
});
const { generated } = await res.json();
console.log(generated);`,
  },
];

const endpoints = [
  { method: "POST", path: "/api/phantomkey/start", what: "Create decoy keys. Body: fake_skeletons (aws, github, stripe, or ssh for a generic internal API key), ttl_seconds, max_uses, webhook_url." },
  { method: "GET", path: "/api/phantomkey/status/{tracking_id}", what: "Use count and expiry for one key." },
  { method: "ANY", path: "/api/v1/verify", what: "The decoy endpoint. Any key sent here as a Bearer token or api_key is logged and answered with a 401." },
];

export default function PlatformsPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <section className="max-w-4xl mx-auto px-6 pt-24 pb-20">
        <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">API</p>
        <h1 className="text-4xl sm:text-5xl font-extrabold mb-5">Works with any stack</h1>
        <p className="text-lg text-neutral-400 mb-12">
          There is nothing to install. PhantomKey is a small HTTP API, so anything that can send a request can create decoys.
          Prefer clicking? Use the <Link href="/dashboard" className="text-red-300 underline underline-offset-4 hover:text-red-200">dashboard</Link>.
        </p>

        <div className="space-y-6 mb-16">
          {examples.map(({ lang, code }) => (
            <div key={lang} className="rounded-xl border border-white/10 bg-neutral-950 overflow-hidden">
              <div className="px-4 py-2 border-b border-white/10 text-xs text-neutral-400">{lang}</div>
              <pre className="px-4 py-4 font-mono text-[13px] leading-6 text-neutral-200 overflow-x-auto"><code>{code}</code></pre>
            </div>
          ))}
        </div>

        <h2 className="text-2xl font-bold mb-5">Endpoints</h2>
        <div className="rounded-xl border border-white/10 divide-y divide-white/10 mb-12">
          {endpoints.map(({ method, path, what }) => (
            <div key={path} className="grid gap-2 sm:grid-cols-[4rem_1fr] p-4">
              <span className="font-mono text-xs font-bold text-red-300 pt-0.5">{method}</span>
              <div>
                <p className="font-mono text-sm text-neutral-100 mb-1">{path}</p>
                <p className="text-sm text-neutral-400">{what}</p>
              </div>
            </div>
          ))}
        </div>

        <p className="text-sm text-neutral-500">
          Beta note: keys are held in memory and can reset when the service restarts.
        </p>
      </section>
      <Footer />
    </main>
  );
}
