# SHEiQpro Human Interface Guidelines

SHEiQpro uses the supplied Apple Human Interface Guidelines (HIG) as its design foundation. These web adaptations apply to all application surfaces, including public pages, workspace modules, Ask Mimo, forms, registers, menus, overlays and responsive layouts. See the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/).

## Clarity, deference and depth

- **Clarity.** Make risk information, compliance status and available actions legible at every size. Use concise labels, predictable hierarchy and meaningful icons.
- **Deference.** Give content priority over navigation, borders and decoration. Keep dashboard sections focused and use whitespace to separate related tasks.
- **Depth.** Use subtle hairlines for grouping and translucent chrome to show layers. Use restrained elevation for floating surfaces such as dialogs and popovers. Use motion to explain state changes or spatial relationships.

## Foundations

| Foundation | SHEiQpro standard |
| --- | --- |
| Typography | Use `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif`. Large titles are 28–34px at 700 weight with −0.02em tracking. Section titles are 20–22px at 600 with −0.015em tracking. Body text is 15–16px at 400 with 1.5 line height. Metadata and table headings are 12–13px at 500. Use relative units and support text enlargement. |
| Numeric data | Use tabular numerals for KPIs, dates, risk scores, registers and financial figures. Align comparable numeric values consistently. |
| Light theme | Grouped canvas `#F5F5F7`, elevated surface `#FFFFFF`, label `#1D1D1F`, secondary label `#6E6E73`, sidebar `#FBFBFD`, and decorative hairlines `rgba(0, 0, 0, 0.08)`. Default to light and support dark and increased contrast through semantic roles. |
| Accent and status | Use System Blue `#0071E3` for interaction. Use green `#34C759` for compliant or low risk, orange `#FF9500` for warning or due soon, red `#FF3B30` for critical or non-compliant, and purple `#AF52DE` or blue for predictive insights. Pair status tint with a label or icon and use contrast-tested foreground colours over soft fills. Preserve the workflow's actual severity or compliance classification. |
| Materials | Use 72% white and 20px backdrop blur for floating or sticky light-mode chrome. Provide dark-mode tokens and an opaque fallback. Use 16px card, 20px sheet and 10px control radii. Use pill shapes for badges and segmented controls, with an 8px inner segment where appropriate. Limit shadows to subtle elevation, with `0 2px 12px rgba(0, 0, 0, 0.04)` for card depth and `0 12px 32px rgba(0, 0, 0, 0.12)` for floating layers in light mode. |
| Spacing and safe areas | Use an 8px grid for layout and 20–24px for standard card padding. Keep content inside safe areas and make interactive targets at least 44 × 44 CSS pixels, including embedded table actions. |
| Icons | Use consistent SF Symbols-style outline icons such as Lucide, with 1.5–1.75px strokes. Give icon-only controls meaningful accessible names. Keep the app icon simple and recognizable. |

Keep colour, type, radius and elevation in shared tokens. Tailwind and MUI should resolve to the same design roles. Use 4.5:1 contrast for normal text and 3:1 for large text and meaningful control boundaries or graphical indicators. Test the actual foreground and backdrop, including translucency and selected, focused and invalid states.

## Navigation and components

- **Navigation.** Use a collapsible 240–260px desktop sidebar with one level of named groups and a thin edge. Use a soft blue selection pill. Adapt navigation on phones and tablets while preserving location, Back behavior and direct access to frequent tasks. Keep essential destinations within two to three levels.
- **Links.** Keep linked text free of underlines in every interaction state. Give links in prose semibold text and a soft tint, register names semibold blue, and section shortcuts a disclosure chevron. Use the sidebar and tab selection treatments for their respective navigation. Make the destination clear from the label. Send reports, reviews and actions directly to the referenced record or work item. Use buttons for operations such as clearing filters. Keep visible keyboard focus and touch-sized hit areas for standalone links.
- **KPIs.** Use one prominent metric, one concise label and one trend or status. Leave the main tasks and data visible without crowding the first viewport.
- **Registers.** Use grouped or plain rows, horizontal hairlines, sticky headings in scrolling regions and a quiet neutral hover. Use disclosure indicators where a row leads to details. Keep table scrolling local and keyboard accessible. Use labelled stacked rows where appropriate on phones.
- **Forms.** Group related fields in inset sections. Start with one column on phones and let action rows wrap. Put the filled blue primary action last, aligned to the right or bottom, and use a neutral secondary action. Use specific inline errors and make them reachable and programmatically associated with their fields. Keep mobile input text at 16px or more.
- **Sheets and alerts.** Use sheets for focused tasks, contextual menus for choices and concise alerts for critical interruptions. Give destructive actions an explicit confirmation or an Undo option. Keep overlays within the viewport and their close, cancel and submit controls reachable. Restore focus to the trigger on close.
- **Controls.** Use switches for immediate binary settings, sliders for continuous values, pickers or menus for options, and segmented controls for related views. Use action-oriented button labels and make selected, disabled, loading, error and success states perceivable.
- **Interaction.** Make direct manipulation track the user's input and provide objective feedback. Provide keyboard equivalents for gestures and drag operations. Keep purposeful transitions around 150–250ms using the shared easing curve. Honor system and workspace reduced-motion preferences.

Avoid heavy shadows, neon colours, thick dark borders, decorative header gradients, dense widget grids and low-contrast text.

## Pre-delivery checklist

- [ ] Verify light, dark and increased contrast. Check text, icons, status labels and control boundaries against their actual backgrounds.
- [ ] Verify keyboard navigation, focus visibility, focus return, screen-reader names and announcements, and keyboard equivalents for touch interactions.
- [ ] Verify the safe area and 44 × 44 CSS-pixel targets on touch layouts. Test at 320, 360, 390, 768, 1024 and 1440 CSS pixels, including a short-height dialog and 200% browser zoom.
- [ ] Verify enlarged text, long localized labels, validation text and right-to-left layout. Keep horizontal scrolling inside explicitly labelled data regions.
- [ ] Verify tabular numerals, readable safety status, dashboard density, shared materials and the visibility of operational data.
- [ ] Verify reduced motion and confirmation or Undo for destructive actions.
