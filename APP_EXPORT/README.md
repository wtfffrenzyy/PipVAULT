# PipVAULT — Comprehensive Application & Handoff Guide

## 1. Executive Summary & Purpose

**PipVAULT** is a professional, institutional-grade trading journal, statistical risk engine, and AI performance coach built for active financial market traders (Forex, Gold/XAUUSD, Indices, Crypto, Equities, and Futures). 

Unlike standard spreadsheet journals or generic trading logs, PipVAULT is architected around the psychological and risk-management principles that determine trading longevity:
1. **Disciplined Execution Logging**: Real-time position sizing, Risk-to-Reward (R:R) computation, and live drawdown calculation before entering orders.
2. **Proprietary Multi-Tier Cloud Persistence**: Zero-vendor lock-in database architecture that synchronizes trading records to a multi-tab **Google Spreadsheet**, archives visual trade charts in **Google Drive**, isolates user records in **Firebase Firestore**, and retains local caching in **LocalStorage** for sub-millisecond offline performance.
3. **AI Performance Coach**: Integrated Google Gemini AI multimodal agent that audits trade entries, detects behavioral flaws (FOMO, Revenge Trading, Over-leveraging, Moving Stop Losses), provides conversational trading critiques, and recommends setup optimizations.
4. **Prop-Firm Challenge Monitoring**: Dedicated risk tracker that enforces maximum daily drawdown, overall drawdown thresholds, and profit target milestones across multiple evaluation and funded accounts.
5. **Universal Portability**: Instant one-click CSV spreadsheet export (with UTF-8 BOM encoding for Excel, Google Sheets, Numbers) and comprehensive JSON database backups.

---

## 2. Core Architecture & Operating Model

PipVAULT operates as a **full-stack unified React 19 SPA + Node.js Express server**:

```
+---------------------------------------------------------------------------------------+
|                                    CLIENT BROWSER                                     |
|                                                                                       |
|  +--------------------+     +---------------------+     +--------------------------+  |
|  |   React 19 Views   | <-> |  LocalRepository    | <-> |  LocalStorage Cache      |  |
|  |  (17 Specialized)  |     |  (Single Store)     |     |  (User UID-partitioned)  |  |
|  +--------------------+     +---------------------+     +--------------------------+  |
|            |                           |                             |                |
|            v                           v                             v                |
|  +--------------------+     +---------------------+     +--------------------------+  |
|  | Framer Motion &    |     |  ApiClient Proxy    |     |  Firebase Auth & SDK     |  |
|  | Lucide UI System   |     |  (/api/* Endpoints) |     |  (Isolated Firestore)    |  |
|  +--------------------+     +---------------------+     +--------------------------+  |
+----------------------------------------|----------------------------------------------+
                                         | HTTP / JSON
                                         v
+---------------------------------------------------------------------------------------+
|                                  EXPRESS SERVER (Node.js)                             |
|                                                                                       |
|  +--------------------+     +---------------------+     +--------------------------+  |
|  |  OAuth Token Mgr   | <-> | Google Drive Client | <-> | Google Sheets Client     |  |
|  |  (Refresh Tokens)  |     | (PipVAULT / Folders)|     | (7 Standard Sheet Tabs)  |  |
|  +--------------------+     +---------------------+     +--------------------------+  |
|            |                                                         |                |
|            +---------------------------+-----------------------------+                |
|                                        v                                              |
|                             +---------------------+                                   |
|                             |  Gemini AI Engine   |                                   |
|                             |  (@google/genai)    |                                   |
|                             +---------------------+                                   |
+---------------------------------------------------------------------------------------+
```

---

## 3. Key Feature Overview

### 3.1. Trade Execution & Sizing Engine
- Detailed entry, exit, stop loss, take profit, lot size, position size, and leverage recording.
- Real-time calculation of Dollar Risk, Profit/Loss, R-Multiple, and Account Risk percentage.
- Asset class categorization: Forex, XAUUSD, Crypto, Indices, Stocks, and Futures.
- Session assignment: Asia, London, New York, and Overlap sessions.
- Screenshot attachments with timeline tags (`Before Entry`, `Entry`, `During`, `Exit`) and interactive canvas annotation tools.

### 3.2. Prop-Firm & Multi-Account Management
- Track multiple trading accounts simultaneously (Funded, Evaluation, and Personal).
- Live drawdown tracking with hard violation warnings for maximum daily loss and overall drawdown.
- Profit target progress rings and minimum trading day counters.

### 3.3. AI Coach & Journal Chatbot
- Powered by `@google/genai` (supporting `gemini-3.5-flash`, `gemini-3.1-flash-lite`, and `gemini-2.5-flash`).
- Conversational chat drawer accessible from any view via `#view?coach=1` or top bar button.
- One-click trade audit from trade table or detail modal.
- Automatic pattern recognition across historical trades detecting revenge trading streaks, poor risk-reward ratios, and emotional trading anomalies.

### 3.4. Psychology & Mindset Tracking
- Quantitative ratings for Confidence, Stress, Patience, and Focus (1 to 5 scale).
- Behavioral flags for FOMO, Revenge Trading, Fear, and Greed.
- Pre-session and post-session mindset reflection logs.

### 3.5. Google Drive & Google Sheets Cloud Backend
- Automatic spreadsheet provisioning with 7 structured tabs: `Trades`, `Accounts`, `Setups`, `PsychologyLogs`, `JournalEntries`, `Goals`, and `TradingPlan`.
- Automated folder structure inside user's Google Drive: `PipVAULT / Screenshots`, `PipVAULT / Backups`, `PipVAULT / Exports`, `PipVAULT / Reports`.
- Real-time bi-directional synchronization with optimistic local state updates.

### 3.6. External Backups & Data Portability
- **CSV Export**: Fully RFC 4180-compliant comma-separated value file with UTF-8 BOM for immediate opening in Excel, Numbers, and Google Sheets.
- **JSON Export / Import**: Complete workspace state serialization including accounts, plans, setups, and trades for offline backup and device migration.

---

## 4. System Requirements & Dependencies

### Runtime Environment
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **Package Manager**: npm v9+ or Bun v1+
- **Browser Compatibility**: Chrome/Edge 100+, Firefox 100+, Safari 16+

### Key NPM Dependencies
```json
{
  "dependencies": {
    "@google/genai": "^2.4.0",
    "@tailwindcss/vite": "^4.1.14",
    "@vitejs/plugin-react": "^5.0.4",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "firebase": "^12.17.1",
    "jspdf": "^4.2.1",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "react-markdown": "^10.1.0",
    "recharts": "^3.10.1",
    "vite": "^6.2.3"
  }
}
```

---

## 5. Environment Variables & Configuration

Create a `.env` file in the root directory based on `.env.example`:

```env
# Application Server Port
PORT=3000

# Google Gemini API Key (Server-side AI Coach)
GEMINI_API_KEY=your_gemini_api_key_here

# Google OAuth Credentials (for Sheets & Drive Sync)
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback

# Firebase Web App Configuration (Client-side)
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

*Note: In local development, the user can also input a personal Gemini API key directly inside the `SettingsView`, which is verified and stored in the client's local session.*

---

## 6. How to Run Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Development Server
```bash
npm run dev
```
The application will launch at `http://localhost:3000`. The development server runs `tsx server.ts`, which boots Express and mounts Vite's development middlewares.

### 3. Lint & Type Check
```bash
npm run lint
```

### 4. Build for Production
```bash
npm run build
```
This builds the client assets using `vite build` into `/dist` and compiles the backend server using `esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`.

### 5. Run in Production
```bash
npm start
```
Starts the compiled Node.js Express server on port 3000.
