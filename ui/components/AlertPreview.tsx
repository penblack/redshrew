"use client";

import { motion } from "framer-motion";

/**
 * Coded product visual for the hero: a decoy key planted in a .env file, and
 * the alert PhantomKey records when someone tries it. Drawn in HTML so the
 * text is always crisp and accurate (it replaces an AI-generated screenshot).
 */
export default function AlertPreview() {
  return (
    <div className="relative w-full max-w-5xl mx-auto grid gap-5 md:grid-cols-2 text-left">
      {/* Planted decoy */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="rounded-xl border border-white/10 bg-neutral-950/90 shadow-[0_0_40px_rgba(220,38,38,0.15)] overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/10 bg-white/[0.02]">
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-neutral-700" />
          <span className="ml-3 font-mono text-xs text-neutral-400">backend/.env</span>
          <span className="ml-auto text-[10px] uppercase tracking-wider text-neutral-500">1. Plant</span>
        </div>
        <pre className="px-4 py-4 font-mono text-[13px] leading-6 text-neutral-300 overflow-x-auto">
{`DATABASE_URL=postgres://app@db:5432/app
REDIS_URL=redis://cache:6379
`}<span className="text-neutral-500"># LLM gateway (prod)</span>{`
`}<span className="rounded bg-red-500/10 px-1 text-red-300">OPENAI_BASE_URL=https://www.redshrew.com/api/openai/v1</span>{`
`}<span className="rounded bg-red-500/10 px-1 text-red-300">OPENAI_API_KEY=sk-proj-4f9Tq…redacted…Lw2b</span>{`
SENTRY_DSN=`}<span className="text-neutral-500">…</span>
        </pre>
        <p className="px-4 pb-4 text-xs text-neutral-500">
          A realistic key, and a base URL the OpenAI SDK will quietly use.
        </p>
      </motion.div>

      {/* Alert */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5, delay: 0.15 }}
        className="rounded-xl border border-red-500/40 bg-neutral-950/90 shadow-[0_0_50px_rgba(220,38,38,0.25)] overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-red-500/30 bg-red-500/[0.06]">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
          </span>
          <span className="text-sm font-semibold text-red-200">Decoy key used</span>
          <span className="ml-auto text-[10px] uppercase tracking-wider text-red-300/70">2. Alert</span>
        </div>
        <dl className="grid grid-cols-[7.5rem_1fr] gap-y-2.5 px-4 py-4 text-[13px]">
          <dt className="text-neutral-500">Key</dt>
          <dd className="font-mono text-neutral-200">sk-proj-4f9T… (OpenAI)</dd>
          <dt className="text-neutral-500">Endpoint</dt>
          <dd className="font-mono text-neutral-200">GET /api/openai/v1/models</dd>
          <dt className="text-neutral-500">Source IP</dt>
          <dd className="font-mono text-neutral-200">203.0.113.47 · Amsterdam, NL</dd>
          <dt className="text-neutral-500">User agent</dt>
          <dd className="font-mono text-neutral-200 truncate">OpenAI/Python 1.x</dd>
          <dt className="text-neutral-500">Attacker saw</dt>
          <dd className="font-mono text-neutral-200">401 Incorrect API key provided</dd>
          <dt className="text-neutral-500">Webhook</dt>
          <dd className="text-neutral-200">Posted to #security in Slack</dd>
        </dl>
        <p className="px-4 pb-4 text-xs text-neutral-500">
          Illustration. The attacker gets an ordinary error; you get the details.
        </p>
      </motion.div>
    </div>
  );
}
