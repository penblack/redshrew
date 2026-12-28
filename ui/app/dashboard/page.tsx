"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Cloud,
  CreditCard,
  Github,
  KeyRound,
  Sparkles,
  Copy,
  Check,
  Download,
  BellRing,
  Trash2,
  FlaskConical,
  Eye,
  EyeOff,
  AlertTriangle,
  Loader2,
} from "lucide-react";

const API = "/api/phantomkey";
const OWNER_STORAGE = "redshrew.phantomkey.owner";
const KNOWN_STORAGE = "redshrew.phantomkey.known";

type BaitFile = { name: string; language: string; content: string };
type Bait = { decoy_url: string; files: BaitFile[]; plant: string[]; test_command: string };
type Key = {
  tracking_id: string;
  type: string;
  type_label: string;
  label: string;
  token: string;
  token_prefix: string;
  created_at: string | null;
  expires_at: number | null;
  alerts: number;
  last_alert_at: string | null;
  has_webhook: boolean;
  decoy_url: string;
  bait?: Bait;
};
type AlertEvent = {
  id: string;
  ts: number;
  test: boolean;
  tracking_id: string;
  type: string;
  type_label: string;
  label: string;
  token_prefix: string;
  ip: string | null;
  country: string | null;
  city: string | null;
  user_agent: string;
  method: string;
  path: string;
  webhook: string | null;
};

const TYPES = [
  { id: "openai", name: "OpenAI key", icon: Sparkles, blurb: "AI key in a .env. Thieves hunt these to resell." },
  { id: "anthropic", name: "Anthropic key", icon: Bot, blurb: "For agent, bot and MCP configs." },
  { id: "aws", name: "AWS profile", icon: Cloud, blurb: "credentials + config with a decoy endpoint." },
  { id: "github", name: "GitHub token", icon: Github, blurb: "For repos, CI jobs and ops scripts." },
  { id: "stripe", name: "Stripe key", icon: CreditCard, blurb: "Live-looking payments key for backends." },
  { id: "internal", name: "Internal API key", icon: KeyRound, blurb: "A made-up internal service. Fits anywhere." },
];

const EXPIRY = [
  { label: "7 days", seconds: 7 * 86400 },
  { label: "30 days", seconds: 30 * 86400 },
  { label: "90 days", seconds: 90 * 86400 },
  { label: "1 year", seconds: 365 * 86400 },
];

function timeAgo(ts: number) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1 text-xs text-neutral-300 hover:border-white/30 hover:text-white transition-colors"
    >
      {done ? <Check size={13} /> : <Copy size={13} />}
      {done ? "Copied" : label}
    </button>
  );
}

function download(file: BaitFile) {
  const name = file.name.split("/").pop() || "bait.txt";
  const blob = new Blob([file.content], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function BaitView({ k, onTest, testing }: { k: Key; onTest: () => void; testing: boolean }) {
  const [tab, setTab] = useState(0);
  if (!k.bait) return null;
  const file = k.bait.files[Math.min(tab, k.bait.files.length - 1)];
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-white/10 bg-black overflow-hidden">
        <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-2 pt-2">
          {k.bait.files.map((f, i) => (
            <button
              key={f.name}
              onClick={() => setTab(i)}
              className={`rounded-t-md px-3 py-1.5 font-mono text-xs transition-colors ${
                i === tab ? "bg-white/[0.06] text-white" : "text-neutral-500 hover:text-neutral-200"
              }`}
            >
              {f.name}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-2 pb-2 pr-1">
            <CopyButton text={file.content} />
            <button
              type="button"
              onClick={() => download(file)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1 text-xs text-neutral-300 hover:border-white/30 hover:text-white transition-colors"
            >
              <Download size={13} /> Download
            </button>
          </div>
        </div>
        <pre className="max-h-72 overflow-auto px-4 py-4 font-mono text-[12.5px] leading-6 text-neutral-200">
          <code>{file.content}</code>
        </pre>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h4 className="mb-2 text-sm font-semibold text-white">Where to plant it</h4>
          <ol className="space-y-2 text-sm text-neutral-400">
            {k.bait.plant.map((p, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-red-500/15 text-[11px] font-semibold text-red-300">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{p}</span>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h4 className="mb-2 text-sm font-semibold text-white">Check that it works</h4>
          <p className="mb-3 text-sm text-neutral-400">
            Send yourself a test alert. It shows up below{k.has_webhook ? " and goes to your webhook" : ""}, marked as a test.
          </p>
          <button
            onClick={onTest}
            disabled={testing}
            className="mb-4 inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-red-600 hover:text-white disabled:opacity-60 transition-colors"
          >
            {testing ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} />}
            Send a test alert
          </button>
          <p className="mb-1.5 text-xs text-neutral-500">Or trip it for real, the way an attacker would:</p>
          <div className="flex items-start gap-2">
            <pre className="flex-1 overflow-x-auto rounded-md bg-black px-3 py-2 font-mono text-[11.5px] text-neutral-300 border border-white/10">
              {k.bait.test_command}
            </pre>
            <CopyButton text={k.bait.test_command} label="" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PhantomKeyDashboard() {
  const [owner, setOwner] = useState<string | null>(null);
  const [keys, setKeys] = useState<Key[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  const [kind, setKind] = useState("openai");
  const [label, setLabel] = useState("");
  const [webhook, setWebhook] = useState("");
  const [expiry, setExpiry] = useState(EXPIRY[2].seconds);
  const [advanced, setAdvanced] = useState(false);
  const [decoyBase, setDecoyBase] = useState("");

  const [creating, setCreating] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lostKeys, setLostKeys] = useState(0);
  const [showOwner, setShowOwner] = useState(false);
  const [ownerInput, setOwnerInput] = useState("");

  useEffect(() => {
    setOwner(localStorage.getItem(OWNER_STORAGE));
  }, []);

  const headers = useMemo(
    () => (owner ? { "X-RedShrew-Owner": owner } : undefined) as Record<string, string> | undefined,
    [owner],
  );

  const refreshKeys = useCallback(async () => {
    if (!owner) return;
    try {
      const r = await fetch(`${API}/keys?bait=1`, { headers });
      if (!r.ok) return;
      const data = await r.json();
      const list: Key[] = data.keys || [];
      setKeys(list);
      const known: string[] = JSON.parse(localStorage.getItem(KNOWN_STORAGE) || "[]");
      const live = new Set(list.map((k) => k.tracking_id));
      const missing = known.filter((id) => !live.has(id));
      setLostKeys(missing.length);
    } catch {
      /* offline; try again next tick */
    }
  }, [owner, headers]);

  const refreshEvents = useCallback(async () => {
    if (!owner) return;
    try {
      const r = await fetch(`${API}/logs?limit=100`, { headers });
      if (r.ok) setEvents((await r.json()).events || []);
    } catch {
      /* ignore */
    }
  }, [owner, headers]);

  useEffect(() => {
    refreshKeys();
    refreshEvents();
    if (!owner) return;
    const a = setInterval(refreshEvents, 5000);
    const b = setInterval(refreshKeys, 15000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [owner, refreshKeys, refreshEvents]);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { types: [kind], label, ttl_seconds: expiry };
      if (webhook.trim()) body.webhook_url = webhook.trim();
      if (advanced && decoyBase.trim()) body.decoy_base_url = decoyBase.trim();
      const r = await fetch(`${API}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(headers || {}) },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || data.error || `Request failed (${r.status})`);
      if (data.owner_key && data.owner_key !== owner) {
        localStorage.setItem(OWNER_STORAGE, data.owner_key);
        setOwner(data.owner_key);
      }
      const known: string[] = JSON.parse(localStorage.getItem(KNOWN_STORAGE) || "[]");
      const newKeys: Key[] = data.keys || [];
      localStorage.setItem(KNOWN_STORAGE, JSON.stringify([...known, ...newKeys.map((k) => k.tracking_id)]));
      setKeys((prev) => [...newKeys, ...prev]);
      setSelected(newKeys[0]?.tracking_id ?? null);
      setLabel("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  }

  async function sendTest(id: string) {
    setTesting(id);
    try {
      await fetch(`${API}/test/${id}`, { method: "POST", headers });
      await Promise.all([refreshEvents(), refreshKeys()]);
    } finally {
      setTesting(null);
    }
  }

  async function retire(id: string) {
    if (!confirm("Retire this decoy key? Anyone who uses it afterwards will no longer trigger an alert.")) return;
    await fetch(`${API}/keys/${id}`, { method: "DELETE", headers });
    const known: string[] = JSON.parse(localStorage.getItem(KNOWN_STORAGE) || "[]");
    localStorage.setItem(KNOWN_STORAGE, JSON.stringify(known.filter((k) => k !== id)));
    setKeys((prev) => prev.filter((k) => k.tracking_id !== id));
    if (selected === id) setSelected(null);
  }

  function applyOwnerKey() {
    const v = ownerInput.trim();
    if (!/^rsow_[A-Za-z0-9_-]{24,64}$/.test(v)) {
      setError("That doesn't look like a RedShrew view key (it starts with rsow_).");
      return;
    }
    localStorage.setItem(OWNER_STORAGE, v);
    localStorage.setItem(KNOWN_STORAGE, "[]");
    setOwner(v);
    setOwnerInput("");
    setError(null);
  }

  function clearLost() {
    localStorage.setItem(KNOWN_STORAGE, JSON.stringify(keys.map((k) => k.tracking_id)));
    setLostKeys(0);
  }

  const current = keys.find((k) => k.tracking_id === selected) || null;
  const realAlerts = events.filter((e) => !e.test).length;

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="mx-auto max-w-7xl px-5 py-10">
        {/* Heading */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-red-400">PhantomKey</p>
            <h1 className="text-3xl font-extrabold sm:text-4xl">Plant a tripwire</h1>
            <p className="mt-2 max-w-2xl text-neutral-400">
              Pick a bait, copy the file it gives you, and plant it where an intruder would look. If anyone uses the
              key, you see it here within seconds.
            </p>
          </div>
          <div className="flex gap-3 text-center">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] px-5 py-3">
              <div className="text-2xl font-bold">{keys.length}</div>
              <div className="text-xs text-neutral-500">active tripwires</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] px-5 py-3">
              <div className={`text-2xl font-bold ${realAlerts ? "text-red-400" : ""}`}>{realAlerts}</div>
              <div className="text-xs text-neutral-500">real alerts</div>
            </div>
          </div>
        </div>

        <div className="mb-8 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-100/90">
          <AlertTriangle size={17} className="mt-0.5 flex-shrink-0 text-amber-400" />
          <p>
            Free beta. Keys and alerts are kept in memory, so a service restart can wipe them and planted keys would
            stop alerting. If your tripwires disappear, create new bait and replace what you planted.
          </p>
        </div>

        {lostKeys > 0 && (
          <div className="mb-8 flex flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/[0.08] px-4 py-3 text-sm text-red-100">
            <AlertTriangle size={17} className="flex-shrink-0 text-red-400" />
            <p className="flex-1">
              {lostKeys} key{lostKeys > 1 ? "s" : ""} you created from this browser no longer exist on the server,
              most likely after a restart. Anything you planted with {lostKeys > 1 ? "them" : "it"} won&apos;t alert.
              Create new bait to replace {lostKeys > 1 ? "them" : "it"}.
            </p>
            <button onClick={clearLost} className="rounded-md border border-red-400/40 px-3 py-1 text-xs hover:bg-red-500/20">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
          {/* Create */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
            <h2 className="mb-1 text-lg font-semibold">1. Choose your bait</h2>
            <p className="mb-5 text-sm text-neutral-500">Each one comes as a file where the key sits next to a decoy URL that reports back here.</p>
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {TYPES.map(({ id, name, icon: Icon, blurb }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setKind(id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    kind === id
                      ? "border-red-500/70 bg-red-500/[0.08]"
                      : "border-white/10 hover:border-white/25 bg-black/30"
                  }`}
                >
                  <Icon size={18} className={kind === id ? "text-red-400" : "text-neutral-400"} />
                  <div className="mt-2 text-sm font-semibold">{name}</div>
                  <div className="mt-1 text-xs leading-snug text-neutral-500">{blurb}</div>
                </button>
              ))}
            </div>

            <label className="mb-1.5 block text-sm font-medium">Where will you plant it? <span className="text-neutral-500 font-normal">(just for you)</span></label>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={80}
              placeholder="e.g. old-billing repo .env"
              className="mb-4 w-full rounded-lg border border-white/10 bg-black px-3 py-2 text-sm placeholder:text-neutral-600 focus:border-red-500/60 focus:outline-none"
            />

            <label className="mb-1.5 block text-sm font-medium">Alert webhook <span className="text-neutral-500 font-normal">(optional)</span></label>
            <input
              value={webhook}
              onChange={(e) => setWebhook(e.target.value)}
              placeholder="https://hooks.slack.com/services/… or a Discord or any https webhook"
              className="mb-1.5 w-full rounded-lg border border-white/10 bg-black px-3 py-2 text-sm placeholder:text-neutral-600 focus:border-red-500/60 focus:outline-none"
            />
            <p className="mb-4 text-xs text-neutral-500">
              Slack and Discord get a readable message; anything else gets JSON. Without a webhook, alerts only show on this page.
            </p>

            <div className="mb-4 flex flex-wrap items-center gap-3">
              <label className="text-sm font-medium">Expires after</label>
              <select
                value={expiry}
                onChange={(e) => setExpiry(Number(e.target.value))}
                className="rounded-lg border border-white/10 bg-black px-3 py-1.5 text-sm focus:outline-none"
              >
                {EXPIRY.map((x) => (
                  <option key={x.seconds} value={x.seconds}>
                    {x.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setAdvanced((v) => !v)}
                className="ml-auto text-xs text-neutral-500 hover:text-neutral-300"
              >
                {advanced ? "Hide" : "Show"} advanced
              </button>
            </div>

            {advanced && (
              <div className="mb-4 rounded-lg border border-white/10 bg-black/40 p-3">
                <label className="mb-1.5 block text-sm font-medium">Decoy base URL</label>
                <input
                  value={decoyBase}
                  onChange={(e) => setDecoyBase(e.target.value)}
                  placeholder="https://www.redshrew.com"
                  className="mb-1.5 w-full rounded-lg border border-white/10 bg-black px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none"
                />
                <p className="text-xs leading-relaxed text-neutral-500">
                  By default the bait points at redshrew.com, which a careful attacker might recognise. If you run a
                  reverse proxy on a domain you own that forwards requests (and the original client IP) to
                  www.redshrew.com, put its address here.
                </p>
              </div>
            )}

            {error && <p className="mb-3 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

            <button
              onClick={create}
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-500 disabled:opacity-60 transition-colors"
            >
              {creating && <Loader2 size={16} className="animate-spin" />}
              Generate bait
            </button>
          </section>

          {/* Result / selected */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
            <h2 className="mb-1 text-lg font-semibold">2. Plant it</h2>
            {current ? (
              <>
                <p className="mb-5 text-sm text-neutral-500">
                  {current.type_label}
                  {current.label ? ` · ${current.label}` : ""} · decoy URL{" "}
                  <span className="font-mono text-neutral-400">{current.decoy_url}</span>
                </p>
                <BaitView k={current} onTest={() => sendTest(current.tracking_id)} testing={testing === current.tracking_id} />
              </>
            ) : (
              <div className="flex h-[85%] min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-8 text-center">
                <KeyRound className="mb-3 text-neutral-600" />
                <p className="text-sm text-neutral-400">Generate bait, or pick one of your tripwires below, and the file to plant shows up here.</p>
              </div>
            )}
          </section>
        </div>

        {/* Alerts */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <BellRing size={18} className="text-red-400" /> 3. Alerts
            </h2>
            <span className="text-xs text-neutral-500">Checks every 5 seconds</span>
          </div>
          {events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-neutral-500">
              No alerts yet. Send a test alert to see what one looks like.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {events.map((e) => (
                <li
                  key={e.id}
                  className={`rounded-xl border px-4 py-3 ${
                    e.test ? "border-white/10 bg-black/30" : "border-red-500/40 bg-red-500/[0.06]"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        e.test ? "bg-white/10 text-neutral-300" : "bg-red-600 text-white"
                      }`}
                    >
                      {e.test ? "Test" : "Tripped"}
                    </span>
                    <span className="font-semibold">{e.label || e.type_label}</span>
                    <span className="font-mono text-xs text-neutral-500">{e.token_prefix}</span>
                    <span className="ml-auto text-xs text-neutral-500" title={new Date(e.ts * 1000).toLocaleString()}>
                      {timeAgo(e.ts)}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-x-6 gap-y-1 text-sm text-neutral-400 sm:grid-cols-2 lg:grid-cols-4">
                    <span>
                      <span className="text-neutral-600">From </span>
                      <span className="font-mono text-neutral-200">{e.ip || "unknown"}</span>
                      {(e.city || e.country) && (
                        <span className="text-neutral-500"> · {[e.city, e.country].filter(Boolean).join(", ")}</span>
                      )}
                    </span>
                    <span className="truncate" title={e.user_agent}>
                      <span className="text-neutral-600">Tool </span>
                      <span className="text-neutral-200">{e.user_agent || "unknown"}</span>
                    </span>
                    <span className="truncate font-mono text-xs leading-5" title={`${e.method} ${e.path}`}>
                      {e.method} {e.path}
                    </span>
                    <span className="text-xs leading-5">
                      {e.webhook ? (
                        <span className={e.webhook === "sent" ? "text-green-400" : "text-amber-400"}>Webhook {e.webhook}</span>
                      ) : (
                        <span className="text-neutral-600">No webhook</span>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tripwires */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6">
          <h2 className="mb-4 text-lg font-semibold">Your tripwires</h2>
          {keys.length === 0 ? (
            <p className="text-sm text-neutral-500">None yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-neutral-500">
                    <th className="pb-2 pr-4 font-medium">Bait</th>
                    <th className="pb-2 pr-4 font-medium">Planted at</th>
                    <th className="pb-2 pr-4 font-medium">Alerts</th>
                    <th className="pb-2 pr-4 font-medium">Expires</th>
                    <th className="pb-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {keys.map((k) => (
                    <tr key={k.tracking_id} className={selected === k.tracking_id ? "bg-white/[0.03]" : ""}>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium">{k.type_label}</div>
                        <div className="font-mono text-xs text-neutral-500">{k.token_prefix}</div>
                      </td>
                      <td className="py-2.5 pr-4 text-neutral-300">{k.label || <span className="text-neutral-600">no note</span>}</td>
                      <td className="py-2.5 pr-4">
                        <span className={k.alerts ? "font-semibold text-red-400" : "text-neutral-400"}>{k.alerts}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-neutral-400">
                        {k.expires_at ? new Date(k.expires_at * 1000).toLocaleDateString() : "never"}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => setSelected(k.tracking_id)}
                          className="mr-2 rounded-md border border-white/10 px-2.5 py-1 text-xs hover:border-white/30"
                        >
                          Show bait
                        </button>
                        <button
                          onClick={() => sendTest(k.tracking_id)}
                          className="mr-2 rounded-md border border-white/10 px-2.5 py-1 text-xs hover:border-white/30"
                        >
                          Test
                        </button>
                        <button
                          onClick={() => retire(k.tracking_id)}
                          className="rounded-md border border-white/10 p-1 text-neutral-400 hover:border-red-500/50 hover:text-red-400"
                          aria-label="Retire key"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* View key */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6">
          <h2 className="mb-1 text-lg font-semibold">Your private view key</h2>
          <p className="mb-4 max-w-3xl text-sm text-neutral-500">
            There are no accounts. This key, saved in this browser, is what lets you see your tripwires and alerts.
            Save it somewhere safe to check alerts from another device, or to use the API.
          </p>
          {owner ? (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-white/10 bg-black px-3 py-1.5 font-mono text-xs text-neutral-300">
                {showOwner ? owner : owner.slice(0, 9) + "•".repeat(18)}
              </code>
              <button
                onClick={() => setShowOwner((v) => !v)}
                className="rounded-md border border-white/10 p-1.5 text-neutral-400 hover:text-white"
                aria-label={showOwner ? "Hide view key" : "Show view key"}
              >
                {showOwner ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <CopyButton text={owner} />
            </div>
          ) : (
            <p className="mb-4 text-sm text-neutral-400">You&apos;ll get one when you generate your first bait.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              placeholder="Paste a view key from another browser (rsow_…)"
              className="min-w-64 flex-1 rounded-lg border border-white/10 bg-black px-3 py-2 text-sm placeholder:text-neutral-600 focus:outline-none"
            />
            <button onClick={applyOwnerKey} className="rounded-lg border border-white/15 px-4 py-2 text-sm hover:border-white/40">
              Use this key
            </button>
          </div>
          <p className="mt-4 text-xs text-neutral-600">
            Want to script it? See the <Link href="/platforms" className="underline hover:text-neutral-300">API</Link>.
          </p>
        </section>
      </div>
    </main>
  );
}
