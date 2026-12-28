import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "Docs – RedShrew PhantomKey",
  description: "How PhantomKey decoy keys work, where to plant them, and what each bait type can and can't catch.",
};

const baits = [
  {
    name: "OpenAI key",
    file: ".env, config/llm.json",
    how: "OPENAI_BASE_URL points at the decoy. The official OpenAI SDKs read it automatically.",
    limit: "Pasted straight into api.openai.com tools, it goes to OpenAI and won't alert.",
  },
  {
    name: "Anthropic key",
    file: ".env, agent.config.yaml",
    how: "ANTHROPIC_BASE_URL points at the decoy. The official Anthropic SDKs read it automatically.",
    limit: "Used directly against api.anthropic.com, it won't alert.",
  },
  {
    name: "AWS profile",
    file: "~/.aws/credentials, ~/.aws/config, .env",
    how: "endpoint_url / AWS_ENDPOINT_URL points at the decoy. AWS CLI v2 and current SDKs honour it, and RedShrew reads the access key from the request signature.",
    limit: "If someone copies only the key pair into their own tools, AWS rejects it and RedShrew never sees it. Pair it with a real, powerless AWS canary (for example from Canarytokens.org).",
  },
  {
    name: "GitHub token",
    file: ".env, scripts/sync_repos.py",
    how: "Scripts that use GITHUB_API_URL send the token to the decoy.",
    limit: "Used against github.com directly, it won't alert.",
  },
  {
    name: "Stripe key",
    file: ".env, billing/client.py",
    how: "Code that uses STRIPE_API_BASE sends the key to the decoy.",
    limit: "Used in Stripe's own dashboard or CLI, it won't alert.",
  },
  {
    name: "Internal API key",
    file: ".env, config/services.json",
    how: "A made-up internal service. Anyone who calls its URL with the key reaches the decoy.",
    limit: "None beyond the general ones below.",
  },
];

const webhookExample = `{
  "event": "phantomkey.tripped",
  "test": false,
  "tracking_id": "9b1c…",
  "label": "old-billing repo .env",
  "type": "openai",
  "token_prefix": "sk-proj-AbCd…",
  "ts": 1798440000,
  "ip": "203.0.113.47",
  "country": "NL",
  "city": "Amsterdam",
  "user_agent": "OpenAI/Python 1.x",
  "method": "GET",
  "path": "/api/openai/…/v1/models"
}`;

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-24 text-2xl font-bold mt-14 mb-4">
      {children}
    </h2>
  );
}

export default function DocsPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <div className="max-w-6xl mx-auto px-6 pt-20 pb-24 grid gap-12 lg:grid-cols-[200px_1fr]">
        <nav className="hidden lg:block sticky top-24 self-start text-sm space-y-2 text-neutral-400">
          {[
            ["how", "How it works"],
            ["baits", "Bait types"],
            ["plant", "Where to plant"],
            ["alerts", "Alerts and webhooks"],
            ["view-key", "Your view key"],
            ["limits", "Limits"],
          ].map(([id, t]) => (
            <a key={id} href={`#${id}`} className="block hover:text-white">
              {t}
            </a>
          ))}
          <Link href="/platforms" className="block hover:text-white">API reference →</Link>
        </nav>

        <article className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">Docs</p>
          <h1 className="text-4xl sm:text-5xl font-extrabold mb-5">PhantomKey guide</h1>
          <p className="text-lg text-neutral-400">
            PhantomKey gives you decoy credentials that report back when someone uses them. Nothing legitimate ever
            touches a decoy, so an alert means a leak, an intruder, or an AI agent going where it shouldn&apos;t.
          </p>

          <H2 id="how">How it works</H2>
          <ol className="space-y-3 text-neutral-300 list-decimal pl-5">
            <li>
              On the <Link href="/dashboard" className="text-red-300 underline underline-offset-4">dashboard</Link>,
              pick a bait type. You get a ready-to-plant file, such as a <code>.env</code>, in which a realistic key
              sits next to the URL of the service it seems to unlock.
            </li>
            <li>That URL is a RedShrew decoy endpoint, built to look and answer like the real service.</li>
            <li>
              Anyone who uses the key gets the normal &quot;invalid key&quot; error the real service would give. You get an
              alert with their IP address, rough location, the tool they used and the request they made.
            </li>
          </ol>
          <p className="mt-4 text-neutral-400">
            A bare key string alerts nothing on its own. It only works because the bait file points it at the decoy, so
            always plant the whole snippet, not just the key.
          </p>

          <H2 id="baits">Bait types</H2>
          <div className="space-y-4">
            {baits.map((b) => (
              <div key={b.name} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h3 className="font-semibold">{b.name}</h3>
                  <span className="font-mono text-xs text-neutral-500">{b.file}</span>
                </div>
                <p className="text-sm text-neutral-300 mb-1.5">{b.how}</p>
                <p className="text-sm text-neutral-500">
                  <span className="text-amber-400/90">Limit: </span>
                  {b.limit}
                </p>
              </div>
            ))}
          </div>

          <H2 id="plant">Where to plant</H2>
          <ul className="space-y-2 text-neutral-300 list-disc pl-5">
            <li>A <code>.env</code> in an old or rarely used repo, especially one that has been public or shared.</li>
            <li>CI/CD variables and secret stores, next to real secrets.</li>
            <li>Home directories on servers and laptops (<code>~/.aws/</code>, project folders).</li>
            <li>AI agent, bot and MCP configs, to catch agents hijacked by prompt injection.</li>
            <li>Wiki pages, runbooks and shared drives that describe infrastructure.</li>
          </ul>
          <p className="mt-4 text-neutral-400">
            Write down where each key went in the &quot;where will you plant it&quot; note, so an alert tells you which place was
            reached. Use a different key for each place.
          </p>

          <H2 id="alerts">Alerts and webhooks</H2>
          <p className="text-neutral-300 mb-4">
            Alerts appear on the dashboard within about five seconds. Add a webhook when you create bait to get them
            pushed to you:
          </p>
          <ul className="space-y-2 text-neutral-300 list-disc pl-5 mb-5">
            <li><strong>Slack:</strong> paste an incoming-webhook URL (hooks.slack.com). You get a readable message.</li>
            <li><strong>Discord:</strong> paste a channel webhook URL. You get a readable message.</li>
            <li><strong>Anything else:</strong> any public https URL gets a JSON POST like the one below.</li>
          </ul>
          <pre className="rounded-xl border border-white/10 bg-neutral-950 p-4 font-mono text-[13px] leading-6 text-neutral-200 overflow-x-auto">
            <code>{webhookExample}</code>
          </pre>
          <p className="mt-3 text-sm text-neutral-500">
            Treat the payload as untrusted input: the user agent and path come from whoever used the key. Test alerts
            carry <code>&quot;test&quot;: true</code>. Webhooks must be public https URLs.
          </p>

          <H2 id="view-key">Your view key</H2>
          <p className="text-neutral-300">
            There are no accounts. When you first create bait you get a private view key (it starts with{" "}
            <code>rsow_</code>), saved in your browser. Only that key can read your alerts or send test alerts, so
            visitor details are never public. Copy it from the dashboard to use the API. If you lose it, your planted
            keys still alert your webhook, but you can no longer read their history on the dashboard.
          </p>

          <H2 id="limits">Limits</H2>
          <ul className="space-y-2 text-neutral-300 list-disc pl-5">
            <li>
              <strong>Alert history:</strong> planted keys and webhooks keep working through server restarts, because
              each decoy URL carries its own sealed settings. The alert list on the dashboard is kept in server memory
              during the beta and can miss an alert, so set a webhook. Your list of tripwires is saved in your browser.
            </li>
            <li>
              <strong>Recognisable domain:</strong> decoy URLs point at redshrew.com by default. A careful attacker could
              notice. If you run a reverse proxy on your own domain, you can set it as the decoy base URL.
            </li>
            <li>
              <strong>No real off switch yet:</strong> removing a tripwire from your list doesn&apos;t stop it. Delete
              the planted bait, or let it expire.
            </li>
            <li>
              <strong>Real providers:</strong> keys used directly against the real service (AWS, OpenAI, GitHub and so
              on) never reach RedShrew. See each bait type above.
            </li>
            <li>
              <strong>Extra layer, not a replacement:</strong> use PhantomKey alongside your other monitoring.
            </li>
          </ul>
        </article>
      </div>
      <Footer />
    </main>
  );
}
