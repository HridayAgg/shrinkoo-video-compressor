# Shrinkoo design notes

## Direction

Editorial utility: a warm paper surface, ink-black type, one persimmon accent,
and a crisp tool card. It should feel like a well-made instrument, not a
SaaS landing template. No gradients-as-personality, no emoji icons, no fake
social proof.

## Tokens

Declared once at the top of `src/styles.css`:

- Paper `#f3eee4`, surface `#fffdf8`, ink `#1c1a16`, muted `#675f54`.
- Accent `#c8481f` (persimmon), accent-dark `#983312` for text on paper.
- Success/on-device green `#1d654b` with a soft `#dcebe2` wash.
- Focus blue `#1d5fbf` for visible `:focus-visible` rings.
- Radius 14px on the tool card, 8–10px on inner controls.
- Shadow `7px 7px 0 rgba(28,26,22,.09)` for the one raised surface.
- Type: Fraunces Variable for display, Instrument Sans Variable for UI/body.
  Both are bundled (no external font requests).

## Layout

- Marketing density is open: max 1180px, generous section padding, one ruled
  section boundary.
- The compressor is the only dense surface: compact chips, segmented control,
  two-column selects, and a tight result panel.
- Hero is two columns above 1020px; the live compressor sits in the hero rather
  than below it. It stacks below the copy on narrow screens.
- Steps and feature grids collapse to one column; the four size presets go
  2-up then 1-up.

## Motion

Only short state transitions (120–200ms) on hover, drag, progress and panel
reveal. `prefers-reduced-motion` disables transitions and smooth scrolling.

## Accessibility decisions

- Dropzone is a `role="button"` with an accessible name built from its visible
  text, and the file input is a separate labelled control (no nested
  interactive elements).
- Every form control has a visible or visually-hidden label.
- Progress, notices and results are announced with `aria-live`; errors use
  `role="alert"`.
- `[hidden] { display: none !important; }` so author display rules cannot defeat
  hidden panels.
- Axe-core run at 1440px and 390px: 0 violations (WCAG 2.1 AA + best practice).
- First tab stop is the skip link.

## Deviations / debt

- No component library: this is a single static page with a handful of controls,
  so the "never hand-roll what exists" rule is met by using native form
  elements (`button`, `input`, `select`, `fieldset`, `progress`, `details`)
  rather than reimplementing them. There is no dialog, combobox, date picker or
  data table to source.
- WebM is not exposed in the UI because the current WASM core crashes in the
  VP9 encoder. The argument builder still supports WebM so it can be enabled
  when the core is fixed.
