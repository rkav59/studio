import Link from "next/link";
import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

type SectionLink = {
  label: string;
  href: string;
  hidden?: boolean;
  current?: boolean;
};

export function SectionLinks({ links }: { links: readonly SectionLink[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-x-6 sm:flex-row sm:flex-wrap">
      {links.filter(link => !link.hidden).map(({ label, href, current }) => (
        <li key={href} className="min-w-0 max-w-full">
          <Link href={href} aria-current={current ? "page" : undefined} className="ui-text-link aria-[current=page]:font-bold">{label}</Link>
        </li>
      ))}
    </ul>
  );
}

export function ModuleSections({ title, links, description }: { title: string; links: readonly SectionLink[]; description?: string }) {
  const titleId = React.useId();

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
