"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";

const GITHUB_URL = "https://github.com/penblack/redshrew";

const NAV = [
  { href: "/dashboard", label: "PhantomKey" },
  { href: "/demo", label: "Live demo" },
  { href: "/playbook", label: "Playbook" },
  { href: "/docs", label: "Docs" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
];

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleMobileMenu = () => setMobileOpen((v) => !v);

  // Plain text nav link — color shift on hover, no pill background (matches Sentry proportions)
  const navLink =
    "text-sm text-neutral-300 hover:text-white transition-colors px-3 py-1.5 whitespace-nowrap";

  return (
    <header className="sticky top-0 z-50 w-full bg-black/75 backdrop-blur-md border-b border-white/[0.08]">
      {/* Single constrained row — mirrors Sentry's max-w-7xl centered bar */}
      <div className="mx-auto max-w-7xl px-6 h-16 flex items-center justify-between gap-8">

        {/* ── LEFT: Logo + Brand ──────────────────────────────────── */}
        <Link
          href="/"
          className="flex items-center gap-2.5 flex-shrink-0 hover:opacity-90 transition-opacity"
        >
          <Image
            src="/rat-circle-logo-red-512x512.png"
            alt="RedShrew Logo"
            width={512}
            height={512}
            className="h-12 w-auto"
            priority
          />
          <span className="text-xl font-extrabold text-red-600 tracking-widest leading-none select-none">
            REDSHREW
          </span>
        </Link>

        {/* ── CENTER: Primary nav ─────────────────────────────────── */}
        <nav className="hidden md:flex items-center gap-0.5 flex-1 justify-center" aria-label="Primary">
          {NAV.map(({ href, label }) => (
            <Link key={href} href={href} className={navLink}>{label}</Link>
          ))}
        </nav>

        {/* ── RIGHT: GitHub + primary action ──────────────────────── */}
        <div className="hidden md:flex items-center gap-3 flex-shrink-0">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-md text-sm font-medium text-neutral-200
              border border-neutral-700 hover:border-neutral-400 hover:text-white
              transition-colors whitespace-nowrap"
          >
            GitHub
          </a>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-md text-sm font-semibold text-white
              bg-red-600 hover:bg-red-500 transition-colors whitespace-nowrap"
          >
            Generate a key
          </Link>
        </div>

        {/* ── Hamburger (mobile only) ─────────────────────────────── */}
        <button
          className="md:hidden text-neutral-300 hover:text-white transition-colors"
          onClick={toggleMobileMenu}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* ── Mobile overlay ──────────────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.6 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black z-40"
            onClick={toggleMobileMenu}
          />
        )}
      </AnimatePresence>

      {/* ── Mobile slide-in panel ───────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="fixed top-0 right-0 h-full w-4/5 max-w-sm
              bg-neutral-950 border-l border-white/10
              flex flex-col p-6 gap-4 z-50 overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Menu
              </span>
              <button
                onClick={toggleMobileMenu}
                className="text-neutral-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {NAV.map(({ href, label }) => (
              <Link key={href} href={href} onClick={toggleMobileMenu} className="text-base text-neutral-200 hover:text-white transition-colors">{label}</Link>
            ))}

            <hr className="border-white/10 my-1" />

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-base text-neutral-200 hover:text-white transition-colors"
            >
              GitHub
            </a>
            <Link
              href="/dashboard"
              onClick={toggleMobileMenu}
              className="w-full text-center px-4 py-2.5 rounded-md text-sm font-semibold
                text-white bg-red-600 hover:bg-red-500 transition-colors"
            >
              Generate a key
            </Link>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
