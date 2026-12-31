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

export function SectionLinks({ links }: { links: readonly SectionLink[] }) {
  const detailed = links.some(link => link.description || link.summary);
  return (
    <ul className={detailed ? "divide-y divide-border" : "flex min-w-0 flex-col gap-x-6 sm:flex-row sm:flex-wrap"}>
      {links.filter(link => !link.hidden).map(({ label, href, current, description, summary }) => (
        <li key={href} className={detailed ? "grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" : "min-w-0 max-w-full"}>
          <div className="min-w-0">
            <Link href={href} aria-current={current ? "page" : undefined} className="ui-text-link ui-section-link">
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

export function ModuleSections({ title, links, description, inline }: {
  title: string;
  links: readonly SectionLink[];
  description?: string;
  inline?: boolean;
}) {
  const titleId = React.useId();

  if (inline) {
    return (
      <nav aria-labelledby={titleId} className="min-w-0 space-y-2 border-y border-border py-4">
        <h2 id={titleId} className="type-title">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        <SectionLinks links={links} />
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
          <SectionLinks links={links} />
        </CardContent>
      </nav>
    </Card>
  );
}
