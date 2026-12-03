# PipVAULT — Complete API Documentation

This document specifies all backend REST API endpoints exposed by the PipVAULT Express server (`server.ts`) and consumed by the frontend client (`src/services/apiClient.ts`).

---

## 1. Authentication & OAuth Endpoints

### 1.1. `GET /api/auth/google/url`
- **Purpose**: Generates the Google OAuth2 consent URL for signing in and granting Google Sheets and Drive permissions.
- **Query Parameters**:
  - `prompt?: string` (e.g. `consent` to force re-consent)
- **Response** (`200 OK`):
  ```json
  {
    "url": "https://accounts.google.com/o/oauth2/v2/auth?client_id=...&redirect_uri=...&response_type=code&scope=...&access_type=offline&prompt=consent"
  }
  ```

### 1.2. `POST /api/auth/google/callback`
- **Purpose**: Exchanges the authorization code received from Google's redirect for access and refresh tokens.
- **Request Body**:
  ```json
  {
    "code": "4/0AeanS0...",
    "redirectUri": "https://your-domain.com/api/auth/google/callback"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "user": {
      "email": "trader@example.com",
      "name": "Alex Rivers",
      "picture": "https://lh3.googleusercontent.com/..."
    },
    "tokens": {
      "accessToken": "ya29.a0AfH6...",
      "expiresIn": 3599
    }
  }
  ```

### 1.3. `GET /api/auth/google/token`
- **Purpose**: Retrieves a valid, auto-refreshed access token for the current user.
- **Headers**: `Authorization: Bearer <user_or_session_id>`
- **Response** (`200 OK`):
  ```json
  {
    "accessToken": "ya29.a0AfH6...",
    "expiresAt": 1727800000000
  }
  ```

### 1.4. `POST /api/auth/google/logout`
- **Purpose**: Revokes and purges stored OAuth session tokens from server memory.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Signed out successfully"
  }
  ```

---

## 2. Cloud Workspace & Sync Endpoints

### 2.1. `POST /api/init-workspace`
- **Purpose**: Bootstraps the user's Google Drive folder hierarchy (`PipVAULT/`, `Screenshots/`, `Backups/`, `Exports/`, `Reports/`) and provisions the Google Sheets database file if not already present.
- **Headers**: `Authorization: Bearer <access_token>`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "driveFolderId": "1a2b3c4d5e...",
    "screenshotsFolderId": "1f2g3h4i5j...",
    "backupsFolderId": "1k2l3m4n5o...",
    "exportsFolderId": "1p2q3r4s5t...",
    "spreadsheetId": "1u2v3w4x5y...",
    "spreadsheetUrl": "https://docs.google.com/spreadsheets/d/1u2v3w4x5y/edit"
  }
  ```

### 2.2. `GET /api/sync/all`
- **Purpose**: Loads all trading entities from all 7 tabs of the Google Spreadsheet in a single batch read operation.
- **Query Parameters**:
  - `spreadsheetId: string`
- **Headers**: `Authorization: Bearer <access_token>`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "trades": [...],
    "accounts": [...],
    "setups": [...],
    "psychLogs": [...],
    "journals": [...],
    "goals": [...],
    "plan": { ... }
  }
  ```

### 2.3. `POST /api/sync/batch`
- **Purpose**: Flushes a queue of pending offline changes (creates, updates, deletes) to the Google Spreadsheet in an atomic sequential batch.
- **Request Body**:
  ```json
  {
    "spreadsheetId": "1u2v3w4x5y...",
    "changes": [
      {
        "id": "uuid-1234",
        "entity": "trade",
        "action": "create",
        "data": { ... }
      },
      {
        "id": "acc-5678",
        "entity": "account",
        "action": "update",
        "data": { ... }
      }
    ]
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "processedCount": 2,
    "syncSequence": 142
  }
  ```

---

## 3. Entity Mutation Endpoints

All mutation endpoints accept `spreadsheetId` as a query parameter or body parameter:

### 3.1. Trades
- `POST /api/trades`: Appends a new trade row to the `Trades` tab.
- `PUT /api/trades/:id`: Updates an existing trade row matching the trade's UUID.
- `DELETE /api/trades/:id`: Clears or flags the trade row as deleted.
- `POST /api/trades/bulk-delete`: Accepts an array of trade IDs `[id1, id2, ...]` to delete multiple records.

### 3.2. Accounts
- `POST /api/accounts`: Appends a new account row to the `Accounts` tab.
- `PUT /api/accounts/:id`: Updates an account row.
- `DELETE /api/accounts/:id`: Deletes an account and associated trade linkages.

### 3.3. Setups
- `POST /api/setups`: Appends a strategy setup to the `Setups` tab.
- `PUT /api/setups/:id`: Updates a setup definition.
- `DELETE /api/setups/:id`: Deletes a setup definition.

### 3.4. Psychology Logs
- `POST /api/psychology`: Records pre/post session mindset notes.
- `DELETE /api/psychology/:id`: Removes a psychology entry.

### 3.5. Journal Entries
- `POST /api/journals`: Adds a daily markdown journal post.
- `PUT /api/journals/:id`: Updates journal post content.
- `DELETE /api/journals/:id`: Removes a journal entry.

### 3.6. Goals
- `POST /api/goals`: Creates a trading milestone goal.
- `PUT /api/goals/:id`: Updates goal status or completion toggle.
- `DELETE /api/goals/:id`: Deletes a goal.

### 3.7. Trading Plan
- `POST /api/plan`: Overwrites the `TradingPlan` configuration tab with current risk limits, max trades, and execution rules.

---

## 4. AI Coach Endpoints (`@google/genai`)

### 4.1. `POST /api/ai/chat`
- **Purpose**: Powers the multi-turn conversational Coach Drawer and full Chatbot view.
- **Headers**:
  - `x-gemini-api-key?: string` (Optional custom user API key)
- **Request Body**:
  ```json
  {
    "message": "Why do I keep taking early exits on Gold during the New York session?",
    "history": [
      { "role": "user", "text": "Hello coach" },
      { "role": "model", "text": "Welcome. What would you like to review today?" }
    ],
    "context": {
      "activeAccount": { ... },
      "recentTrades": [ ... ],
      "tradingPlan": { ... },
      "selectedTrade": { ... }
    },
    "preferredModel": "gemini-3.5-flash"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "reply": "Looking at your last 6 XAUUSD trades in the New York session, your average holding time was only 4.2 minutes despite entering off 15M liquidity sweeps...",
    "model": "gemini-3.5-flash"
  }
  ```

### 4.2. `POST /api/ai/critique`
- **Purpose**: Runs an automated audit on a single trade entry, analyzing R:R compliance, stop loss placement, and psychological flags.
- **Request Body**:
  ```json
  {
    "trade": { ... },
    "plan": { ... }
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "critique": {
      "rating": "B-",
      "riskScore": 8.5,
      "pros": ["Clear FVG entry signal", "Targeted clean sell-side liquidity"],
      "cons": ["Risked 2.4% violating the 1.0% plan limit", "Exited manually 2 pips before target"],
      "actionableAdvice": "Adjust position sizing before clicking submit. Use PipVAULT's live lot size calculator."
    }
  }
  ```

### 4.3. `POST /api/ai/verify-key`
- **Purpose**: Tests a user-provided Gemini API key to confirm validity before saving in `SettingsView`.
- **Request Body**:
  ```json
  {
    "apiKey": "AIzaSy..."
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "API key verified and connected successfully!",
    "model": "gemini-3.5-flash"
  }
  ```

---

## 5. Screenshot & Asset Endpoints

### 5.1. `POST /api/screenshots/upload`
- **Purpose**: Uploads a base64 trade chart screenshot directly into the user's `PipVAULT / Screenshots` Google Drive folder.
- **Request Body**:
  ```json
  {
    "tradeId": "uuid-1234",
    "base64Data": "data:image/png;base64,iVBORw0KGgo...",
    "tag": "Entry",
    "fileName": "trade_uuid-1234_entry.png",
    "spreadsheetId": "1u2v3w4x5y..."
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "driveFileId": "1xyz987...",
    "driveUrl": "https://drive.google.com/file/d/1xyz987/view?usp=drivesdk"
  }
  ```
