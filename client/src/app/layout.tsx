"use client";

// Root layout — purely client-rendered. The shell renders `null` during SSR
// and on the first client paint, then swaps to the real chrome after the
// `mounted` flag flips in `useEffect`. This guarantees the SSR and CSR
// markup are identical (both render the empty shell) so no hydration
// mismatch is possible — see CLAUDE.md §3 ("Next.js is used as a SPA
// framework") and client/AGENTS.md.

import Link from "next/link";
import { useEffect, useState } from "react";

import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.title = "Calculation Engine — authoring";
  }, []);

  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body
        className="flex min-h-full flex-col bg-zinc-50 text-zinc-900 antialiased"
        suppressHydrationWarning
      >
        {mounted ? (
          <>
            <nav
              data-testid="app-nav"
              className="border-b border-zinc-200 bg-white px-4 py-2 text-sm"
            >
              <div className="mx-auto flex max-w-5xl gap-6">
                <Link
                  href="/"
                  data-testid="nav-rules"
                  className="font-medium text-zinc-700 hover:text-zinc-900"
                >
                  Rules
                </Link>
                <Link
                  href="/variables"
                  data-testid="nav-variables"
                  className="font-medium text-zinc-700 hover:text-zinc-900"
                >
                  Variables
                </Link>
                <Link
                  href="/case-types"
                  data-testid="nav-case-types"
                  className="font-medium text-zinc-700 hover:text-zinc-900"
                >
                  Case Types
                </Link>
              </div>
            </nav>
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
          </>
        ) : null}
      </body>
    </html>
  );
}
