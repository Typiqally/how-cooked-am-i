import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "How Cooked Am I? 🔥 The AI job roast",
  description:
    "A 45-second quiz on how replaceable your job is by AI. Get a score, a roast and a way to uncook yourself, then see how cooked you are next to everyone else, live.",
  openGraph: {
    title: "How Cooked Am I? 🔥",
    description: "The Class of 2026 is cooked. Are you? 45 seconds, one roast, one live leaderboard.",
  },
};

export const viewport: Viewport = {
  themeColor: "#160f0c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
