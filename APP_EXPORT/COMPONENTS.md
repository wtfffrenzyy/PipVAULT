# PipVAULT — Comprehensive Component Documentation

This document catalogs every major UI component, view, modal, and drawer in PipVAULT with their functional descriptions, TypeScript prop interfaces, internal states, user interactions, and dependencies.

---

## 1. Top-Level Layout & Navigation Components

### 1.1. `Sidebar.tsx`
- **Location**: `src/components/Sidebar.tsx`
- **Purpose**: Persistent navigation sidebar housing the account switcher, 17 view routing items, cloud sync status card, and Google login triggers.
- **Props**:
  ```typescript
  interface SidebarProps {
    activeView: ActiveView;
    setActiveView: (view: ActiveView) => void;
    accounts: Account[];
    activeAccount: Account;
    onSelectAccount: (accountId: string) => void;
    metadata: AppMetadata;
    syncStatus: SyncStatus;
    isMobileOpen: boolean;
    onCloseMobile: () => void;
    onOpenAuthModal: () => void;
    onOpenAboutModal: () => void;
    onTriggerSync: () => Promise<{ success: boolean; message: string }> | void;
    onConnectGoogle: () => void;
  }
  ```
- **Key Interactions**:
  - Clicking any navigation item updates the active view and closes the mobile drawer if open.
  - Dropdown menu allows switching between active funded/evaluation/personal trading accounts.
  - Quick-sync button triggers a manual Google Sheets & Drive synchronization cycle.
- **Dependencies**: `motion/react`, `lucide-react`, `src/types.ts`.

### 1.2. `TopBar.tsx`
- **Location**: `src/components/TopBar.tsx`
- **Purpose**: Top horizontal control header displaying the active view title, active account balance chip, sync status badge, command palette shortcut button, and theme switch.
- **Props**:
  ```typescript
  interface TopBarProps {
    activeView: ActiveView;
    setActiveView: (view: ActiveView) => void;
    accounts: Account[];
    activeAccount: Account;
    onSelectAccount: (accountId: string) => void;
    syncStatus: SyncStatus;
    metadata: AppMetadata;
    theme: 'dark' | 'light';
    setTheme: (theme: 'dark' | 'light') => void;
    onOpenCommandPalette: () => void;
    onToggleMobileSidebar: () => void;
    onOpenAuthModal: () => void;
    onTriggerSync: () => void;
  }
  ```
- **Key Interactions**:
  - Click on "Search or jump to... (Cmd+K)" opens `CommandPalette`.
  - Sun/Moon icon toggles the app theme between dark and light mode.
  - Click on the account balance chip opens the account selector.
- **Dependencies**: `lucide-react`, `src/types.ts`.

### 1.3. `CommandPalette.tsx`
- **Location**: `src/components/CommandPalette.tsx`
- **Purpose**: Keyboard-driven modal spotlight (`Cmd+K` / `Ctrl+K`) for jumping to any view, filtering trades, logging a new position, or initiating AI audits.
- **Props**:
  ```typescript
  interface CommandPaletteProps {
    isOpen: boolean;
    onClose: () => void;
    onNavigate: (view: ActiveView) => void;
    trades: Trade[];
    onSelectTrade: (trade: Trade) => void;
    onOpenCoach: (trade?: Trade | null, prompt?: string) => void;
  }
  ```
- **Key Interactions**:
  - Global `keydown` event listener detects `Cmd+K`, `Ctrl+K`, and `Escape`.
  - Arrow keys (`ArrowUp`, `ArrowDown`) navigate suggestions; `Enter` executes action.
  - Search query filters both navigation routes and recent trades simultaneously.

### 1.4. `CoachDrawer.tsx`
- **Location**: `src/components/CoachDrawer.tsx`
- **Purpose**: Slide-over AI chat panel accessible from anywhere in the application. Provides multi-turn trading critiques, review of selected trade setups, and risk coaching.
- **Props**:
  ```typescript
  interface CoachDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    selectedTrade?: Trade | null;
    initialPrompt?: string;
    trades: Trade[];
    activeAccount: Account;
    plan: TradingPlan;
  }
  ```
- **Key Interactions**:
  - Automatically loads the selected trade's metrics into the AI prompt context if triggered from a trade card.
  - Users can select the Gemini model (`gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash`).
  - Supports Markdown rendering of AI responses, including code blocks, checklists, and bulleted takeaways.
- **Dependencies**: `react-markdown`, `motion/react`, `src/services/apiClient.ts`, `src/services/geminiKey.ts`.

---

## 2. Modals & Overlay Components

### 2.1. `TradeDetailModal.tsx`
- **Location**: `src/components/TradeDetailModal.tsx`
- **Purpose**: Full-screen inspection modal for an individual trade record, showing execution timeline, PnL, R:R, setup rules followed, psychology ratings, notes, and screenshot gallery.
- **Props**:
  ```typescript
  interface TradeDetailModalProps {
    trade: Trade | null;
    onClose: () => void;
    onEdit?: (trade: Trade) => void;
    onDelete?: (id: string) => void;
    onAskCoach?: (trade: Trade) => void;
  }
  ```
- **Key Interactions**:
  - "Audit with AI" button launches `CoachDrawer` with the trade pre-loaded.
  - "Delete Trade" triggers confirmation dialog.
  - Clicking screenshots opens the zoomable viewer.

### 2.2. `TradeScreenshotGallery.tsx` & `ScreenshotAnnotator.tsx`
- **Location**: `src/components/TradeScreenshotGallery.tsx`, `src/components/ScreenshotAnnotator.tsx`
- **Purpose**: Manages multi-screenshot uploads categorized by trade stage (`Before Entry`, `Entry`, `During`, `Exit`) with an embedded canvas drawing tool to annotate chart patterns, support/resistance levels, and entry candles.
- **Key Features**:
  - Canvas drawing tools: Freehand brush, rectangle outline, directional arrow, text label, and color picker.
  - Export annotated image as base64 data URL for Google Drive storage.

### 2.3. `AnimatedGlassNumber.tsx`
- **Location**: `src/components/AnimatedGlassNumber.tsx`
- **Purpose**: Smoothly animates numeric transitions for currency balances, win rates, and profit targets using `requestAnimationFrame`.
- **Props**:
  ```typescript
  interface AnimatedGlassNumberProps {
    value: number;
    formatOptions?: Intl.NumberFormatOptions;
    prefix?: string;
    suffix?: string;
    glow?: 'green' | 'red' | 'neutral' | string;
    className?: string;
    duration?: number;
  }
  ```
- **Dependencies**: `src/utils/useCountUp.ts`.

---

## 3. The 17 Primary Views

### 3.1. `OverviewView.tsx`
- **Purpose**: Central command center providing quick statistical health check.
- **Sections**:
  - Hero Equity & Net PnL card with dynamic glow.
  - Performance KPI grid: Win Rate %, Profit Factor, Average R:R, Total Trades count.
  - Interactive Equity Growth Chart powered by Recharts `AreaChart`.
  - Recent Trades table with instant modal preview triggers.
  - Daily mindset quote banner.

### 3.2. `TradesView.tsx`
- **Purpose**: Primary trading journal table with extensive filtering and batch operations.
- **Features**:
  - Filter by Asset Class, Direction (BUY/SELL), Result (WIN/LOSS/BE), Setup, and Session.
  - Search bar filtering by Instrument, tags, or execution notes.
  - Bulk Selection: Select multiple trades to delete in a single batch.
  - Export Actions: One-click CSV Export and downloadable PDF Performance Report via jsPDF.

### 3.3. `AddTradeView.tsx`
- **Purpose**: Institutional trade entry form paired with a real-time risk calculator.
- **Features**:
  - Live Risk Engine: Trader inputs Account Balance, Entry Price, Stop Loss, and Risk %; the component calculates exact Lot Size, Dollar Risk, Target Reward, and R:R ratio before trade confirmation.
  - Setup validation: Displays trading plan checklists to ensure the setup conforms to trader rules before saving.
  - Screenshot upload dropzone with automatic stage tagging.

### 3.4. `AnalyticsView.tsx`
- **Purpose**: Deep statistical audit of historical execution.
- **Visualizations**:
  - Cumulative PnL curve over time.
  - Win/Loss streak breakdown and day-of-week profitability matrix.
  - Hourly session performance bar charts (London vs New York vs Asian).
  - Risk-to-Reward distribution histograms.

### 3.5. `CalendarView.tsx`
- **Purpose**: Day-by-day calendar heatmap.
- **Features**:
  - Displays monthly grid with green (profitable) and red (loss) background fills.
  - Shows daily net dollar PnL and trade count on each cell.
  - Clicking any date displays a detailed drawer listing all trades executed on that specific day.

### 3.6. `PsychologyView.tsx`
- **Purpose**: Discipline and emotional control analysis.
- **Features**:
  - Mistake frequency radar: Visualizes count of FOMO, Early Exits, Moving Stop Loss, and Revenge trades.
  - Correlation chart comparing trader stress/confidence scores against resulting PnL.

### 3.7. `MindsetLogsView.tsx`
- **Purpose**: Pre-market and post-market mental preparation log.
- **Features**:
  - Record sleep hours, physical energy levels, mental focus, and market bias before the session begins.
  - Review historical psychology logs alongside trade execution days.

### 3.8. `SetupsView.tsx`
- **Purpose**: Strategy playbook library.
- **Features**:
  - Create and manage custom setups (e.g., Fair Value Gap, Liquidity Sweep, Market Structure Shift, Break & Retest).
  - Automatically calculates historical win rate and average R:R for each specific setup based on logged trades.

### 3.9. `TradingPlanView.tsx`
- **Purpose**: Strict rules of engagement and daily operational limits.
- **Features**:
  - Set maximum risk percentage per trade (e.g., 1.0%).
  - Set maximum allowed trades per day (e.g., 3 trades).
  - Custom rules checklist (e.g., "Never trade 15 minutes before NFP", "Wait for 15M candle close").

### 3.10. `JournalView.tsx`
- **Purpose**: Freeform trading notes and daily market commentary.
- **Features**:
  - Markdown-enabled text editor for trade thoughts and session reviews.
  - Tagging and search filtering.

### 3.11. `PropFirmView.tsx`
- **Purpose**: Dedicated prop-firm challenge and funded account risk tracker.
- **Features**:
  - Real-time Daily Drawdown meter with remaining dollar buffer before rule breach.
  - Overall Drawdown threshold monitor.
  - Profit target progress ring.

### 3.12. `AccountsView.tsx`
- **Purpose**: Multi-account management console.
- **Features**:
  - Add new accounts with starting balance, account type, and currency.
  - Set primary active account.
  - Delete and purge accounts with cascade deletion of associated trades.

### 3.13. `GoalsView.tsx`
- **Purpose**: Milestone progression tracker.
- **Features**:
  - Track financial and behavioral goals (e.g., "10 consecutive trades following trading plan", "Reach $10k profit target").
  - Checkbox completion status with date stamps.

### 3.14. `ChatbotView.tsx`
- **Purpose**: Full-page dedicated AI coach interface.
- **Features**:
  - Full-screen multi-turn dialogue with Gemini AI.
  - Select historical trades from a sidebar to run instant automated audits.

### 3.15. `NewsView.tsx`
- **Purpose**: Economic calendar and high-impact event radar.
- **Features**:
  - Lists CPI, NFP, FOMC, and interest rate decisions.
  - Color-coded impact tags (High / Red, Medium / Orange, Low / Yellow).

### 3.16. `SettingsView.tsx`
- **Purpose**: Cloud synchronization, user profile, Gemini API key, and data export.
- **Features**:
  - Google Drive & Sheets synchronization management and sequence tracker.
  - **Export Trades (CSV)**: One-click export of current trades array into a universal CSV spreadsheet.
  - **Export / Import JSON**: Complete workspace state download and restore.
  - Gemini API key input with instant connection test.
  - Theme selector (Dark Mode vs Light Mode).

### 3.17. `AdminConsoleView.tsx`
- **Purpose**: Diagnostic system inspector for verifying sync status, sequence counters, and pending queue states.
