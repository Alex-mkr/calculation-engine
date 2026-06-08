<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Next.js 16 notes (gathered as features land — extend with anything you learn)

- **`params` and `searchParams` are Promises.** Dynamic route segments deliver `params: Promise<{...}>`; in a client component you must unwrap with React's `use(params)`. Do **not** read it synchronously — TypeScript will accept it but it'll be undefined at runtime. See `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md`.
- **No `metadata` from client-only layouts.** Exporting `metadata` from a `"use client"` layout is an error. For a SPA, set `document.title` from a `useEffect` instead.
- **React Compiler is on (`reactCompiler: true`).** Two consequences:
  - The `react-hooks/set-state-in-effect` lint fires hard for anything that *might* call `setState` inside an effect, including indirect async calls. If you legitimately need to kick off a fetch on mount, use `void asyncRefresh()` and add `// eslint-disable-next-line react-hooks/set-state-in-effect` with a one-line justification.
  - Reading from a non-React store wants `useSyncExternalStore`, not the classic `useEffect + useState` pattern (see `src/components/company/CompanyBanner.tsx`).
- **CORS / same-origin proxy.** The Go backend has no CORS middleware and the tenancy middleware rejects unauthenticated OPTIONS preflights. The dev stack works around it via `next.config.ts` `rewrites` that proxy `/v1/*` to the server container. Set `NEXT_PUBLIC_API_BASE=""` so the API client emits relative URLs that hit the rewrite. Don't try to add CORS to the backend — push for fixing the SPA proxy instead.
- **Playwright auto-start is disabled.** `playwright.config.ts` does NOT spawn a webServer; the stack is started externally by `./run.sh dev`. This matches the project's "real stack, real Postgres" testing mandate.
