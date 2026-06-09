"use client";

// Root layout — pure client-side SPA (CLAUDE.md §3 / AGENTS.md).
//
// Loading the Mekari Pixel DS:
//   1. The token CSS files are linked via <link> tags in <head>. The
//      @next/next/no-css-tags rule fires for these; they are suppressed below
//      because (a) this layout is "use client" so next/font is not applicable,
//      and (b) the Pixel DS is a vendored external bundle — not a project CSS
//      import — so the normal CSS Module / global import path does not apply.
//
//   2. React and ReactDOM are exposed on `window` via a useEffect so the Pixel
//      DS UMD bundle can resolve its peer dependencies.
//
//   3. The DS bundle loads via <Script strategy="afterInteractive">.
//      afterInteractive fires after Next.js hydration, so window.React is
//      already defined when the bundle executes.
//      See: client/node_modules/next/dist/docs/.../script.md
//
//   4. Components guard with usePixelReady() from @/ds, which polls until
//      window.MekariPixelDesignSystem_513218 is defined.
//
// No `metadata` export — "use client" layouts cannot export metadata (AGENTS.md).
// Document title is set via useEffect instead.

import Script from "next/script";
import React, { useEffect } from "react";
import ReactDOM from "react-dom";
import "./globals.css";
import { AppHeader } from "@/components/common";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Expose React on window so the Pixel DS UMD bundle can resolve its peer deps.
    // afterInteractive scripts fire after hydration, so this effect runs first.
    window.React = React;
    window.ReactDOM = ReactDOM as typeof import("react-dom");
    document.title = "Calculation Engine";
  }, []);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Mekari Pixel DS token CSS — order matches mockup/index.html.
            eslint-disable-next-line is required because the DS is a vendored
            external bundle; importing via CSS Modules is not applicable here.
            @next/next/no-css-tags */}
        {/* eslint-disable @next/next/no-css-tags */}
        <link rel="stylesheet" href="/_ds/mekari-pixel/tokens/fonts.css" />
        <link rel="stylesheet" href="/_ds/mekari-pixel/tokens/fig-tokens.css" />
        <link rel="stylesheet" href="/_ds/mekari-pixel/tokens/semantic.css" />
        <link rel="stylesheet" href="/_ds/mekari-pixel/tokens/typography.css" />
        <link rel="stylesheet" href="/_ds/mekari-pixel/styles.css" />
        {/* eslint-enable @next/next/no-css-tags */}
      </head>
      <body suppressHydrationWarning>
        <AppHeader />
        {children}
        {/* Mekari Pixel DS UMD bundle.
            afterInteractive: loads after hydration — by then the useEffect above
            has run and window.React / window.ReactDOM are defined.
            See: client/node_modules/next/dist/docs/.../script.md */}
        <Script
          id="ce-pixel-ds"
          src="/_ds/mekari-pixel/_ds_bundle.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
