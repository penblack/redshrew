import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "API – RedShrew PhantomKey",
  description: "Create PhantomKey decoy keys, bait files and alerts from any language with plain HTTP.",
};

const API = "https://www.redshrew.com/api";

const examples: { lang: string; code: string }[] = [
  {
    lang: "curl",
    code: `# Create bait (keep the owner_key from the response)
curl -s -X POST ${API}/phantomkey/start \\
  -H "Content-Type: application/json" \\
  -d '{"types": ["openai"], "label": "old-billing repo .env",
       "webhook_url": "https://hooks.slack.com/services/…"}'

# Read your alerts
curl -s ${API}/phantomkey/logs -H "X-RedShrew-Owner: rsow_…"`,
  },
  {
    lang: "Python",
    code: `import requests

r = requests.post("${API}/phantomkey/start", json={
    "types": ["aws"],
    "label": "build server ~/.aws",
})
data = r.json()
owner = data["owner_key"]                      # store this somewhere safe
for f in data["keys"][0]["bait"]["files"]:     # ready-to-plant files
    print("==>", f["name"]); print(f["content"])

alerts = requests.get("${API}/phantomkey/logs",
                      headers={"X-RedShrew-Owner": owner}).json()["events"]`,
  },
  {
    lang: "Node.js",
    code: `const res = await fetch("${API}/phantomkey/start", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ types: ["anthropic"], label: "support-agent config" }),
});
const { owner_key, keys } = await res.json();
console.log(keys[0].bait.files[0].content);`,
  },
];

const endpoints = [
  { method: "POST", path: "/api/phantomkey/start", auth: "optional", what: "Create up to 6 decoy keys. Body: types (openai, anthropic, aws, github, stripe, internal), label, webhook_url, ttl_seconds (1 hour to 1 year, default 90 days), decoy_base_url. Send an existing owner key to add to your set. Returns owner_key and, per key, the token and its bait (files, where-to-plant steps, decoy_url, test_command)." },
  { method: "GET", path: "/api/phantomkey/keys", auth: "owner", what: "Your active keys with alert counts. Add ?bait=1 to include the bait files again." },
  { method: "GET", path: "/api/phantomkey/logs", auth: "owner", what: "Your most recent alerts (up to 300), newest first. Each has time, IP, country, city, user agent, method, path, test flag and webhook status." },
  { method: "POST", path: "/api/phantomkey/test", auth: "owner", what: "Send yourself a test alert. Body: {\"decoy_url\": \"…\"} from the key's bait. Records it and sends it to the key's webhook. Returns the event." },
  { method: "GET", path: "/api/phantomkey/keys", auth: "owner", what: "Keys this copy of the service remembers (best effort during the beta; keep your own copy of the bait). Add ?bait=1 for the files." },
  { method: "DELETE", path: "/api/phantomkey/keys/{tracking_id}", auth: "owner", what: "Remove a key from that list. It does not stop alerts: delete the planted bait to do that." },
];

const decoys = [
  ["/api/openai/…", "OpenAI-style 401"],
  ["/api/anthropic/…", "Anthropic-style 401"],
  ["/api/aws/…", "AWS-style 403 XML; the access key is read from the SigV4 signature"],
  ["/api/gh/…", "GitHub-style 401"],
  ["/api/stripe/…", "Stripe-style 401; the key is read from basic auth"],
  ["/api/svc/…, /api/v1/verify", "Generic 401"],
];

export default function PlatformsPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <section className="max-w-4xl mx-auto px-6 pt-24 pb-20">
        <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">API</p>
        <h1 className="text-4xl sm:text-5xl font-extrabold mb-5">PhantomKey API</h1>
        <p className="text-lg text-neutral-400 mb-12">
          Plain HTTP and JSON, nothing to install. Everything the{" "}
          <Link href="/dashboard" className="text-red-300 underline underline-offset-4 hover:text-red-200">dashboard</Link>{" "}
          does, you can script. New to PhantomKey? Start with the <Link href="/docs" className="text-red-300 underline underline-offset-4 hover:text-red-200">guide</Link>.
        </p>

        <div className="space-y-6 mb-16">
          {examples.map(({ lang, code }) => (
            <div key={lang} className="rounded-xl border border-white/10 bg-neutral-950 overflow-hidden">
              <div className="px-4 py-2 border-b border-white/10 text-xs text-neutral-400">{lang}</div>
              <pre className="px-4 py-4 font-mono text-[13px] leading-6 text-neutral-200 overflow-x-auto"><code>{code}</code></pre>
            </div>
          ))}
        </div>

        <h2 className="text-2xl font-bold mb-3">Authentication</h2>
        <p className="text-neutral-400 mb-10">
          Creating keys returns an <code className="text-neutral-200">owner_key</code> (starts with <code>rsow_</code>). Send it as
          the <code className="text-neutral-200">X-RedShrew-Owner</code> header on owner endpoints. It is the only way to read
          your alerts, so keep it private.
        </p>

        <h2 className="text-2xl font-bold mb-5">Endpoints</h2>
        <div className="rounded-xl border border-white/10 divide-y divide-white/10 mb-14">
          {endpoints.map(({ method, path, auth, what }) => (
            <div key={method + path} className="grid gap-2 sm:grid-cols-[4.5rem_1fr] p-4">
              <span className="font-mono text-xs font-bold text-red-300 pt-0.5">{method}</span>
              <div>
                <p className="font-mono text-sm text-neutral-100 mb-1">
                  {path} <span className="ml-2 font-sans text-[11px] uppercase tracking-wider text-neutral-500">{auth === "owner" ? "owner key" : "owner key optional"}</span>
                </p>
                <p className="text-sm text-neutral-400">{what}</p>
              </div>
            </div>
          ))}
        </div>

        <h2 className="text-2xl font-bold mb-3">Decoy endpoints</h2>
        <p className="text-neutral-400 mb-5">
          These are what bait files point at. Any method works. A decoy key found in the Authorization header (bearer,
          token, basic or AWS signature), an API-key header, a query parameter or the request body is logged as an
          alert; the caller gets the same error the real service would return.
        </p>
        <div className="rounded-xl border border-white/10 divide-y divide-white/10 mb-12">
          {decoys.map(([p, d]) => (
            <div key={p} className="grid gap-2 sm:grid-cols-[16rem_1fr] p-4">
              <span className="font-mono text-sm text-neutral-100">{p}</span>
              <span className="text-sm text-neutral-400">{d}</span>
            </div>
          ))}
        </div>

        <p className="text-sm text-neutral-500">
          Limits: 6 keys per request, 100 active keys per owner key, 30 new keys per 10 minutes per IP. Decoys and webhooks work
          across restarts; the alert history behind /logs is kept in memory during the beta and is best effort.
        </p>
      </section>
      <Footer />
    </main>
  );
}
