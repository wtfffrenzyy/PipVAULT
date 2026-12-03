# PipVAULT — Complete Functionality & Business Logic Specification

This document details all business logic, financial calculations, state management mechanisms, forms, persistence routines, and error-handling workflows in PipVAULT.

---

## 1. Trade Execution Engine & Financial Calculations

All financial math is encapsulated in `src/utils/calculations.ts`:

### 1.1. Pip & Point Values
- **Forex standard pairs** (EURUSD, GBPUSD): 1 pip = 0.0001 (or 0.01 for JPY pairs).
- **Gold (XAUUSD)**: 1 pip = 0.10 price move.
- **Indices (NAS100, US30)**: 1 point = 1.0 price move.
- **Crypto (BTCUSD)**: 1 point = 1.0 price move.

### 1.2. Risk & Position Sizing Formulas
- **Dollar Risk ($)**:
  $$\text{Risk Amount} = |\text{Entry Price} - \text{Stop Loss}| \times \text{Position Size / Multiplier}$$
- **Dollar Reward ($)**:
  $$\text{Reward Amount} = |\text{Take Profit} - \text{Entry Price}| \times \text{Position Size / Multiplier}$$
- **Risk-to-Reward Ratio (R:R)**:
  $$\text{R:R} = \frac{\text{Reward Amount}}{\text{Risk Amount}}$$
- **Realized R-Multiple ($R$)**:
  $$R = \frac{\text{Net PnL}}{\text{Risk Amount}}$$
- **Recommended Position / Lot Size**:
  $$\text{Lot Size} = \frac{\text{Account Balance} \times \text{Risk \%}}{|\text{Entry} - \text{SL}| \times \text{Contract Size}}$$

### 1.3. Net PnL Calculation
- For **BUY (Long)**:
  $$\text{Net PnL} = (\text{Exit} - \text{Entry}) \times \text{Lot Size} \times \text{Contract Multiplier}$$
- For **SELL (Short)**:
  $$\text{Net PnL} = (\text{Entry} - \text{Exit}) \times \text{Lot Size} \times \text{Contract Multiplier}$$
- Result Classification:
  - If $\text{Net PnL} > 0.05 \times \text{Risk Amount} \rightarrow \mathbf{WIN}$
  - If $\text{Net PnL} < -0.05 \times \text{Risk Amount} \rightarrow \mathbf{LOSS}$
  - Otherwise $\rightarrow \mathbf{BE}$ (Breakeven)

---

## 2. Multi-Account Portfolio & Prop-Firm Logic

### 2.1. Account Isolation & Tracking
- PipVAULT supports unlimited trading accounts. Each trade has a mandatory `accountId` field linking it to a specific account.
- When an account is created or modified, its current equity is dynamically computed:
  $$\text{Current Balance} = \text{Initial Balance} + \sum \text{Net PnL of Account's Trades}$$

### 2.2. Prop-Firm Drawdown Calculations
- **Maximum Daily Loss**:
  - The starting balance at 00:00 UTC of each trading day is captured.
  - Current Daily Loss = $\sum \text{Net PnL of trades executed today}$.
  - If current daily loss exceeds `dailyDrawdownLimit`, a prominent amber/red violation alert triggers across the dashboard.
- **Maximum Overall Drawdown**:
  - Tracked relative to either the initial starting balance or the account's historical peak equity (trailing drawdown depending on prop-firm rule configuration).
  - Overall Drawdown % = $\frac{\text{Peak Balance} - \text{Current Balance}}{\text{Peak Balance}} \times 100\%$.
- **Profit Target Progress**:
  $$\text{Target Progress \%} = \min\left(100\%, \frac{\text{Current Balance} - \text{Initial Balance}}{\text{Profit Target}} \times 100\%\right)$$

---

## 3. State Management & Persistence Architecture

PipVAULT uses a **Single Store Observable Architecture** via `LocalRepository` (`src/services/repository.ts`):

```
+--------------------------------------------------------------------------+
|                            LocalRepository                               |
|                                                                          |
|  - trades: Trade[]                   - currentUid: string | null         |
|  - accounts: Account[]               - pendingChanges: Map<string, ...>  |
|  - setups: Setup[]                   - syncState: SyncStatus             |
|  - plan: TradingPlan                 - metadata: AppMetadata             |
|  - psychLogs: PsychologyLog[]        - listeners: Set<() => void>        |
|  - journals: JournalEntry[]                                              |
+--------------------------------------------------------------------------+
       |                                              |
       | notify()                                     | debounce (1200ms)
       v                                              v
+------------------------+                     +---------------------------+
| React State Listeners  |                     |  Firestore & API Sync     |
| (Component Re-renders) |                     |  (Google Sheets & Drive)  |
+------------------------+                     +---------------------------+
```

### 3.1. Optimistic Updates
1. Any mutation (`addTrade`, `updateTrade`, `deleteTrade`, `addAccount`, etc.) synchronously updates in-memory arrays.
2. The change is written immediately to `LocalStorage` using the user's isolated storage key (`pipvault_user_data_v5_{uid}`).
3. `this.notify()` executes, prompting all connected React components to re-render in the same microtask.
4. The asynchronous network sync is initiated in the background without freezing the UI.

### 3.2. Offline & Pending Changes Queue
- When offline or disconnected, mutations are enqueued in `pendingChanges` Map:
  ```typescript
  Map<string, {
    id: string;
    entity: 'trade' | 'account' | 'setup' | 'goal' | 'psychLog' | 'journal' | 'plan';
    action: 'create' | 'update' | 'delete';
    data?: any;
    timestamp: number;
  }>
  ```
- Once network connectivity or Google re-authentication is established, pending changes are flushed in chronological sequence via `/api/sync/batch`.

---

## 4. Google Drive & Google Sheets Cloud Sync

### 4.1. Automatic Provisioning
Upon Google account authentication, `LocalRepository.initializeGoogleWorkspace()` runs:
1. Searches user's Google Drive for an existing root folder named `PipVAULT`. If not present, creates it.
2. Creates standardized subfolders:
   - `PipVAULT / Screenshots` (stores trade chart images)
   - `PipVAULT / Backups` (stores automated JSON snapshots)
   - `PipVAULT / Exports` (stores manual exports)
   - `PipVAULT / Reports` (stores generated performance PDFs)
3. Searches for the master spreadsheet named `PipVAULT Trading Database`. If not present, provisions a new Google Spreadsheet with 7 predefined tabs and formatted column headers.

### 4.2. Sequential Auto-Sync
Every time a trade, account, setup, or plan is saved:
1. The client increments `syncSequenceCount`.
2. The Express server writes the row to the corresponding Google Sheets tab using the Google Sheets API v4.
3. The response returns an updated sequence ID and timestamp (`lastSyncedAt`) which appears in the TopBar and Settings.

---

## 5. External Backups & Data Portability

### 5.1. Universal CSV Export (`src/utils/csvExport.ts`)
- Triggered from **SettingsView** ("Export Trades (CSV)") or **TradesView**.
- Formats 37 comprehensive columns covering:
  - Identification: Trade ID, Account ID, Created At, Updated At
  - Market Info: Date, Time, Instrument, Asset Class, Direction, Session, Timeframe, Market Bias
  - Execution Metrics: Entry Price, Exit Price, Stop Loss, Take Profit, Lot Size, Position Size, Leverage
  - Performance: Risk Amount ($), R-Multiple (R), Net PnL ($), Result (WIN/LOSS/BE)
  - Strategy & Context: Setup, Mistakes, Tags, Rationale Notes, Lessons Learned
  - Psychology: FOMO, Revenge, Fear, Greed, Stress Level, Patience Level, Focus Level
- **RFC 4180 Compliance**: Quotes strings containing commas, quotes, or newlines, and doubles internal quotation marks.
- **UTF-8 BOM Header (`\uFEFF`)**: Added to the start of the file so that Microsoft Excel, Google Sheets, and Apple Numbers automatically open the file with UTF-8 character encoding.

### 5.2. Complete Workspace JSON Backup
- Serializes the entire application state (`trades`, `accounts`, `setups`, `plan`, `goals`, `psychLogs`, `journals`, `metadata`).
- Triggered as a local file download or saved directly to `PipVAULT / Backups /` on Google Drive.
- Includes a matching JSON restore parser that validates data structures, deduplicates accounts, recalculates balances, and repopulates the journal.

---

## 6. AI Coach Integration (`@google/genai`)

PipVAULT integrates Google Gemini AI for trading analytics:

### 6.1. System Instructions
The AI Coach operates with specialized prompt instructions:
- Analyzes risk-to-reward ratios and warns about negative expectancy setups (e.g., risking 2R to make 1R).
- Flags behavioral patterns: over-trading during specific sessions, revenge trading after a loss, or taking setups outside the trading plan.
- Recommends concrete rules to adjust in the trader's `TradingPlan`.

### 6.2. Model Fallbacks & Quota Management
- Supports `gemini-3.5-flash`, `gemini-3.1-flash-lite`, and `gemini-2.5-flash`.
- If the server-side API key encounters rate limits, the client gracefully falls back to the user's personal Gemini API key entered in `SettingsView`.

---

## 7. Error Handling & Recovery

1. **Google Drive Re-authentication (HTTP 401/424)**:
   - When access tokens expire or permissions are revoked, the app does not crash or erase data.
   - It displays a non-intrusive persistent top banner: *"Action Required: Google Drive session requires re-authentication. Reconnect to continue syncing."*
   - Clicking "Reconnect Google Drive" launches the OAuth consent flow and resumes syncing automatically.
2. **Network Failures**:
   - All mutations succeed locally. A yellow "Offline / Pending Sync" badge appears in the TopBar.
3. **Invalid Import Protection**:
   - The JSON importer validates schema integrity before updating state. If invalid, it cancels the operation and displays an error toast.
