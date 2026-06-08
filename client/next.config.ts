import type { NextConfig } from "next";

// The client is a strict SPA (see CLAUDE.md §3 / AGENTS.md). Data flow is
// always browser → backend via fetch in client components — no server
// components, no server actions.
//
// The one server-side feature we enable is `rewrites`, used as a same-origin
// proxy to the Go backend. Without it the browser hits a CORS preflight that
// the backend (correctly) rejects because the tenancy middleware is mandatory
// on every request including OPTIONS. Setting `NEXT_PUBLIC_API_BASE=""` makes
// the api-client emit relative URLs (`/v1/variables`) which Next's dev server
// then proxies to NEXT_PUBLIC_API_PROXY_DESTINATION. The destination defaults
// to the in-network address of the server container; override it in env when
// running outside docker.

const proxyDestination =
  process.env.NEXT_PUBLIC_API_PROXY_DESTINATION ?? "http://server:8080";

const nextConfig: NextConfig = {
  reactCompiler: true,
  async rewrites() {
    return [
      {
        source: "/v1/:path*",
        destination: `${proxyDestination}/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
