# PipVAULT — Design System Specification

This document provides exact tokens, color codes, measurements, typography rules, elevation levels, and animation curves implemented across PipVAULT.

---

## 1. Color Palette Tokens

### 1.1. Dark Mode Color Variables (Default)

```css
:root, html.dark {
  /* Surfaces & Canvas */
  --bg-app: #0a0a0b;              /* rgb(10, 10, 11)   - Deep charcoal black base canvas */
  --bg-sidebar: #131315;          /* rgb(19, 19, 21)   - Institutional sidebar background */
  --bg-card: #18181b;             /* rgb(24, 24, 27)   - Neutral zinc container surface */
  --bg-input: #1f1f23;            /* rgb(31, 31, 35)   - Elevated input & select background */
  --bg-hover: #26262b;            /* rgb(38, 38, 43)   - Interactive button/row hover state */
  --bg-active: #232326;           /* rgb(35, 35, 38)   - Pressed / active element surface */

  /* Hairline Borders */
  --border-subtle: rgba(255, 255, 255, 0.08); /* 1px standard card & table boundary */
  --border-focus: rgba(255, 255, 255, 0.15);  /* Highlighted border for inputs and active cards */
  --border-strong: rgba(255, 255, 255, 0.25); /* Focused button & modal outline */

  /* Typography */
  --text-primary: #ffffff;        /* #ffffff           - Primary body text, titles, symbols */
  --text-heading: #f5f5f5;        /* #f5f5f5           - High-contrast section headings */
  --text-secondary: #9ca3af;      /* rgb(156, 163, 175)- Form field labels, subtitles, metadata */
  --text-muted: #6b7280;          /* rgb(107, 114, 128)- Micro text, hotkey indicators, timestamps */
  --text-section: #8b8b93;        /* rgb(139, 139, 147)- Sidebar section headers */

  /* Semantic Financial Accents */
  --accent-buy: #22c55e;          /* rgb(34, 197, 94)  - Long entries, Win trades, positive PnL */
  --accent-buy-glow: rgba(34, 197, 94, 0.25);
  --accent-sell: #ef4444;         /* rgb(239, 68, 68)  - Short entries, Loss trades, negative PnL */
  --accent-sell-glow: rgba(239, 68, 68, 0.25);
  --accent-info: #38bdf8;         /* rgb(56, 189, 248) - Breakeven (BE), sync badges, tooltips */
  --accent-warn: #f59e0b;         /* rgb(245, 158, 11) - Caution warnings, reconnect notifications */

  /* Primary Action Button */
  --btn-primary: #e5e5e5;         /* rgb(229, 229, 229)- Solid light neutral CTA */
  --btn-primary-text: #0a0a0b;    /* rgb(10, 10, 11)   - High-contrast charcoal text on CTA */
  --btn-primary-hover: #ffffff;   /* Pure white hover */
}
```

### 1.2. Light Mode Color Variables

```css
html.light, [data-theme="light"] {
  --bg-app: #f8fafc;              /* rgb(248, 250, 252)- Soft cool slate canvas */
  --bg-sidebar: #ffffff;          /* Pure white sidebar */
  --bg-card: #ffffff;             /* Pure white container cards */
  --bg-input: #f1f5f9;            /* rgb(241, 245, 249)- Light gray input background */
  --bg-hover: #e2e8f0;            /* rgb(226, 232, 240)- Subtle hover surface */
  --bg-active: #cbd5e1;           /* rgb(203, 213, 225)- Pressed surface */

  --border-subtle: #e2e8f0;       /* 1px light slate divider */
  --border-focus: #cbd5e1;        /* Focused input border */

  --text-primary: #0f172a;        /* rgb(15, 23, 42)   - Deep navy text */
  --text-heading: #0f172a;        /* Deep navy section headings */
  --text-secondary: #475569;      /* rgb(71, 85, 105)  - Slate secondary labels */
  --text-muted: #64748b;          /* rgb(100, 116, 139)- Micro captions */

  --accent-buy: #16a34a;          /* rgb(22, 163, 74)  - High-contrast green */
  --accent-sell: #dc2626;         /* rgb(220, 38, 38)  - High-contrast red */
  --accent-info: #0284c7;         /* rgb(2, 132, 199)  - Deep sky blue */

  --btn-primary: #0f172a;         /* Deep navy button */
  --btn-primary-text: #ffffff;    /* Pure white text on CTA */
  --btn-primary-hover: #1e293b;
}
```

---

## 2. Typography Specification

### 2.1. Font Stacks
- **Interface Body & UI**: `system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif`
- **Monospace Numerical Figures (Financial Numbers)**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace`

### 2.2. Font Scale & Line Heights
| Token | Font Size | Line Height | Letter Spacing | Standard Font Weight |
|---|---|---|---|---|
| `text-[10px]` | 10px (0.625rem) | 14px | +0.05em (uppercase) | 600 (SemiBold) |
| `text-[11px]` | 11px (0.6875rem)| 16px | normal | 500 (Medium) |
| `text-xs` | 12px (0.75rem) | 16px | normal | 500 / 600 |
| `text-sm` | 14px (0.875rem) | 20px | normal | 500 / 600 |
| `text-base` | 16px (1.00rem) | 24px | -0.01em | 600 (SemiBold) |
| `text-lg` | 18px (1.125rem) | 28px | -0.015em | 700 (Bold) |
| `text-xl` | 20px (1.25rem) | 28px | -0.02em | 700 / 800 |
| `text-2xl` | 24px (1.50rem) | 32px | -0.025em | 800 (ExtraBold) |
| `text-3xl` | 30px (1.875rem) | 36px | -0.03em | 900 (Black) |

---

## 3. Spacing & Density System

PipVAULT uses a high-density 4px grid system:

- `space-1` / `p-1` (4px): Micro icon spacing, tight badge padding.
- `space-1.5` / `p-1.5` (6px): Compact button inner padding, small table cells.
- `space-2` / `p-2` (8px): Icon container boxes, grid gap for chip selectors.
- `space-2.5` / `p-2.5` (10px): Action button vertical padding (`py-2.5 px-3.5`).
- `space-3` / `p-3` (12px): Standard form element gap, table row padding.
- `space-4` / `p-4` (16px): Compact card inner padding (`p-4 sm:p-6`).
- `space-5` / `p-5` (20px): Grid gaps between metric cards.
- `space-6` / `p-6` (24px): Standard desktop container padding.

---

## 4. Border Radius (Corner Radii)

- `rounded-lg` (8px / 0.5rem): Small icon boxes, search filter tags, micro chips.
- `rounded-xl` (12px / 0.75rem): Form inputs, action buttons, table cell containers.
- `rounded-2xl` (16px / 1.0rem): Primary cards, modal dialogs, top banner headers.
- `rounded-3xl` (24px / 1.5rem): Hero card containers.
- `rounded-full` (9999px): Avatar pictures, status dots, icon circles.

---

## 5. Elevation & Shadow Tokens

- **Card Shadow**: `box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.5)`
- **Hover Elevation**: `box-shadow: 0 8px 30px -4px rgba(0, 0, 0, 0.7)`
- **Modal Depth**: `box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85)`
- **Emerald Glow**: `filter: drop-shadow(0 0 12px rgba(34, 197, 94, 0.35))`
- **Rose Glow**: `filter: drop-shadow(0 0 12px rgba(239, 68, 68, 0.35))`

---

## 6. Glassmorphism & Backdrop Blurs

- **Card Backdrop Filter**: `backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);`
- **Modal Backdrop Filter**: `backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);`
- **TopBar Header Filter**: `backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);`

---

## 7. Animation Curves & Timings

### 7.1. Framer Motion Variants
- **Page Transitions**:
  ```typescript
  {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -10 },
    transition: { duration: 0.2, ease: 'easeOut' }
  }
  ```
- **Modal Entrances**:
  ```typescript
  {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.95 },
    transition: { duration: 0.15, ease: 'easeOut' }
  }
  ```
- **Button Micro-Interactions**:
  ```typescript
  whileHover={{ scale: 1.02 }}
  whileTap={{ scale: 0.98 }}
  ```

### 7.2. Numeric Count-Up Timing (`useCountUp.ts`)
- **Duration**: `750ms`
- **Curve**: `easeOutCubic`: $f(t) = 1 - (1 - t)^3$
- **Frame Rate**: Driven by browser `requestAnimationFrame` for stutter-free 60fps / 120fps display.
