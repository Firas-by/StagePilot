# StagePilot - Canonical Design System (`MASTER.md`)

> Single source of truth for StagePilot UI tokens, layout geometry, typography, colour roles, and motion rules.

---

## 1. Visual & Interaction Theses (Validated)

- **Visual Thesis:** Warm archival-paper light surface (`#FAF8F5`) with deep carbon ink (`#141820`), primary cobalt ink (`#1D4ED8`) reserved strictly for interactive actions while status signals use emerald (`#047857` Acceptée), amber (`#B45309` En attente / En examen), and crimson (`#BE123C` Refusée); **Fraunces** editorial serif display headings paired with **Plus Jakarta Sans** body and **JetBrains Mono** (`tabular-nums`) strictly for dossier IDs, match ratios, and timestamps; airy `8px`-grid spacing aligned on a `1160px` container with sharp `6px` corners, crisp `1px` rules, and zero heavy shadows.
- **Interaction Thesis:** Medium-snappy (`220ms-320ms`, `power3.out`) paper-dossier transitions: cards lift `-2px` with crisp border darkening on hover (desktop fine-pointer only), zero scroll-hijacking, zero continuous idle loops, and zero glassmorphism or bouncy springs.
- **The One Motion:** When an application is submitted or stamped **Acceptée / Refusée**, the 4-step **Circuit du Dossier** connector draws smoothly (`scaleX` `0 -> 1`, `320ms`, `power3.out`) and locks the decision stamp into place (`scale 1.08 -> 1`, `220ms`, `power3.out`). Under `prefers-reduced-motion: reduce`, transitions execute instantaneously.
- **Design Dials:** `--variance 4` (balanced structured split-workspace), `--motion 5` (purposeful pipeline choreography, zero idle motion), `--density 5` (airy `8px`-grid spacing).

---

## 2. Colour Palette & WCAG AA Contrast Audit

| Token | Value | Role | Measured Contrast |
|---|---|---|---|
| `--bg-paper` | `#FAF8F5` | Archival paper page canvas | Base light surface |
| `--bg-surface` | `#FFFFFF` | Elevated dossier cards & modals | Base card surface |
| `--bg-subtle` | `#F2EFE9` | Nested summary strips & filter well | `1.08:1` vs paper |
| `--ink-primary` | `#141820` | Headings, primary body ink | `16.7:1` on paper / `17.6:1` on card |
| `--ink-secondary` | `#475569` | Descriptions, metadata labels | `7.1:1` on paper / `7.5:1` on card |
| `--ink-muted` | `#64748B` | Captions, placeholders | `4.6:1` on paper / `4.9:1` on card |
| `--border-hairline` | `#E2DDD5` | `1px` structural dividers & card frames | Crisp edge |
| `--border-strong` | `#94A3B8` | Hover & interactive focus border | Clear affordance |
| `--action-primary` | `#1D4ED8` | Primary buttons, active navigation, links | `6.7:1` (`#FFFFFF` on `#1D4ED8`) |
| `--action-hover` | `#1E40AF` | Primary button hover | `8.4:1` (`#FFFFFF` on `#1E40AF`) |
| `--status-accepted-fg` | `#065F46` | Accepted badge text & border ink | `7.6:1` on `#ECFDF5` |
| `--status-accepted-bg` | `#ECFDF5` | Accepted stamp background | - |
| `--status-pending-fg` | `#92400E` | Submitted / In-review badge ink | `7.1:1` on `#FFFBEB` |
| `--status-pending-bg` | `#FFFBEB` | Submitted / In-review background | - |
| `--status-rejected-fg` | `#9F1239` | Rejected stamp ink | `7.8:1` on `#FFF1F2` |
| `--status-rejected-bg` | `#FFF1F2` | Rejected stamp background | - |

---

## 3. Typography

- **Display (`--font-display`):** `'Fraunces', Georgia, 'Times New Roman', serif` (`font-weight: 600` to `700`, `letter-spacing: -0.02em`)
- **UI & Body (`--font-sans`):** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Tabular IDs / Timestamps / Match Ratios (`--font-mono`):** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` with `font-variant-numeric: tabular-nums`

---

## 4. Spacing, Radii, Elevation & Motion Tokens

- **Container Width:** `max-width: 1160px`, centered with `20px` horizontal padding (`16px` on `<640px`).
- **Spacing Scale (`8px` grid):** `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`.
- **Radii:** `--radius-sm: 4px`, `--radius-md: 6px`, `--radius-lg: 8px`, `--radius-pill: 9999px` (chips/badges only).
- **Shadows:** `--shadow-none` at rest (`1px solid var(--border-hairline)`), `--shadow-lift: 0 6px 18px -6px rgba(20, 24, 32, 0.08)` on desktop hover or modal dialog only.
- **Motion:**
  - `--dur-fast: 140ms` (hover, focus, button press)
  - `--dur-ui: 220ms` (drawer/modal enter, decision stamp)
  - `--dur-pipeline: 320ms` (Circuit du Dossier horizontal draw)
  - `--ease-dossier: cubic-bezier(0.22, 1, 0.36, 1)` (`power3.out` equivalent)
