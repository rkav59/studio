import Link from "next/link";
import * as React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type SectionLink = {
  label: string;
  href: string;
  hidden?: boolean;
};

export function ModuleSections({ title, links }: { title: string; links: readonly SectionLink[] }) {
  const titleId = React.useId();

  return (
    <Card>
      <nav aria-labelledby={titleId}>
        <CardHeader>
          <h2 id={titleId} className="type-title">{title}</h2>
        </CardHeader>
        <CardContent>
          <ul className="flex min-w-0 flex-col gap-x-6 sm:flex-row sm:flex-wrap">
            {links.filter(link => !link.hidden).map(({ label, href }) => (
              <li key={href} className="min-w-0 max-w-full">
                <Link href={href} className="ui-text-link">{label}</Link>
              </li>
            ))}
          </ul>
        </CardContent>
      </nav>
    </Card>
  );
}
