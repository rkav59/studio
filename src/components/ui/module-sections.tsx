"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type SectionLink = {
  label: string;
  href: string;
  hidden?: boolean;
  current?: boolean;
  description?: string;
  summary?: React.ReactNode;
};

type SectionAction = Omit<SectionLink, "href" | "summary"> & {
  href?: never;
  onSelect: () => void;
  disabled?: boolean;
};

type SectionGroup = {
  title: string;
  links: readonly (SectionLink | SectionAction)[];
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

export function ModuleSections({ title, links, groups, description, inline }: {
  title: string;
  description?: string;
  inline?: boolean;
} & (
  | { links: readonly SectionLink[]; groups?: never }
  | { groups: readonly SectionGroup[]; links?: never }
)) {
  const titleId = React.useId();
  if (groups) {
    const visibleGroups = groups.map(group => ({
      ...group,
      links: group.links.filter(link => !link.hidden),
    })).filter(group => group.links.length > 0);

    if (visibleGroups.length === 0) return null;

    const itemClass = "min-h-11 cursor-pointer whitespace-normal [overflow-wrap:anywhere] focus:bg-accent focus:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground";
    return (
      <nav aria-label={title} className="min-w-0">
        {description && <p className="mb-2 text-sm text-muted-foreground">{description}</p>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="justify-between px-3">
              {title}
              <ChevronDown aria-hidden="true" strokeWidth={1.75} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            collisionPadding={12}
            className="w-72 max-w-[var(--radix-dropdown-menu-content-available-width)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto"
          >
            {visibleGroups.map((group, index) => (
              <React.Fragment key={group.title}>
                {index > 0 && <DropdownMenuSeparator />}
                <DropdownMenuGroup aria-label={group.title}>
                  <DropdownMenuLabel className="text-xs text-muted-foreground">{group.title}</DropdownMenuLabel>
                  {group.links.map(link => {
                    const current = link.current ? "page" : undefined;
                    const label = (
                      <span className="min-w-0">
                        <span className="block">{link.label}</span>
                        {link.description && <span className="block text-xs text-muted-foreground">{link.description}</span>}
                      </span>
                    );
                    return link.href !== undefined ? (
                      <DropdownMenuItem key={link.href} asChild className={itemClass}>
                        <Link href={link.href} aria-label={link.label} aria-current={current}>{label}</Link>
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem key={link.label} aria-label={link.label} aria-current={current} className={itemClass}
                        disabled={link.disabled} onSelect={link.onSelect}>
                        {label}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuGroup>
              </React.Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    );
  }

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
