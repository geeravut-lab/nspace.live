import type { ReactNode } from "react";

export function PageHeader({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="gold-rule font-display text-3xl font-semibold md:text-4xl">{title}</h1>
      {desc && <p className="mt-3 max-w-2xl text-muted">{desc}</p>}
      {children}
    </header>
  );
}
