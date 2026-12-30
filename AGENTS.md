# SHEiQpro interface standards

Apply the [SHEiQpro Human Interface Guidelines](docs/interface-standards.md) to every screen, layout, component, state and UI review. The attached Apple Human Interface Guidelines are the foundation. The repository standard defines their application to SHEiQpro's web workflows.

## Implementation conventions

- Apply the standard through shared semantic tokens, Tailwind utility mappings, the MUI theme and shared primitives. Use local styles only for a component's specific layout or behavior.
- Use `BackButton` for explicit Back actions and preserve unsaved-change handling. Use `ModuleSections` for module destinations and link fragments only when the target section exists.
- Use `RecordName` to open a register entry, `RecordAction` for named row actions and `RecordMenu` for additional actions. Use `StatusBadge` for readable workflow status and preserve the domain's risk scale.
- Use `RecordDocument` and the shared report preview and export layout to present records with readable labels, dates and complete narratives. Use `PageLoadingSkeleton` for workspace loading and respect appearance and motion preferences.
- Preserve authentication, tenant ownership, business records, RLS and production configuration during design work.

## Verification

Apply the [pre-delivery checklist](docs/interface-standards.md#pre-delivery-checklist), run TypeScript and build checks for shared-component changes, and verify representative workflows in a browser. Record the routes and states actually exercised. Keep changes on the reviewed draft branch until release validation.
