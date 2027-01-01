import { ChevronRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

type SectionLink = {
  label: string;
  href: string;
  hidden?: boolean;
  current?: boolean;
  description?: string;
  summary?: React.ReactNode;
};

type SectionGroup = {
  title: string;
  links: readonly SectionLink[];
};

export function SectionLinks({ links, stacked }: { links: readonly SectionLink[]; stacked?: boolean }) {
  const detailed = links.some(link => link.description || link.summary);
  return (
    <ul className={detailed || stacked ? "divide-y divide-border" : "flex min-w-0 flex-col gap-x-6 sm:flex-row sm:flex-wrap"}>
      {links.filter(link => !link.hidden).map(({ label, href, current, description, summary }) => (
        <li key={href} className={detailed ? "grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" : "min-w-0 max-w-full"}>
          <div className="min-w-0">
            <Link href={href} aria-current={current ? "page" : undefined} className={stacked ? "ui-text-link ui-section-link w-full justify-between" : "ui-text-link ui-section-link"}>
              <span className="min-w-0">{label}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 rtl:rotate-180" strokeWidth={1.75} />
            </Link>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {summary}
        </li>
      ))}
    </ul>
  );
}

export function ModuleSections({ title, links, groups, description, inline }: {
  title: string;
  description?: string;
  inline?: boolean;
} & (
  | { links: readonly SectionLink[]; groups?: never }
  | { groups: readonly SectionGroup[]; links?: never }
)) {
  const titleId = React.useId();
  const destinations = groups ? (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map(group => ({ ...group, links: group.links.filter(link => !link.hidden) }))
        .filter(group => group.links.length > 0)
        .map(group => (
          <section
            key={group.title}
            aria-label={group.title}
            className="min-w-0 rounded-[var(--radius-control)] border border-border bg-card px-3 py-2"
          >
            <h3 className="px-2 py-2 text-sm font-semibold">{group.title}</h3>
            <SectionLinks links={group.links} stacked />
          </section>
        ))}
    </div>
  ) : <SectionLinks links={links} />;

  if (inline) {
    return (
      <nav aria-labelledby={titleId} className="min-w-0 space-y-2 border-y border-border py-4">
        <h2 id={titleId} className="type-title">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        {destinations}
      </nav>
    );
  }

  return (
    <Card>
      <nav aria-labelledby={titleId}>
        <CardHeader>
          <h2 id={titleId} className="type-title">{title}</h2>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>
          {destinations}
        </CardContent>
      </nav>
    </Card>
  );
}
