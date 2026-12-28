import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "Security – RedShrew",
  description: "How RedShrew runs, what PhantomKey records, and how to report a vulnerability.",
};

const sections = [
  {
    title: "Where RedShrew runs",
    body: [
      "The site and the PhantomKey API run on Vercel. The source code is public on GitHub, so you can read exactly what the service does.",
      "RedShrew is an early, independent project. It does not hold SOC 2, ISO 27001 or other compliance certifications.",
    ],
  },
  {
    title: "What PhantomKey records",
    body: [
      "When you create a decoy key, the service stores its type, the key itself, its expiry, its use limit and the webhook URL you supplied.",
      "When someone uses a decoy key, the service records the time, the source IP address, the user agent, a few request headers (Referer, Origin, Cloudflare and proxy IP headers) and the first eight characters of the key.",
      "There are no user accounts, and RedShrew does not ask for or store your real credentials. Never paste a real secret into PhantomKey.",
    ],
  },
  {
    title: "How long data is kept",
    body: [
      "During the beta, keys and events are held in memory only. They are lost when the service restarts, and a key stops working when it expires or reaches its use limit.",
    ],
  },
  {
    title: "Webhooks",
    body: [
      "If you add a webhook URL, each alert is sent to it as a JSON POST. Treat the payload as untrusted input, since the user agent and headers come from whoever used the key.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <section className="max-w-3xl mx-auto px-6 pt-24 pb-20">
        <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold mb-3">Security</p>
        <h1 className="text-4xl sm:text-5xl font-extrabold mb-12">Security and data handling</h1>

        <div className="space-y-10">
          {sections.map(({ title, body }) => (
            <div key={title}>
              <h2 className="text-xl font-semibold mb-3">{title}</h2>
              <div className="space-y-3">
                {body.map((p) => (
                  <p key={p} className="text-neutral-400 leading-relaxed">{p}</p>
                ))}
              </div>
            </div>
          ))}

          <div>
            <h2 className="text-xl font-semibold mb-3">Reporting a vulnerability</h2>
            <p className="text-neutral-400 leading-relaxed">
              Please open a private security advisory on the{" "}
              <a href="https://github.com/penblack/redshrew/security" className="text-red-300 underline underline-offset-4 hover:text-red-200">
                RedShrew GitHub repository
              </a>
              , or use the <Link href="/contact" className="text-red-300 underline underline-offset-4 hover:text-red-200">contact page</Link>.
              Please do not run disruptive tests against the live service.
            </p>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
