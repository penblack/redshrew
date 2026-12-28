import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "Get started – RedShrew",
  description: "Create a free PhantomKey decoy key and get alerted when someone uses it.",
};

const steps = [
  {
    title: "Pick your bait",
    body: (
      <>
        Open the <Link href="/dashboard" className="text-red-300 underline underline-offset-4 hover:text-red-200">PhantomKey dashboard</Link> and
        choose OpenAI, Anthropic, AWS, GitHub, Stripe or an internal API key. Add a note on where you&apos;ll plant it, and a Slack,
        Discord or other webhook if you want alerts pushed to you.
      </>
    ),
  },
  {
    title: "Plant the whole file",
    body: (
      <>
        Copy or download the file it gives you, such as a <code className="text-neutral-200">.env</code> or an AWS profile, and put it
        where an intruder would look: an old repo, a server, CI secrets or an AI agent&apos;s config. Keep the URL line with the key:
        that is what sends the key back to RedShrew.
      </>
    ),
  },
  {
    title: "Send a test alert",
    body: (
      <>
        Press <strong className="text-neutral-200">Send a test alert</strong> to see what an alert looks like and check your webhook. From then
        on, anyone who uses the key gets the normal &quot;invalid key&quot; error, and you get their IP, location and tool.
      </>
    ),
  },
];

export default function GetStartedPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <section className="max-w-3xl mx-auto px-6 pt-24 pb-20">
        <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">Get started</p>
        <h1 className="text-4xl sm:text-5xl font-extrabold mb-5">Your first tripwire, in about a minute</h1>
        <p className="text-lg text-neutral-400 mb-12">
          PhantomKey is free during the beta and needs no account.
        </p>

        <ol className="space-y-6 mb-14">
          {steps.map(({ title, body }, i) => (
            <li key={title} className="flex gap-5 rounded-xl border border-white/10 bg-white/[0.02] p-6">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-red-600 font-bold">
                {i + 1}
              </span>
              <div>
                <h2 className="text-lg font-semibold mb-1">{title}</h2>
                <p className="text-sm text-neutral-400 leading-relaxed">{body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.05] p-5 text-sm text-neutral-300 mb-12">
          Planted keys and webhook alerts keep working through server restarts. During the beta the dashboard&apos;s
          alert history can miss an alert, so set a webhook, and use PhantomKey alongside your other monitoring.
        </div>

        <div className="flex flex-wrap gap-4">
          <Link href="/dashboard" className="bg-red-600 hover:bg-red-500 px-7 py-3 rounded-md font-semibold transition-colors">
            Open the dashboard
          </Link>
          <Link href="/docs" className="border border-white/25 hover:border-red-500 px-7 py-3 rounded-md font-semibold transition-colors">
            Read the guide
          </Link>
        </div>
      </section>
      <Footer />
    </main>
  );
}
