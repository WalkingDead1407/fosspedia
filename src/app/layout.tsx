import type { Metadata } from "next";

import { SiteHeader } from "@/components/SiteHeader";

import "./globals.css";

export const metadata: Metadata = {
  title: "FossPedia Quiz — Live Quizzes & Leaderboards",
  description:
    "Run scheduled live quizzes, take part during the window, and see results and leaderboards afterwards.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-slate-500">
            FossPedia Quiz · Scheduled live quizzes with per-question results and leaderboards.
          </div>
        </footer>
      </body>
    </html>
  );
}
