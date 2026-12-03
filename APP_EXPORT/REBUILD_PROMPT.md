# Master Rebuild Prompt for AI Coding Agent

> **Instructions for the AI Coding Agent**: You are tasked with building **PipVAULT** — a complete, production-grade, institutional trading journal, risk engine, and AI performance coach web application from absolute scratch. Follow the exact technical architecture, user experience, financial calculations, state management, and file layout specified below.

---

```markdown
Build a comprehensive, full-stack trading journal, risk calculator, and AI coach application named "PipVAULT".

### 1. High-Level Concept & Core Features
The app is built for financial market traders (Forex, Gold/XAUUSD, Crypto, Indices, Stocks, Futures). It must combine:
1. Deep Execution Logging: Record entry, exit, stop loss, take profit, lot size, position size, leverage, execution time, and asset class. Automatically calculate Dollar Risk, Dollar Reward, R:R ratio, Realized R-Multiple, Net Dollar PnL, and Result (WIN / LOSS / BE).
2. Live Pre-Trade Risk Engine: Form that dynamically calculates required lot size based on account balance and risk percentage, preventing oversizing and rule violations before order execution.
3. Multi-Account & Prop-Firm Hub: Track multiple funded, evaluation, and personal accounts simultaneously. Track daily drawdown limits, maximum overall drawdown, and profit target progression rings.
4. AI Performance Coach (Google Gemini): An integrated AI coach with multimodal trade screenshot analysis, real-time strategy critiques, behavioral flaw detection (FOMO, revenge trading, moving stop losses), and multi-turn conversational chat.
5. Multi-Tier Persistence Architecture:
   - Primary DB: Bi-directional synchronization with a 7-tab Google Spreadsheet ("PipVAULT Trading Database").
   - Asset Storage: Automatic Google Drive folder hierarchy (`PipVAULT / Screenshots`, `PipVAULT / Backups`, `PipVAULT / Exports`, `PipVAULT / Reports`).
   - Authentication & User Isolation: Firebase Auth and Firestore document storage (`/users/{userId}`) strictly isolated per user UID.
   - Offline-First: Client-side LocalStorage cache partitioned by UID (`pipvault_user_data_v5_{uid}`) providing instant 0ms optimistic UI rendering with an asynchronous sync queue.
6. Universal Portability:
   - One-click CSV export with UTF-8 BOM encoding for Microsoft Excel, Apple Numbers, and Google Sheets.
   - Full workspace JSON backup and restore.
   - Downloadable PDF performance summary reports generated via jsPDF.

---

### 2. Tech Stack & Dependencies
- Frontend: React 19 (`react`, `react-dom`), TypeScript 5.8, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion (`motion/react`), Lucide React icons (`lucide-react`), Recharts (`recharts` v3), jsPDF (`jspdf`), React Markdown (`react-markdown`).
- Backend Server: Node.js 20+, Express (`express`), TSX (`tsx`), ESBuild (`esbuild`), Dotenv (`dotenv`).
- AI Engine: `@google/genai` TypeScript SDK (supporting `gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash`).
- Google APIs: Google OAuth2, Google Drive API v3, Google Sheets API v4.
- Firebase: Firebase v12 SDK (`firebase/app`, `firebase/auth`, `firebase/firestore`).
- Build Tool: Vite 6 with server-side proxy mounted in `server.ts`.

---

### 3. UI/UX Design System & Aesthetics
- Visual Philosophy: Dark-first institutional trading terminal aesthetic with a high-contrast daylight mode.
- Dark Palette:
  - App Canvas: `#0a0a0b`
  - Sidebar & TopBar: `#131315`
  - Container Cards: `#18181b`
  - Form Inputs: `#1f1f23`
  - Interactive Hover: `#26262b`
  - Hairline Borders: `1px solid rgba(255, 255, 255, 0.08)`
  - Active/Focused Borders: `rgba(255, 255, 255, 0.15)`
  - Buy / Win Accent: `#22c55e` (Emerald) with soft drop shadow glow
  - Sell / Loss Accent: `#ef4444` (Rose) with soft drop shadow glow
  - Info / Breakeven Accent: `#38bdf8` (Cyan)
  - Warning Accent: `#f59e0b` (Amber)
  - Primary Action Button: Solid light slate `#e5e5e5` with crisp `#0a0a0b` black text, hover `#ffffff`.
- Light Palette:
  - Canvas: `#f8fafc`, Sidebar/Cards: `#ffffff`, Inputs: `#f1f5f9`, Text: `#0f172a`, Borders: `#e2e8f0`.
- Glassmorphic Cards: `.glass-card` using `backdrop-filter: blur(12px)` and 1px border.
- Typography: System UI font for general text; strict monospace tabular numbers (`font-mono`) for all prices, balances, PnL, and lot sizes.
- Animations: Framer motion view transitions (`opacity: 0, y: 10` -> `opacity: 1, y: 0`), count-up balance numbers with `requestAnimationFrame` over 750ms.

---

### 4. Application Architecture & File Layout
Implement the following exact file layout:

```
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server.ts
├── firestore.rules
├── firebase-blueprint.json
├── server/
│   ├── driveService.ts
│   ├── sheetsService.ts
│   └── tokenManager.ts
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types.ts
    ├── index.css
    ├── components/
    │   ├── Sidebar.tsx
    │   ├── TopBar.tsx
    │   ├── CommandPalette.tsx
    │   ├── CoachDrawer.tsx
    │   ├── TradeDetailModal.tsx
    │   ├── TradeScreenshotGallery.tsx
    │   ├── ScreenshotAnnotator.tsx
    │   ├── AnimatedGlassNumber.tsx
    │   ├── LiquidGlassBackground.tsx
    │   ├── AuthModal.tsx
    │   ├── AboutModal.tsx
    │   ├── AccountRequiredModal.tsx
    │   ├── ConfirmationModal.tsx
    │   ├── ConfirmDeleteModal.tsx
    │   ├── ConfirmTradeModal.tsx
    │   ├── LandingPage.tsx
    │   ├── LandingIntroSequence.tsx
    │   ├── LoginGate.tsx
    │   ├── PageTransition.tsx
    │   ├── FloatingChatbotWidget.tsx
    │   └── PipVaultLogo.tsx
    ├── components/views/
    │   ├── OverviewView.tsx
    │   ├── TradesView.tsx
    │   ├── AddTradeView.tsx
    │   ├── AnalyticsView.tsx
    │   ├── CalendarView.tsx
    │   ├── PsychologyView.tsx
    │   ├── MindsetLogsView.tsx
    │   ├── SetupsView.tsx
    │   ├── TradingPlanView.tsx
    │   ├── JournalView.tsx
    │   ├── PropFirmView.tsx
    │   ├── AccountsView.tsx
    │   ├── GoalsView.tsx
    │   ├── ChatbotView.tsx
    │   ├── NewsView.tsx
    │   ├── SettingsView.tsx
    │   └── AdminConsoleView.tsx
    ├── services/
    │   ├── repository.ts
    │   ├── apiClient.ts
    │   ├── firebase.ts
    │   ├── googleAuth.ts
    │   ├── googleDrive.ts
    │   ├── googleSheets.ts
    │   ├── geminiKey.ts
    │   └── newsService.ts
    └── utils/
        ├── calculations.ts
        ├── csvExport.ts
        ├── dailyQuotes.ts
        ├── motionVariants.ts
        ├── pdfReport.ts
        ├── sampleData.ts
        ├── useCountUp.ts
        └── uuid.ts
```

---

### 5. Detailed Component & Service Requirements

1. **State Store (`src/services/repository.ts`)**:
   - Single observable repository class `LocalRepository` with in-memory arrays for `trades`, `accounts`, `setups`, `plan`, `goals`, `psychLogs`, `journals`, and `metadata`.
   - Subscriber listener pattern (`subscribe(fn)`) triggering immediate React re-renders.
   - Synchronous persistence to `localStorage.setItem('pipvault_user_data_v5_' + uid, json)`.
   - Background queue (`pendingChanges` Map) for offline mutation buffering.
   - Automatic cascade deletion: deleting an account cascades to delete its associated trades, mindset logs, and purges linked chart screenshot files from Google Drive.

2. **CSV Export Utility (`src/utils/csvExport.ts`)**:
   - Export function `exportTradesToCSV(trades: Trade[], filename?: string)`
   - Formats 37 RFC 4180-compliant columns (ID, Date, Time, Instrument, Direction, Entry, Exit, SL, TP, Lots, Risk $, R-Multiple, Net PnL, Result, Setup, Session, Timeframe, Notes, Psychology tags).
   - Properly escapes internal quotes (`""`) and wraps cells in quotes.
   - Prepends UTF-8 BOM (`\uFEFF`) so Microsoft Excel and Apple Numbers parse UTF-8 characters without corruption.
   - Creates a browser Blob download link with automated naming: `pipvault_trades_backup_YYYY-MM-DD.csv`.

3. **Trade Entry & Risk Engine (`AddTradeView.tsx`)**:
   - Form for Instrument, Asset Class, Direction (BUY/SELL), Entry Price, Exit Price, SL, TP, Lot Size, Account Selection, Setup selection, Session, Timeframe, Emotion ratings (1-5), and Mistakes checklist.
   - Live visual calculator: Shows Dollar Risk, Dollar Reward, R:R ratio, and Account Risk percentage as the user types prices.
   - Screenshots: Dropzone allowing image upload, stage categorization (`Before Entry`, `Entry`, `During`, `Exit`), and canvas annotation markup.

4. **Trades View (`TradesView.tsx`)**:
   - Search bar and multi-dimensional filter bar (Asset Class, Direction, Result, Setup, Session).
   - Paginated / virtualized table with clickable rows opening `TradeDetailModal`.
   - Bulk selection checkboxes with batch delete action.
   - CSV Export button and PDF Performance Report button.

5. **Settings View (`SettingsView.tsx`)**:
   - Google Drive connection card showing linked spreadsheet URL, drive directory link, and last sync timestamp.
   - "Database Actions" grid including:
     - "Manual Sync (Backend & Cloud)"
     - "Backup to Drive (Backups/)"
     - "Restore from Cloud"
     - "Export Trades (CSV)"
     - "Export Local JSON"
     - "Export to Drive (Exports/)"
     - "Import JSON File"
   - Dedicated "Journal Export & External Backup" card detailing CSV spreadsheet download and JSON state export.
   - Gemini API Key configuration card with live "Test Connection" button (`POST /api/ai/verify-key`) and preferred model dropdown.
   - Dark / Light mode selector.
   - Trader display name and preset avatar selector.

6. **Prop Firm Hub (`PropFirmView.tsx`)**:
   - Visual Daily Loss Bar showing current day PnL versus the account's daily loss threshold.
   - Max Drawdown gauge tracking trailing drawdown buffer.
   - Profit target progress bar and minimum trading day counter.

7. **AI Performance Coach (`CoachDrawer.tsx` & `ChatbotView.tsx`)**:
   - Integrated with backend route `POST /api/ai/chat`.
   - Context injection: Automatically provides active account equity, recent trade history, and current trading plan rules to Gemini AI.
   - Trade Audit Mode: When launched from a specific trade, prompt focuses on that trade's execution, R:R adherence, and psychology flags.

8. **Backend API (`server.ts` & `server/`)**:
   - Google OAuth2 routes: `/api/auth/google/url`, `/api/auth/google/callback`, `/api/auth/google/token`.
   - Google Sheets synchronization routes: `/api/sync/all`, `/api/sync/batch`, `/api/trades`, `/api/accounts`, `/api/setups`, `/api/psychology`, `/api/journals`, `/api/goals`, `/api/plan`.
   - AI endpoints: `/api/ai/chat`, `/api/ai/critique`, `/api/ai/verify-key`.
   - Google Drive folder management (`server/driveService.ts`) and multi-tab spreadsheet formatting (`server/sheetsService.ts`).
   - Token refresh handling (`server/tokenManager.ts`).

---

### 6. Verification & Quality Standards
- Strict TypeScript compilation with 0 errors (`npm run lint`).
- Clean production build via `npm run build` (`vite build` + `esbuild server.ts`).
- Fully functional offline demo mode using sample data (`src/utils/sampleData.ts`) if the user chooses not to log into Google immediately.
```
