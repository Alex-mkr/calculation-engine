"use client";

// Root layout — purely client-side. We do NOT export `metadata` from here
// because metadata is a server-side feature in Next 16 and this app runs as a
// SPA (see CLAUDE.md §3). The page title is set in a useEffect below to keep
// the document.title sensible without crossing the server boundary.

import { useEffect } from "react";

import "./globals.css";
import { CompanyBanner } from "@/components/company/CompanyBanner";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.title = "Calculation Engine — authoring";
  }, []);

  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col bg-zinc-50 text-zinc-900 antialiased">
        <CompanyBanner />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
