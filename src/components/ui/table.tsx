import * as React from "react"

import { cn } from "@/lib/utils"

const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement> & { scrollLabel?: string; scrollClassName?: string; stacked?: boolean }
>(({ className, scrollLabel = "Scrollable table", scrollClassName, stacked, ...props }, ref) => (
  <div role="region" aria-label={scrollLabel} tabIndex={0} className={cn("ui-table-scroll relative w-full min-w-0 max-w-full overflow-x-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring", scrollClassName, stacked && "ui-stacked-register")}>
    <table
      ref={ref}
      role="table"
      className={cn("w-full caption-bottom text-sm tabular-nums", className)}
      {...props}
    />
  </div>
))
Table.displayName = "Table"

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead role="rowgroup" ref={ref} className={cn("sticky top-0 z-[1] [&_tr]:border-b", className)} {...props} />
))
TableHeader.displayName = "TableHeader"

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    role="rowgroup"
    ref={ref}
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
))
TableBody.displayName = "TableBody"

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
      className
    )}
    {...props}
  />
))
TableFooter.displayName = "TableFooter"

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    role="row"
    ref={ref}
    className={cn(
      "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
      className
    )}
    {...props}
  />
))
TableRow.displayName = "TableRow"

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    role="columnheader"
    ref={ref}
    className={cn(
      "h-12 whitespace-nowrap bg-card px-3 text-start align-middle text-[length:var(--type-metadata-size)] font-medium sm:px-4 text-muted-foreground [&:has([role=checkbox])]:pr-0",
      className
    )}
    {...props}
  />
))
TableHead.displayName = "TableHead"

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement> & { mobileLabel?: string }
>(({ className, mobileLabel, children, ...props }, ref) => (
  <td
    role="cell"
    ref={ref}
    className={cn("p-3 align-middle sm:p-4 [&:has([role=checkbox])]:pr-0", className)}
    {...props}
  >
    {mobileLabel && <span aria-hidden="true" className="ui-register-label">{mobileLabel}</span>}
    {children}
  </td>
))
TableCell.displayName = "TableCell"

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn("mt-4 text-sm text-muted-foreground", className)}
    {...props}
  />
))
TableCaption.displayName = "TableCaption"

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
