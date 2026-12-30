export const dialogOverlayClass =
  "fixed inset-0 z-[1400] bg-slate-900/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0";

export const dialogContentClass =
  "fixed inset-0 z-[1401] m-auto grid h-fit w-[calc(100%_-_2rem)] max-w-lg max-h-[calc(100dvh_-_2rem)] min-w-0 gap-4 overflow-y-auto overscroll-contain rounded-[var(--radius-sheet)] border border-[var(--hairline)] bg-card p-4 text-card-foreground shadow-floating sm:p-6 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0";

export const dialogFooterClass = "flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end";
