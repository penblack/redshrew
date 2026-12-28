"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import Footer from "@/components/Footer";
import DecryptedText from "@/components/DecryptedText";
import AlertPreview from "@/components/AlertPreview";
import { KeyRound, FileCode2, BellRing, Copy, Check } from "lucide-react";

const API = "https://www.redshrew.com/api";

const createCmd = `curl -s -X POST ${API}/phantomkey/start \\
  -H "Content-Type: application/json" \\
  -d '{"fake_skeletons": ["stripe"], "ttl_seconds": 604800,
       "webhook_url": "https://your-server.example/hooks/redshrew"}'`;

const triggerCmd = `# What an attacker would do with the key they found
curl -s ${API}/v1/verify -H "Authorization: Bearer <decoy key>"
# -> 401 {"error": "Unauthorized", "message": "Invalid or expired API key."}`;

const steps = [
  {
    icon: KeyRound,
    title: "Generate a decoy",
    body: "Pick a format: AWS, GitHub, Stripe or a generic internal API key. Each one matches the real format character for character.",
  },
  {
    icon: FileCode2,
    title: "Plant it where intruders look",
    body: "Drop it into a .env file, a CI secret, an old repo or an AI agent's config, next to the decoy endpoint it appears to unlock.",
  },
  {
    icon: BellRing,
    title: "Get told when it's used",
    body: "Anyone who tries the key gets an ordinary 401. You get their IP, user agent and time, on the dashboard and at your webhook.",
  },
];

const plantIdeas = [
  { where: ".env and config files", why: "The first thing anyone with shell access greps for." },
  { where: "CI/CD secrets", why: "A stolen pipeline token often leads straight to the secrets store." },
  { where: "AI agent and MCP configs", why: "A hijacked or curious agent that reaches for it reveals itself." },
  { where: "Old repos and wikis", why: "Leaked or scraped code gets scanned for keys within minutes." },
];

const posts = [
  { title: "Launching PhantomKey: The Credential Trap Engine", slug: "phantomkey" },
  { title: "Why Deception is the Future of Threat Intel", slug: "deception-future" },
  { title: "Deploying HoneyPitch APIs in the Wild", slug: "honeypitch" },
  { title: "Why RedShrew? The Power of Being Underestimated", slug: "why-redshrew" },
];

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-white/10 bg-neutral-950 overflow-hidden text-left">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
        <span className="text-xs text-neutral-400">{label}</span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="px-4 py-4 font-mono text-[13px] leading-6 text-neutral-200 overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function Home() {
  return (
    <main className="relative bg-black text-white overflow-x-hidden font-sans">
      {/* Red glow */}
      <motion.div
        initial={{ opacity: 0.55, scale: 1 }}
        animate={{ opacity: [0.55, 0.65, 0.55], scale: [1, 1.04, 1] }}
        transition={{ duration: 8, repeat: Infinity }}
        className="absolute top-[8%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[140vw] h-[120vh] z-0 pointer-events-none"
        aria-hidden="true"
      >
        <div className="w-full h-full bg-[radial-gradient(ellipse_at_center,_rgba(220,0,0,0.45)_0%,_transparent_62%)] blur-2xl" />
      </motion.div>

      {/* Grid overlay */}
      <svg
        className="absolute inset-x-0 top-0 h-[110vh] w-full z-0 pointer-events-none"
        viewBox="0 0 800 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id="hero-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="red" strokeWidth="1" />
          </pattern>
          <linearGradient id="hero-fadeMask" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="25%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="hero-fade">
            <rect width="100%" height="100%" fill="url(#hero-fadeMask)" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="url(#hero-grid)" mask="url(#hero-fade)" opacity="0.1" />
      </svg>

      {/* Hero */}
      <section className="relative z-10 flex flex-col items-center px-6 sm:px-12 text-center pt-20 sm:pt-28 pb-24">
        <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs font-medium text-red-200">
          <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
          PhantomKey is free during the beta
        </span>

        <h1 className="text-[3rem] sm:text-[4.25rem] lg:text-[5rem] font-extrabold leading-[1.05] tracking-tight mb-6 drop-shadow-[0_0_30px_rgba(255,0,0,0.5)]">
          <DecryptedText
            text="Deception is Defense."
            speed={80}
            maxIterations={25}
            animateOn="view"
            revealDirection="end"
            className="text-white"
            encryptedClassName="text-white/60"
          />
        </h1>

        <p className="text-lg sm:text-xl text-neutral-300 max-w-2xl mb-10 leading-relaxed">
          Decoy API keys that look exactly like the real thing. Plant them where intruders
          look, and know the moment someone tries one.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 mb-20">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center bg-white text-black px-7 py-3.5 rounded-md text-base font-semibold shadow-md transition-colors hover:bg-red-600 hover:text-white"
          >
            Generate a decoy key
          </Link>
          <Link
            href="#how-it-works"
            className="inline-flex items-center justify-center border border-white/25 text-white hover:border-red-500 hover:bg-red-500/10 transition-colors px-7 py-3.5 rounded-md text-base font-semibold"
          >
            How it works
          </Link>
        </div>

        <AlertPreview />
      </section>

      {/* How it works */}
      <section id="how-it-works" className="relative z-10 w-full py-28 bg-gradient-to-b from-black via-[#120404] to-black scroll-mt-16">
        <div className="max-w-6xl mx-auto px-6">
          <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold text-center mb-3">How it works</p>
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-16">Three steps, no agents to install</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="rounded-xl border border-white/10 bg-white/[0.02] p-6"
              >
                <div className="flex items-center gap-3 mb-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500/10 text-red-400">
                    <Icon size={20} />
                  </span>
                  <span className="text-sm font-mono text-neutral-500">0{i + 1}</span>
                </div>
                <h3 className="text-lg font-semibold mb-2">{title}</h3>
                <p className="text-sm text-neutral-400 leading-relaxed">{body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Where to plant */}
      <section className="relative z-10 w-full py-24 bg-black">
        <div className="max-w-6xl mx-auto px-6 grid gap-12 md:grid-cols-[1fr_1.3fr] items-start">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">Why decoys</p>
            <h2 className="text-3xl font-bold mb-5">An alert you can trust</h2>
            <p className="text-neutral-400 leading-relaxed">
              Nobody should ever touch a decoy key, so when one is used it means something:
              a leaked repo, a compromised laptop, a stolen pipeline token, or an AI agent
              going where it shouldn&apos;t. No tuning and no noisy rules.
            </p>
          </div>
          <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
            {plantIdeas.map(({ where, why }) => (
              <li key={where} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-6 px-5 py-4">
                <span className="font-semibold text-white sm:w-56 flex-shrink-0">{where}</span>
                <span className="text-sm text-neutral-400">{why}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Try it */}
      <section className="relative z-10 w-full py-28 bg-gradient-to-b from-black via-neutral-950 to-[#1a0505]">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">Try it from a terminal</p>
          <h2 className="text-3xl sm:text-4xl font-bold mb-5">It&apos;s just an HTTP API</h2>
          <p className="text-neutral-400 mb-10">
            Create keys from the <Link href="/dashboard" className="text-red-300 hover:text-red-200 underline underline-offset-4">dashboard</Link> or
            with one request. Add a webhook to get each alert pushed to you.
          </p>
          <div className="flex flex-col gap-5">
            <CodeBlock label="Create a decoy key" code={createCmd} />
            <CodeBlock label="What happens when someone uses it" code={triggerCmd} />
          </div>
        </div>
      </section>

      {/* Status */}
      <section className="relative z-10 w-full py-20 bg-[#1a0505]">
        <div className="max-w-4xl mx-auto px-6">
          <div className="rounded-2xl border border-red-500/20 bg-black/40 p-8 grid gap-6 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold text-white mb-1">PhantomKey</p>
              <p className="text-sm text-green-400">Live, free beta</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white mb-1">HoneyPitch decoy files</p>
              <p className="text-sm text-neutral-400">In development</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white mb-1">Observer analytics</p>
              <p className="text-sm text-neutral-400">In development</p>
            </div>
            <p className="md:col-span-3 text-xs text-neutral-500 leading-relaxed">
              RedShrew is an early, independent project. During the beta, keys and logs are held in
              memory and can reset, so treat PhantomKey as an extra tripwire, not your only alarm.
            </p>
          </div>
        </div>
      </section>

      {/* Blog */}
      <section className="relative z-10 w-full py-24 bg-black">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-end justify-between mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold">From the blog</h2>
            <Link href="/blog" className="text-sm text-red-300 hover:text-red-200">All posts →</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {posts.map(({ title, slug }) => (
              <Link
                key={slug}
                href={`/blog/${slug}`}
                className="group rounded-xl border border-white/10 bg-white/[0.02] p-5 hover:border-red-500/50 hover:bg-red-500/[0.04] transition-colors"
              >
                <p className="font-semibold leading-snug group-hover:text-white text-neutral-100">{title}</p>
                <p className="mt-4 text-xs text-red-300">Read →</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative z-10 w-full py-28 bg-black border-t border-white/[0.06]">
        <div className="max-w-2xl mx-auto px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold mb-4">Set your first tripwire in a minute</h2>
          <p className="text-neutral-400 mb-8">Free, no account needed.</p>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center bg-red-600 hover:bg-red-500 text-white font-semibold px-8 py-3.5 rounded-md transition-colors"
          >
            Generate a decoy key
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}
