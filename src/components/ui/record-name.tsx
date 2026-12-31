import Link from "next/link";
import type { AriaAttributes, MouseEventHandler, ReactNode } from "react";

type RecordNameProps = { children: ReactNode } & (
  | { href: string; onOpen?: never; "aria-current"?: AriaAttributes["aria-current"] }
  | { href?: never; "aria-current"?: never; onOpen: MouseEventHandler<HTMLButtonElement> }
);

export function RecordName(props: RecordNameProps) {
  const { href, onOpen, children } = props;
  if (href !== undefined) return <Link href={href} aria-current={props["aria-current"]} className="ui-text-link ui-record-link">{children}</Link>;
  return <button type="button" className="ui-text-link ui-record-link text-left" aria-haspopup="dialog" onClick={onOpen}>{children}</button>;
}
