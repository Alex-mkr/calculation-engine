"use client";

// Landing page — pure SPA shell with a nav grid. The plan flags definitions
// + case-types as out-of-scope for this slice; we still link them so the IA is
// stable from day one.

import Link from "next/link";

interface CardProps {
  href: string;
  title: string;
  description: string;
  available: boolean;
}

function Card({ href, title, description, available }: CardProps) {
  const content = (
    <div
      className={
        "rounded border p-4 transition " +
        (available
          ? "border-zinc-300 bg-white hover:border-blue-500 hover:shadow-sm"
          : "cursor-not-allowed border-dashed border-zinc-300 bg-zinc-50 text-zinc-400")
      }
    >
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-600">{description}</p>
      {!available && (
        <p className="mt-2 text-xs uppercase tracking-wide text-zinc-400">Coming soon</p>
      )}
    </div>
  );
  return available ? (
    <Link href={href} data-testid={`landing-link-${title.toLowerCase()}`}>
      {content}
    </Link>
  ) : (
    <div data-testid={`landing-placeholder-${title.toLowerCase()}`}>{content}</div>
  );
}

export default function Home() {
  return (
    <div>
      <h1 className="mb-2 text-2xl font-semibold">Calculation engine authoring</h1>
      <p className="mb-6 text-sm text-zinc-600">
        Define variables, build rules, and manage master data. All actions run against the
        company shown in the banner above.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card
          href="/variables"
          title="Variables"
          description="Define the typed inputs used by formulas and conditions."
          available
        />
        <Card
          href="/definitions"
          title="Definitions"
          description="Build versioned, conditional rule trees."
          available={false}
        />
        <Card
          href="/case-types"
          title="Case types"
          description="Master data: typed key:value sets that feed the engine."
          available={false}
        />
        <Card
          href="/evaluate"
          title="Evaluate"
          description="Try a published rule against a sample payload."
          available={false}
        />
      </div>
    </div>
  );
}
