# PipVAULT — Tech Stack & Infrastructure

This document details the technologies, libraries, build tools, external services, and deployment configurations powering PipVAULT.

---

## 1. Full-Stack Technology Architecture

```
+-----------------------------------------------------------------------------------------+
|                                      FRONTEND SPA                                       |
|  - React 19.0.1                     - TypeScript 5.8.2          - Tailwind CSS 4.1.14   |
|  - Motion 12.23.24 (Framer Motion)   - Recharts 3.10.1           - Lucide React 0.546.0  |
|  - jsPDF 4.2.1                      - React Markdown 10.1.0     - Vite 6.2.3            |
+-----------------------------------------------------------------------------------------+
                                           |
                                           v
+-----------------------------------------------------------------------------------------+
|                                     BACKEND API                                         |
|  - Node.js 20+                      - Express 4.21.2            - TSX 4.21.0            |
|  - ESBuild 0.25.0                   - Dotenv 17.2.3             - DNS IPv4 Resolver     |
+-----------------------------------------------------------------------------------------+
                                           |
                   +-----------------------+-----------------------+
                   v                                               v
+------------------------------------+           +------------------------------------+
|          AI COACH ENGINE           |           |       CLOUD PERSISTENCE TIERS      |
|  - @google/genai SDK 2.4.0         |           |  - Google Sheets API v4            |
|  - Gemini 3.5 Flash                |           |  - Google Drive API v3             |
|  - Gemini 3.1 Flash Lite           |           |  - Firebase Firestore (rules v2)   |
|  - Gemini 2.5 Flash                |           |  - Firebase Authentication         |
+------------------------------------+           +------------------------------------+
```

---

## 2. Core Dependencies & Versions

### Runtime Dependencies
| Package | Version | Purpose |
|---|---|---|
| `react` | `^19.0.1` | Modern React UI library with concurrent rendering |
| `react-dom` | `^19.0.1` | DOM renderer for React components |
| `motion` | `^12.23.24` | Hardware-accelerated animations, springs & gestures |
| `lucide-react` | `^0.546.0` | Comprehensive icon library |
| `recharts` | `^3.10.1` | SVG financial charts (equity curves, bar charts, distributions)|
| `@google/genai` | `^2.4.0` | Official Google Gen AI TypeScript SDK for Gemini models |
| `express` | `^4.21.2` | Node.js web server handling `/api/*` routes and token flows |
| `firebase` | `^12.17.1` | Firebase SDK for user authentication and Firestore DB |
| `jspdf` | `^4.2.1` | In-browser PDF generation for downloadable trade performance reports |
| `react-markdown`| `^10.1.0` | Rendering formatted AI Coach analysis and Markdown journal entries |
| `dotenv` | `^17.2.3` | Environment variable loader |
| `vite` | `^6.2.3` | Ultra-fast client build tool & development server |
| `@tailwindcss/vite` | `^4.1.14` | Tailwind CSS v4 compiler integration for Vite |
| `@vitejs/plugin-react` | `^5.0.4` | Fast Refresh and JSX transformation for React |

### Development Dependencies
| Package | Version | Purpose |
|---|---|---|
| `typescript` | `~5.8.2` | Type-safety, strict compiler, and intellisense |
| `tsx` | `^4.21.0` | Direct execution of TypeScript server files in development |
| `esbuild` | `^0.25.0` | Fast bundler for compiling `server.ts` to CommonJS for production |
| `tailwindcss` | `^4.1.14` | Utility-first CSS engine |
| `@types/node` | `^22.14.0` | Type definitions for Node.js runtime APIs |
| `@types/express` | `^4.17.21` | Type definitions for Express request and response handlers |

---

## 3. Build & Compilation Pipelines

### 3.1. Development Execution
Command: `npm run dev`
- Starts `tsx server.ts`.
- The Express server instantiates a development Vite server instance using `createViteServer({ server: { middlewareMode: true } })`.
- Mounts Vite's middlewares onto the Express pipeline, providing live Hot Module Replacement (HMR) and serving client source files on `http://localhost:3000`.

### 3.2. Production Build
Command: `npm run build`
Pipeline:
1. `vite build`: Compiles and minifies React assets, fonts, and styles into the `/dist` directory.
2. `esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`:
   - Bundles the Express server into a single CommonJS file (`dist/server.cjs`).
   - Keeps external packages unbundled for clean Node runtime execution.
   - Generates source maps for debugging.

### 3.3. Production Start
Command: `npm start`
- Runs `node dist/server.cjs`.
- Express serves static client files directly from the `/dist` directory and routes all non-API requests to `dist/index.html` (SPA fallback).

---

## 4. Cloud Services & Integrations

### 4.1. Google Workspace (Google Drive & Google Sheets)
- **APIs**:
  - `https://www.googleapis.com/auth/drive.file`
  - `https://www.googleapis.com/auth/spreadsheets`
- **Protocol**: REST over HTTPS via `fetch` with OAuth2 Bearer authorization headers.
- **Token Management**:
  - Token exchange handled via `/api/auth/google/callback`.
  - Automatic refresh token rotation via Google OAuth2 token endpoint (`https://oauth2.googleapis.com/token`).

### 4.2. Firebase Cloud Firestore & Auth
- **Firestore DB**: `ai-studio-pipvault-89f9f23b-2f3c-45ee-8d19-79cb933ecdd3`
- **Security Rules**: `firestore.rules` enforces strict user-isolated ownership (`request.auth.uid == userId`).
- **Persistence Model**: Dual-write pattern where Firestore holds user metadata and session state while Google Sheets holds granular tabular trading records.

### 4.3. Google Gemini AI Engine
- **SDK**: `@google/genai`
- **Supported Models**:
  - `gemini-3.5-flash`: Multimodal analysis of trade screenshots and comprehensive trade audits.
  - `gemini-3.1-flash-lite`: Low-latency conversational responses for the Coach Drawer.
  - `gemini-2.5-flash`: Balanced analytical model for strategy critiques and pattern detection.

---

## 5. Security & Isolation Architecture

1. **Client Isolation**: User sessions in `LocalStorage` are segregated by Firebase UID (`pipvault_user_data_v5_{uid}`). User A cannot access User B's local cache on shared devices.
2. **Zero Hardcoded Secrets**: All OAuth secrets and server API keys are passed strictly through environment variables.
3. **Dual API Key Routing**: If a user prefers to use their own Gemini API key, it is verified via `/api/ai/verify-key` and passed securely via headers without persisting server-side.
4. **Input Sanitization**: All trade notes, URLs, and JSON payloads are validated and escaped before insertion into Google Sheets or CSV exports.
