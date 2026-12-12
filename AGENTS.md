# SHEiQpro interface standards

- Use the dashboard as the visual reference for every page and form: Geist typography with the four shared display, title, body and label roles, shared colour tokens, rounded white cards, blue primary actions, and consistent spacing.
- Reuse the shared UI components and dashboard theme. Do not introduce separate font families, local palettes or competing form-control styles.
- Every new or changed page/form must work at 320, 360, 390, 768, 1024 and 1440 CSS pixels. Include a short-height/mobile-dialog check. Check long labels and validation messages.
- Keep document-level horizontal overflow at zero. Wide tables may scroll inside their own labelled, keyboard-focusable region; do not hide overflowing content as a substitute for responsive layout.
- Start form fields in one column on phones, then add columns at wider breakpoints. Wrap header actions and use full-width mobile form actions. Keep mobile inputs at least 16px to avoid focus zoom and main touch targets at least 44px.
- Bound dialogs to the viewport and allow vertical scrolling. Keep close, cancel and submit controls reachable using touch and keyboard. Preserve focus handling and reduced-motion support.
- Validate shared-component changes with TypeScript, build checks and representative browser checks at the widths above. Report authenticated pages that could not be exercised; do not claim all routes were tested from a component preview alone.
- Preserve authentication, tenant ownership, business records, RLS and production configuration during design work. Keep changes on the reviewed draft branch until release validation.


- All Back navigation must use `BackButton` from `@/components/ui/back-button`: a real button with a left arrow, visible destination label and the shared outline style. Preserve form cancellation/unsaved-change handlers through `onClick`; never render Back as a link, an icon-only control or a locally styled button. The navigation convention test enforces this across pages and components.
- Use `ModuleSections` for module shortcut panels. Give the panel a `<Module name> sections` heading and use text links for its destinations. Only show fragment links when their target section is present. Keep card surfaces neutral; blue is for actions and selected states.
- Present searched records through the shared RecordDocument and management reports through the shared report preview/export layout. Use human-readable labels and dates, preserve complete narratives and nested entries, and never use raw JSON as the record presentation.

- Standard card design: use the shared Card or MUI Card, or mark native card panels with app-card. Cards have no decorative borders; use the shared card shadow and 3px lift on fine-pointer hover. Preserve keyboard focus indicators, reduced-motion settings, print formatting and explicit status text. Do not add local card-border or shadow overrides.

- Search bars, select triggers, dropdown menus and combobox popovers use borderless shared control/menu surfaces and shadows. Preserve keyboard focus indicators, error states, selected options and disabled states; do not add local decorative border overrides.

- Use RecordName on a register row or list heading to open its read view. Supply href for a record page or onOpen for a dialog. Use RecordAction for edit, delete, and download, with a descriptive label. Keep additional row actions in RecordMenu. Preserve existing permissions, confirmation dialogs, loading states, and navigation targets.
- Use StatusBadge for workflow status text and preserve domain-specific severity scales. Use PageLoadingSkeleton for workspace content, and keep saved appearance and motion preferences in effect for overlays and loading states.
