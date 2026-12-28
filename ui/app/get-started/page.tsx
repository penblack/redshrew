import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "Get started – RedShrew",
  description: "Create a free PhantomKey decoy key and get alerted when someone uses it.",
};

const steps = [
  {
    title: "Generate a decoy key",
    body: (
      <>
        Open the <Link href="/dashboard" className="text-red-300 underline underline-offset-4 hover:text-red-200">PhantomKey dashboard</Link>,
        pick a format (AWS, GitHub, Stripe or a generic internal API key), and add an optional webhook URL for alerts.
      </>
    ),
  },
  {
    title: "Plant it with its decoy endpoint",
    body: (
      <>
        Put the key somewhere an intruder would look, such as a <code className="text-neutral-200">.env</code> file,
        a CI secret or an agent config, next to <code className="text-neutral-200">https://www.redshrew.com/api/v1/verify</code> as
        the URL it appears to unlock.
      </>
    ),
  },
  {
    title: "Watch for the alert",
    body: (
      <>
        Anyone who tries the key gets a normal 401. The attempt shows on the dashboard with IP, user agent and time,
        and is posted to your webhook if you set one.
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
          During the beta, keys and logs are kept in memory and can reset when the service restarts.
          Use PhantomKey as an extra tripwire alongside your other monitoring.
        </div>

        <div className="flex flex-wrap gap-4">
          <Link href="/dashboard" className="bg-red-600 hover:bg-red-500 px-7 py-3 rounded-md font-semibold transition-colors">
            Open the dashboard
          </Link>
          <Link href="/platforms" className="border border-white/25 hover:border-red-500 px-7 py-3 rounded-md font-semibold transition-colors">
            Use the API
          </Link>
        </div>
      </section>
      <Footer />
    </main>
  );
}
