import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

type RecordNameProps = { children: ReactNode } & (
  | { href: string; onOpen?: never }
  | { href?: never; onOpen: MouseEventHandler<HTMLButtonElement> }
);

export function RecordName({ href, onOpen, children }: RecordNameProps) {
  if (href !== undefined) return <Link href={href} className="ui-text-link">{children}</Link>;
  return <button type="button" className="ui-text-link text-left" aria-haspopup="dialog" onClick={onOpen}>{children}</button>;
}
