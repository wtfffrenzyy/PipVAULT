# PipVAULT — Complete Project & File Structure

This document provides an exhaustive map of all directories, source files, assets, server services, and configuration modules comprising the PipVAULT repository.

---

## 1. Directory Tree Overview

```
pipvault/
├── index.html                           # HTML5 entry point with responsive meta tags & font linkages
├── package.json                         # NPM package definition, scripts, and production dependencies
├── tsconfig.json                        # TypeScript strict compiler configuration (target ES2022)
├── vite.config.ts                       # Vite bundler configuration with Tailwind CSS v4 & React plugin
├── metadata.json                        # AI Studio applet capabilities & metadata specification
├── firestore.rules                      # Cloud Firestore security rules with user-isolated RBAC
├── firebase-blueprint.json              # Data models and collection schema blueprints for Firestore
├── firebase.json                        # Firebase deployment configuration
├── server.ts                            # Full-stack Node.js Express server entry point & API router
│
├── server/                              # Backend server service modules
│   ├── driveService.ts                  # Google Drive API v3 operations (folders, permissions, files)
│   ├── sheetsService.ts                 # Google Sheets API v4 operations (tabs, batch get/write, formatters)
│   └── tokenManager.ts                  # Google OAuth2 token lifecycle, refresh logic & session cache
│
├── src/                                 # Frontend client application source code
│   ├── main.tsx                         # React DOM bootstrap entry point
│   ├── App.tsx                          # Root container, router, global modal manager & state coordinator
│   ├── types.ts                         # Complete TypeScript type definitions, interfaces & enums
│   ├── index.css                        # Global CSS, Tailwind v4 imports, CSS theme variables & styling
│   │
│   ├── components/                      # Global UI components, modals, navigation & layout widgets
│   │   ├── Sidebar.tsx                  # Collapsible desktop/tablet navigation sidebar with account switcher
│   │   ├── TopBar.tsx                   # Top header with breadcrumb, theme toggle, sync badge, search trigger
│   │   ├── CommandPalette.tsx           # Quick navigation modal (Cmd+K / Ctrl+K)
│   │   ├── CoachDrawer.tsx              # Slide-over Gemini AI Coach multi-turn interactive chat drawer
│   │   ├── TradeDetailModal.tsx         # Comprehensive trade inspection modal with screenshots & notes
│   │   ├── TradeScreenshotGallery.tsx   # Interactive screenshot carousel with full-screen zoom & tags
│   │   ├── ScreenshotAnnotator.tsx      # Canvas drawing tool for trade chart markup (rects, arrows, text)
│   │   ├── AnimatedGlassNumber.tsx      # Animated count-up numeric displays with glow effects
│   │   ├── LiquidGlassBackground.tsx    # Ambient liquid refraction background mesh with animated shaders
│   │   ├── AuthModal.tsx                # Google Sign-In & Drive integration modal
│   │   ├── AboutModal.tsx               # Application information, architecture & version details modal
│   │   ├── AccountRequiredModal.tsx     # Guard modal requiring active account before adding trades
│   │   ├── ConfirmationModal.tsx        # Generic destructive action confirmation dialog
│   │   ├── ConfirmDeleteModal.tsx       # Specialized delete trade/account verification modal
│   │   ├── ConfirmTradeModal.tsx        # Pre-execution trade submission review & checklist modal
│   │   ├── LandingPage.tsx              # Unauthenticated landing page & promotional showcase
│   │   ├── LandingIntroSequence.tsx     # Cinematic entrance sequence for newly arriving visitors
│   │   ├── LoginGate.tsx                # High-security authentication gate screen
│   │   ├── PageTransition.tsx           # Framer motion wrapper for fluid page-to-page transitions
│   │   ├── FloatingChatbotWidget.tsx    # Floating quick-access trigger button for AI coach
│   │   ├── PipVaultLogo.tsx             # Primary branding vector SVG component
│   │   ├── SurgexLogo.tsx               # Legacy / alternative branding vector SVG component
│   │   ├── FrenzyLogo.tsx               # Brand emblem vector SVG component
│   │   │
│   │   └── views/                       # The 17 primary views / pages of the application
│   │       ├── OverviewView.tsx         # Dashboard overview: account equity, win rate, recent trades, metrics
│   │       ├── TradesView.tsx           # Trade journal table with search, filters, pagination, batch delete, CSV/PDF
│   │       ├── AddTradeView.tsx         # Comprehensive multi-step trade logger with live risk calculator
│   │       ├── AnalyticsView.tsx        # Statistical deep-dive: equity curves, PnL distribution, R:R charts
│   │       ├── CalendarView.tsx         # Interactive monthly trading calendar with daily PnL & win/loss days
│   │       ├── PsychologyView.tsx       # Emotional discipline dashboard (FOMO, Greed, Fear, Stress charts)
│   │       ├── MindsetLogsView.tsx      # Pre/post-market psychology journal logs with mood meters
│   │       ├── SetupsView.tsx           # Strategy playbook & setup library with win-rate performance breakdown
│   │       ├── TradingPlanView.tsx      # Rules of engagement: max risk %, max daily trades, checklist rules
│   │       ├── JournalView.tsx          # Freeform markdown trade daily journal entries
│   │       ├── PropFirmView.tsx         # Prop-firm challenge dashboard (daily loss, max drawdown, target progress)
│   │       ├── AccountsView.tsx         # Multi-account manager: add, switch, edit, and delete trading accounts
│   │       ├── GoalsView.tsx            # Milestones and accountability checklist tracker
│   │       ├── ChatbotView.tsx          # Dedicated full-page AI trading coach & journal audit terminal
│   │       ├── NewsView.tsx             # Economic calendar & high-impact financial news radar
│   │       ├── SettingsView.tsx         # User profile, Drive sync status, theme, Gemini key, CSV/JSON export
│   │       └── AdminConsoleView.tsx     # System diagnostic console: sync state, latency, cache inspector
│   │
│   ├── services/                        # Service layer: data persistence, APIs & external protocols
│   │   ├── repository.ts                # Central LocalRepository: state management, local cache, sync queues
│   │   ├── apiClient.ts                 # HTTP client for all backend `/api/*` endpoints
│   │   ├── firebase.ts                  # Firebase Auth & Firestore client SDK initialization
│   │   ├── googleAuth.ts                # Client-side Google OAuth2 token handling & profile retrieval
│   │   ├── googleDrive.ts               # Client-side fallback Google Drive REST client
│   │   ├── googleSheets.ts              # Client-side fallback Google Sheets REST client
│   │   ├── geminiKey.ts                 # Client-side Gemini API key storage & verification service
│   │   └── newsService.ts               # Financial market news & economic events aggregator
│   │
│   └── utils/                           # Pure utility functions, math engines & formatting helpers
│       ├── calculations.ts              # Financial calculations: PnL, R:R, Win Rate, Drawdown, Lot Size
│       ├── csvExport.ts                 # RFC 4180 CSV serializer with UTF-8 BOM encoding for trade array
│       ├── dailyQuotes.ts               # Motivational trading discipline & psychology quotes
│       ├── motionVariants.ts            # Reusable Framer Motion animation variants & transitions
│       ├── pdfReport.ts                 # Client-side PDF trade summary generator using jsPDF
│       ├── sampleData.ts                # Initial demo trading records, setups, accounts, and plans
│       ├── useCountUp.ts                # High-performance requestAnimationFrame numeric count-up hook
│       └── uuid.ts                      # Fast RFC4122 compliant UUID v4 generator
│
└── uploads/                             # Local server-side asset directory
    └── screenshots/                     # Cached trade screenshot files
```

---

## 2. Component-to-View Architecture Mapping

| ActiveView Key | View Component | Core Purpose | Key Child Components |
|---|---|---|---|
| `'overview'` | `OverviewView.tsx` | Main dashboard summary & metrics | `AnimatedGlassNumber`, Recharts graphs, Recent trades list |
| `'trades'` | `TradesView.tsx` | Searchable trade log table | `TradeDetailModal`, CSV/PDF export buttons, Bulk action bar |
| `'add-trade'` | `AddTradeView.tsx` | Live risk engine & trade entry form | `TradeScreenshotGallery`, `ScreenshotAnnotator`, Sizing sliders |
| `'analytics'` | `AnalyticsView.tsx` | Advanced charts & distribution | Recharts Cumulative PnL, Win/Loss ratios, Setup performance |
| `'calendar'` | `CalendarView.tsx` | Day-by-day PnL monthly calendar | Day cells, Daily trade modal inspector |
| `'psychology'` | `PsychologyView.tsx` | Behavioral metrics & discipline radar | Emotion frequency meters, Stress vs PnL scatter |
| `'mindset-logs'`| `MindsetLogsView.tsx` | Pre/post trading mental logs | Sentiment selectors, Markdown note editor |
| `'setups'` | `SetupsView.tsx` | Strategy playbook library | Setup card grid, Rules editor, Setup win-rate badges |
| `'trading-plan'`| `TradingPlanView.tsx` | Rules of engagement & daily checklists| Rule toggles, Max drawdown configuration |
| `'journal'` | `JournalView.tsx` | Markdown daily trade diary | Daily journal log entries, Tag filters |
| `'prop-firm'` | `PropFirmView.tsx` | Evaluation & funded challenge tracker | Live Drawdown bar, Daily Loss gauge, Target rings |
| `'accounts'` | `AccountsView.tsx` | Multiple trading account portfolio | Account cards, Balance editor, Active selector |
| `'goals'` | `GoalsView.tsx` | Trader goal progression & milestones | Checkable goal cards, Category filter |
| `'chatbot'` | `ChatbotView.tsx` | Dedicated AI coach conversation | Multi-turn chat bubble list, Trade audit context card |
| `'news'` | `NewsView.tsx` | Market news & high-impact radar | Economic event list, Currency filters, Impact badges |
| `'settings'` | `SettingsView.tsx` | Settings, sync status, Gemini key, CSV export | Drive status card, CSV Export button, JSON backup/restore |
| `'admin'` | `AdminConsoleView.tsx` | Diagnostic & sync queue inspector | Sync sequence counter, Pending change list, Health checks |

---

## 3. Data Flow & Communication Lifecycle

1. **User Action**: The trader logs a trade in `AddTradeView.tsx`.
2. **Local State Mutation**: `repository.addTrade(trade)` is called.
3. **Optimistic Local Update**: The trade is added to `this.trades`, accounts are recalculated in memory, and the change is immediately saved to `LocalStorage`.
4. **Subscription Trigger**: All React views subscribed via `repository.subscribe()` re-render instantaneously.
5. **Backend Queueing**:
   - `apiClient.createTrade(trade, spreadsheetId)` fires an asynchronous POST request to `/api/trades`.
   - The Express server calls `sheetsService.appendRowToTab('Trades', row)`.
   - Simultaneously, if Firebase Firestore is active, `saveUserWorkspaceToFirestore()` debounces and syncs the document.
6. **Error Recovery**: If offline or if the Google token expires, the change remains queued in `pendingChanges` and triggers a visible reconnection prompt banner without blocking UI interaction.
