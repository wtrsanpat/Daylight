---
name: ui-design
description: Daylight UI design system — apply when changing any interface in this project. Local-first macOS glass aesthetic, warm daylight palette, system-motion rules.
---

# Daylight UI Skill

Installed project skill. Every UI change in this repo must follow these rules.

## Design tokens
- Warm "daylight" palette: ink `#2a1403`, secondary ink `#6d4a2a`, accent orange `#ff8f1f` → amber `#ffb340` gradient. Never introduce a second competing accent.
- Glass surfaces only: `backdrop-filter: blur(26px) saturate(1.6)`, 1px white-ish border, soft warm shadow `0 30px 80px rgba(88,38,0,.30)`.
- Type: system stack (`-apple-system` first). Headings tight-tracked (-0.02em). Numbers tabular.
- Radius scale: 8px controls, 14px cards, 20px window, 999px pills.
- Dark mode = dusk: same warm hue, deeper browns/purples, surfaces `rgba(38,26,34,.78)`. Toggle lives in the menu bar; persist in settings.

## Motion
- Entrance: staggered card fade+rise (40ms steps, max ~400ms), window scale-in 0.98→1.
- Hover: cards lift 2px + shadow; sidebar items nudge 2px; dock magnifies by cursor distance (neighbour falloff), never a uniform scale.
- Respect `prefers-reduced-motion`: kill animation/transition globally.
- Micro-feedback on every action: copy → button turns into a check for 1.5s; pin → filled state; destructive → two-tap confirm.

## Layout
- Three panes (sidebar / timeline / inspector) ≥1080px; stack sidebar chips ≤720px; inspector docks below the list at mid widths.
- Timeline groups: sticky group headings (Today / Yesterday / Earlier this week / Earlier) with blur.
- Search matches are highlighted (`<mark>`), never re-flowed.

## Accessibility
- Every icon button gets an aria-label; switches use `role=switch`; selected card uses `aria-selected`; focus ring is accent orange, always visible on `:focus-visible`.
- Sensitive content blurred by default; expired codes struck through and uncopyable.

## Rules
- No new dependencies, fonts, or icon libraries. Inline SVG only.
- Keep all existing element IDs working (app.js depends on them).
