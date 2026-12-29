// app/layout.tsx
import "./globals.css";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Header from "@/components/Header";

const inter = Inter({ subsets: ["latin"] });

const DESCRIPTION = "Free decoy API keys that alert you the moment someone tries one.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.redshrew.com"),
  title: "RedShrew – Deception is Defense",
  description: DESCRIPTION,
  // "./" resolves to each page's own path, so every page points Google at its www URL.
  alternates: { canonical: "./" },
  openGraph: {
    title: "RedShrew – Deception is Defense",
    description: DESCRIPTION,
    url: "./",
    siteName: "RedShrew",
    type: "website",
    images: ["/preview.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "RedShrew – Deception is Defense",
    description: DESCRIPTION,
    images: ["/preview.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-black text-white">
      <body className={`${inter.className} antialiased font-sans`}>
        <Header />
        <main>{children}</main>
      </body>
    </html>
  );
}
