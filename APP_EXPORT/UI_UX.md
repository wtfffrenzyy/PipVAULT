# PipVAULT — UI & UX Design Architecture

This document details the interface architecture, visual language, component aesthetics, responsive behaviors, and micro-interactions of PipVAULT.

---

## 1. Visual Philosophy: Institutional Terminal Aesthetic

PipVAULT is designed with a **hyper-dense, distraction-free institutional aesthetic**. It prioritizes high information density, crisp typography, and visual feedback over decorative clutter:

- **Dark-First Terminal Canvas**: Built around deep neutral charcoal tones (`#0a0a0b`, `#131315`, `#18181b`) that minimize eye fatigue during extended trading sessions.
- **Glassmorphic Depth (Frosted Slate)**: Controlled backdrop blurring (`backdrop-blur-md`, `backdrop-blur-xl`) paired with razor-thin 1px translucent borders (`rgba(255, 255, 255, 0.08)`).
- **Zero-Pill Discipline & Professional Hierarchy**: Critical data points (PnL, R:R, lot size, confidence) are given structured geometric badges and tabular monospace layouts rather than rounded toy-like pills.
- **Dual-Mode High-Contrast Fidelity**: Seamless transition between the default dark terminal mode and a high-contrast daylight mode (`#f8fafc` canvas, `#ffffff` cards, crisp `#0f172a` typography).

---

## 2. Core Layout & Viewport Architecture

The viewport layout consists of three primary zones:

```
+-----------------------------------------------------------------------------------------+
|                                    TOP BAR (TopBar.tsx)                                 |
|  [Logo] [Mobile Toggle]  |  [Active Breadcrumb]  |  [Sync Status] [Theme] [Cmd+K] [User]|
+-----------------------------------------------------------------------------------------+
|      SIDEBAR      |                                MAIN CONTENT                         |
|   (Sidebar.tsx)   |                              (App.tsx <main>)                       |
|                   |                                                                     |
| [Account Switcher]|  +---------------------------------------------------------------+  |
|                   |  |                       PAGE HEADER BANNER                      |  |
| - Overview        |  |  [Icon] [Page Title & Breadcrumb]     [Quick Action Buttons]  |  |
| - Trade Log       |  +---------------------------------------------------------------+  |
| - Add Trade       |                                                                     |
| - Analytics       |  +-----------------------------+ +-------------------------------+  |
| - Calendar        |  |                             | |                               |  |
| - Psychology      |  |     STAT METRIC CARDS       | |        STAT METRIC CARDS      |  |
| - Mindset Logs    |  |                             | |                               |  |
| - Playbook Setups |  +-----------------------------+ +-------------------------------+  |
| - Trading Plan    |                                                                     |
| - Journal Notes   |  +---------------------------------------------------------------+  |
| - Prop Firm Hub   |  |                                                               |  |
| - Accounts        |  |                PRIMARY WORKSPACE (TABLE / CHARTS)             |  |
| - Goals           |  |                                                               |  |
| - AI Coach Chat   |  +---------------------------------------------------------------+  |
| - News Radar      |                                                                     |
| - Settings        |                                                                     |
|                   |                                                                     |
| [Cloud Sync Card] |                                                                     |
+-------------------+---------------------------------------------------------------------+
|                 MOBILE NAVIGATION BAR (Fixed bottom on screens < 768px)                 |
+-----------------------------------------------------------------------------------------+
```

### 2.1. Persistent Sidebar (`Sidebar.tsx`)
- **Width**: `w-64` (256px) on desktop (`md:` breakpoint and above).
- **Background**: `#131315` in dark mode, `#ffffff` in light mode.
- **Border**: Right border `1px solid rgba(255, 255, 255, 0.08)`.
- **Top Section**: Logo badge with branding vector + Active Trading Account Selector dropdown.
- **Navigation Groups**:
  - *Core Hub*: Overview, Trades, Add Trade (+ hotkey hint), Analytics, Calendar.
  - *Discipline & Mental*: Psychology, Mindset Logs, Playbook Setups, Trading Plan, Journal.
  - *Risk & Growth*: Prop Firm Hub, Accounts, Goals, AI Coach, Market News.
  - *System*: Settings, Cloud Sync Status, Logout.
- **Mobile Mode**: Off-canvas drawer sliding in from left with smooth Framer Motion `x: -100%` to `x: 0` transition, backed by a darkened overlay (`bg-slate-900/60 backdrop-blur-xs`).

### 2.2. Dynamic Header TopBar (`TopBar.tsx`)
- **Height**: `h-16` (64px).
- **Background**: `#131315/80` with `backdrop-blur-md` for translucent scroll-under content.
- **Left**: Mobile sidebar toggle button (hamburger icon) + current active view title.
- **Center**: Active account equity chip with live PnL color coding.
- **Right**:
  - Global Command Palette trigger button (`Cmd+K` / `Ctrl+K`).
  - Google Drive / Cloud Sync pulse indicator (Green: Synced, Yellow: Syncing, Red: Reconnect Required).
  - Dark / Light mode toggle button (Sun / Moon).
  - Trader Profile Avatar with online status dot.

### 2.3. Mobile Bottom Bar
- Displayed exclusively on viewports `< 768px`.
- Fixed to bottom (`fixed bottom-0 left-0 right-0 z-40`).
- 5 primary quick-access actions: Overview, Trades, Add Trade (elevated accent button), Analytics, and Settings.

---

## 3. Surface Styles, Glass Effects & Card Design

PipVAULT utilizes tailored CSS utility classes declared in `src/index.css`:

```css
/* Glass Card Baseline */
.glass-card {
  background-color: rgba(24, 24, 27, 0.7);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.5);
}

/* Glass Card Interactive Hover */
.glass-card-hover {
  transition: transform 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
}
.glass-card-hover:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 255, 255, 0.15);
  box-shadow: 0 8px 30px -4px rgba(0, 0, 0, 0.7);
}

/* Glass Input Field */
.glass-input {
  background-color: #1f1f23;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #ffffff;
  border-radius: 0.75rem; /* 12px */
  padding: 0.625rem 0.875rem;
  font-size: 0.8125rem; /* 13px */
  transition: border-color 150ms ease, box-shadow 150ms ease;
}
.glass-input:focus {
  outline: none;
  border-color: rgba(255, 255, 255, 0.2);
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.05);
}
```

---

## 4. Typography & Hierarchy

PipVAULT uses the system native font stack prioritizing performance and low latency:
`system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif`

For financial numbers, balances, prices, lot sizes, and risk ratios, it enforces **tabular monospace numerals**:
`font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;`

### Type Scale Breakdown
| Class | Size | Weight | Usage |
|---|---|---|---|
| `text-[10px]` | 10px | Medium (500) | Micro labels, session badges, table column headers |
| `text-xs` | 12px | Regular (400) / SemiBold (600) | Secondary body text, form field labels, timestamps |
| `text-sm` | 14px | Medium (500) / Bold (700) | Primary table row text, card descriptions, button text |
| `text-base` | 16px | SemiBold (600) / Bold (700) | Section subheadings, card titles, instrument symbols |
| `text-lg` | 18px | Bold (700) | Modal headers, metric card labels |
| `text-xl` | 20px | ExtraBold (800) | Page titles, primary KPI numbers |
| `text-2xl` | 24px | ExtraBold (800) | Account balance counter, monthly net PnL |
| `text-3xl` | 30px | Black (900) | Hero dashboard statistics, landing sequence headline |

---

## 5. Color Palette & Semantic Roles

### Dark Theme (Default)
| Token Name | Hex / RGBA | Role / Usage |
|---|---|---|
| `bg-app` | `#0a0a0b` | Main viewport canvas backdrop |
| `bg-sidebar` | `#131315` | Fixed navigation sidebar and top header bar |
| `bg-card` | `#18181b` | Primary card and table container surfaces |
| `bg-input` | `#1f1f23` | Form inputs, select dropdowns, search boxes |
| `bg-hover` | `#26262b` | Button and table row hover states |
| `border-subtle` | `rgba(255, 255, 255, 0.08)` | Standard 1px divider and card hairline |
| `border-focus` | `rgba(255, 255, 255, 0.15)` | Active and focused element boundaries |
| `accent-buy` / `WIN` | `#22c55e` (Emerald) | Long entries, winning trades, positive PnL |
| `accent-sell` / `LOSS`| `#ef4444` (Rose) | Short entries, losing trades, negative PnL, drawdowns |
| `accent-info` / `BE` | `#38bdf8` (Cyan) | Breakeven trades, cloud sync info, tooltips |
| `accent-warn` | `#f59e0b` (Amber) | Unsaved changes, reconnect required, risk warning |
| `btn-primary` | `#e5e5e5` | Primary call-to-action button (solid light slate) |
| `btn-primary-text` | `#0a0a0b` | High-contrast black text on primary button |

### Light Theme
| Token Name | Hex | Role / Usage |
|---|---|---|
| `bg-app` | `#f8fafc` | Clean bright daylight canvas |
| `bg-sidebar` | `#ffffff` | Clean white sidebar with subtle shadow |
| `bg-card` | `#ffffff` | Elevated pure white cards with `#e2e8f0` borders |
| `bg-input` | `#f1f5f9` | Light slate input boxes |
| `text-primary` | `#0f172a` | Deep navy charcoal text |
| `text-secondary`| `#475569` | Mid-slate labels and subtitles |
| `border-subtle` | `#e2e8f0` | Crisp daylight hairlines |

---

## 6. Button Design System

PipVAULT standardizes buttons across 4 functional tiers:

1. **Primary Action Button** (`bg-[#e5e5e5] text-[#0a0a0b] hover:bg-white`):
   - Used for main confirmations: "Save Trade", "Export Trades to CSV", "Save Key".
   - Padding: `py-2.5 px-4`, font: `font-bold text-xs`, border radius: `rounded-xl` (12px).
   - Motion: `whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}`.

2. **Secondary Neutral Button** (`bg-[#1f1f23] text-white hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)]`):
   - Used for non-primary options: "Backup to Drive", "Manual Sync", "Cancel".
   - Subtle 1px border with hover background brightening.

3. **Accent Success / CSV Button** (`bg-[#22c55e] hover:bg-[#16a34a] text-black font-bold`):
   - Used for positive external data actions like the dedicated CSV trade exporter.

4. **Destructive Button** (`bg-[#ef4444]/10 hover:bg-[#ef4444] text-[#ef4444] hover:text-white border border-[#ef4444]/20`):
   - Used for deleting trades, resetting databases, or removing accounts.

---

## 7. Animation & Motion Design

All animated transitions are driven by **Framer Motion (`motion/react`)**:

- **Page Transitions**: Each active view is wrapped in `<AnimatePresence mode="wait">` with initial `{ opacity: 0, y: 10 }`, animate `{ opacity: 1, y: 0 }`, and exit `{ opacity: 0, y: -10 }` at duration `0.2s easeOut`.
- **Numeric Count-Ups (`AnimatedGlassNumber.tsx`)**: Balances and PnL metrics smoothly animate from previous value to new target using a custom `easeOutCubic` curve (`1 - (1-t)^3`) over `750ms`.
- **Live Background Shaders (`LiquidGlassBackground.tsx`)**: Organic floating ambient gradient mesh blobs rotating on continuous 18–25 second loops.
- **Card Entrance Stagger**: Metric cards load with staggered delays (`0.05s`, `0.1s`, `0.15s`) to provide a fluid, orchestrated entrance.
