# PipVAULT — Database Architecture & Schema Specification

This document details the multi-tier data persistence architecture of PipVAULT across **Google Sheets**, **Firebase Firestore**, **Google Drive**, and client-side **LocalStorage**.

---

## 1. Multi-Tier Storage Topology

PipVAULT employs a **zero-vendor-lock-in storage topology** where the trader retains complete physical ownership of their records:

```
+-------------------------------------------------------------------------------------------------+
|                                     LOCAL STORAGE (Client)                                      |
|  - Key: `pipvault_user_data_v5_{uid}`                                                           |
|  - Instant synchronous reads & optimistic writes (<1ms latency)                                 |
+-------------------------------------------------------------------------------------------------+
                                 |                                  |
                                 v                                  v
+-------------------------------------------------+  +--------------------------------------------+
|            GOOGLE SHEETS (Primary DB)           |  |          FIRESTORE (Metadata & Sync)       |
|  Spreadsheet: "PipVAULT Trading Database"       |  |  Collection: `/users/{userId}`             |
|  7 Structured Tabs:                             |  |  Subcollection: `/users/{userId}/data`     |
|  - Trades                                       |  |  - Automated rule verification             |
|  - Accounts                                     |  |  - User auth profile & folder IDs          |
|  - Setups                                       |  +--------------------------------------------+
|  - PsychologyLogs                               |
|  - JournalEntries                               |
|  - Goals                                        |
|  - TradingPlan                                  |
+-------------------------------------------------+
                                 |
                                 v
+-------------------------------------------------------------------------------------------------+
|                                    GOOGLE DRIVE (Asset Storage)                                 |
|  Folder: `PipVAULT /`                                                                           |
|  - `Screenshots/`: Chart image files (`trade_{id}_{timestamp}.png`)                             |
|  - `Backups/`: Automated daily JSON state snapshots (`pipvault_backup_{timestamp}.json`)        |
|  - `Exports/`: On-demand exported JSON workspace archives                                       |
|  - `Reports/`: Generated PDF performance audits                                                 |
+-------------------------------------------------------------------------------------------------+
```

---

## 2. Google Sheets Tabular Schemas

When a user initializes their workspace, `server/sheetsService.ts` provisions a Google Spreadsheet containing the following 7 standardized tabs:

### 2.1. Tab: `Trades`
Contains one row per trade execution:
| Col # | Header Name | Type | Description / Sample Value |
|---|---|---|---|
| A | `UUID` | String | Unique RFC4122 v4 identifier (e.g. `9b1deb4d-3b7d-4bad...`) |
| B | `AccountId` | String | ID of account trade was executed in (`acc_primary`) |
| C | `Date` | String | Execution date in `YYYY-MM-DD` |
| D | `Time` | String | Execution time in `HH:mm` (e.g. `14:32`) |
| E | `Instrument` | String | Symbol (e.g. `XAUUSD`, `EURUSD`, `NAS100`, `BTCUSD`) |
| F | `AssetClass` | String | `Forex` \| `XAUUSD` \| `Crypto` \| `Indices` \| `Stocks` \| `Futures` |
| G | `Direction` | String | `BUY` \| `SELL` |
| H | `Entry` | Number | Execution price (e.g. `2492.50`) |
| I | `Exit` | Number | Close price (e.g. `2504.10`) |
| J | `SL` | Number | Stop Loss price |
| K | `TP` | Number | Take Profit price |
| L | `LotSize` | Number | Position volume (e.g. `1.50`) |
| M | `RiskAmount` | Number | Total dollar amount risked at stop loss (e.g. `250.00`) |
| N | `RMultiple` | Number | Realized R-multiple (e.g. `2.50`) |
| O | `NetPnL` | Number | Realized net dollar profit/loss (e.g. `+625.00` or `-250.00`) |
| P | `Result` | String | `WIN` \| `LOSS` \| `BE` |
| Q | `Setup` | String | Strategy name (e.g. `Liquidity Sweep`, `FVG`) |
| R | `Session` | String | `London` \| `New York` \| `Asia` \| `Overlap` |
| S | `Timeframe` | String | `1M` \| `5M` \| `15M` \| `1H` \| `4H` \| `D` |
| T | `Confidence` | Number | Confidence rating from `1` to `5` |
| U | `Mistakes` | JSON | String array (e.g. `["FOMO", "Early Exit"]`) |
| V | `Tags` | JSON | String array (e.g. `["#high-impact-news"]`) |
| W | `WhyEntered` | String | Execution rationale note |
| X | `WhatHappened`| String | Post-trade execution analysis |
| Y | `LessonLearned`| String| Trader takeaway note |
| Z | `Psychology` | JSON | Embedded object: `{ fomo: false, revenge: false, stress: 2 }` |
| AA| `Screenshots` | JSON | Array of screenshot metadata objects `{ id, url, tag }` |
| AB| `CreatedAt` | String | ISO 8601 timestamp |
| AC| `UpdatedAt` | String | ISO 8601 timestamp |

### 2.2. Tab: `Accounts`
Stores trader portfolio accounts:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `Id` | String | Account identifier (`acc_1727800000000`) |
| B | `Name` | String | Account display name (e.g. `Apex 50k Evaluation #1`) |
| C | `Type` | String | `Funded` \| `Evaluation` \| `Personal` |
| D | `Currency` | String | Currency code (`USD`, `EUR`, `GBP`) |
| E | `InitialBalance` | Number | Starting balance (e.g. `50000.00`) |
| F | `CurrentBalance` | Number | Dynamically calculated balance with trade PnL applied |
| G | `ProfitTarget` | Number | Target dollar profit (e.g. `3000.00`) |
| H | `DailyDrawdownLimit` | Number | Max allowed daily dollar loss (e.g. `1000.00`) |
| I | `OverallDrawdownLimit`| Number | Max allowed overall trailing/static drawdown (e.g. `2000.00`) |
| J | `MinTradingDays` | Number | Minimum days required for evaluation |
| K | `RiskLimitPerTradePercent` | Number | Max risk per trade % (e.g. `1.0`) |
| L | `Active` | Boolean | Whether this is the currently selected account |
| M | `CreatedAt` | String | ISO 8601 timestamp |

### 2.3. Tab: `Setups`
Playbook definitions and strategy rules:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `Id` | String | Setup identifier |
| B | `Name` | String | Setup title (e.g. `Fair Value Gap Reversal`) |
| C | `Description` | String | Setup narrative overview |
| D | `Rules` | JSON | Array of rule checklist strings |

### 2.4. Tab: `PsychologyLogs`
Mental logs and emotional tracking:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `Id` | String | Log identifier |
| B | `Date` | String | Date `YYYY-MM-DD` |
| C | `AccountId` | String | Linked account ID |
| D | `PreSessionMood` | String | Trader mindset before market open |
| E | `PostSessionMood`| String | Trader mindset after market close |
| F | `Energy` | String | `High` \| `Medium` \| `Low` |
| G | `SleepHours` | Number | Hours of sleep before trading |
| H | `Notes` | String | Journal notes |

### 2.5. Tab: `JournalEntries`
Freeform markdown entries:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `Id` | String | Entry identifier |
| B | `Date` | String | Date string |
| C | `Title` | String | Note title |
| D | `Content` | String | Markdown formatted text content |
| E | `Tags` | JSON | Array of topic tags |

### 2.6. Tab: `Goals`
Milestones and accountability targets:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `Id` | String | Goal ID |
| B | `Title` | String | Goal objective |
| C | `Category` | String | `Discipline` \| `Profit` \| `Routine` |
| D | `Completed` | Boolean | Whether completed |
| E | `TargetDate` | String | Target completion date |

### 2.7. Tab: `TradingPlan`
Single row of global trading constraints:
| Col # | Header Name | Type | Description |
|---|---|---|---|
| A | `MaxRiskPerTradePercent` | Number | e.g. `1.0` |
| B | `MaxTradesPerDay` | Number | e.g. `3` |
| C | `MaxDailyLossPercent` | Number | e.g. `3.0` |
| D | `TradingHoursStart` | String | e.g. `08:00` |
| E | `TradingHoursEnd` | String | e.g. `16:00` |
| F | `AllowedSessions` | JSON | e.g. `["London", "New York"]` |
| G | `AllowedAssetClasses` | JSON | e.g. `["Forex", "XAUUSD"]` |
| H | `Rules` | JSON | Checklist of operational trading rules |

---

## 3. Firebase Firestore Schema

Document security and validation are enforced through `firestore.rules`:

### 3.1. Collection: `/users/{userId}`
- **Security Rule**: `allow read, write: if request.auth != null && request.auth.uid == userId;`
- **Fields**:
  ```json
  {
    "uid": "USER_FIREBASE_UID",
    "email": "trader@example.com",
    "displayName": "Alex Rivers",
    "photoURL": "https://lh3.googleusercontent.com/...",
    "spreadsheetId": "1u2v3w4x5y...",
    "spreadsheetUrl": "https://docs.google.com/spreadsheets/d/1u2v3w4x5y/edit",
    "driveFolderId": "1a2b3c4d5e...",
    "driveScreenshotsFolderId": "1f2g3h4i5j...",
    "driveBackupsFolderId": "1k2l3m4n5o...",
    "createdAt": "2026-09-01T00:00:00.000Z",
    "lastLoginAt": "2026-10-03T02:00:00.000Z"
  }
  ```

### 3.2. Subcollection: `/users/{userId}/data/{docId}`
- **Document ID**: `workspace`
- **Fields**: Complete mirror of the user's trading workspace containing JSON arrays for `trades`, `accounts`, `setups`, `goals`, `psychLogs`, `journals`, and the `plan` object.
- **Debounced Sync**: Written automatically with a 1200ms debounce whenever local changes occur.

---

## 4. Entity Relationships & Referential Integrity

```
+----------------+          1 : N          +-----------------+
|    ACCOUNT     | ----------------------< |      TRADE      |
|  - id (PK)     |                         |  - id (PK)      |
+----------------+                         |  - accountId(FK)|
        |                                  |  - setup (FK)   |
        | 1 : N                            +-----------------+
        v                                           |
+-----------------+                                 |
|  PSYCHOLOGY_LOG |                                 | N : 1
|  - id (PK)      |                                 v
|  - accountId(FK)|                        +-----------------+
+-----------------+                        |      SETUP      |
                                           |  - name (PK)    |
                                           +-----------------+
```

### Cascade Deletion Rules:
1. **Account Deletion**: When an account is deleted via `repository.deleteAccount(id)`:
   - All trades where `trade.accountId === id` are identified.
   - Any Google Drive screenshot files linked to those trades are asynchronously purged from Google Drive.
   - All psychology logs referencing the account are deleted.
   - If the deleted account was currently active, the next available account is automatically activated.
2. **Setup Renaming**: When a setup's name is updated in `SetupsView`, `repository.updateSetup()` scans all existing trades and automatically updates their `trade.setup` attribute to maintain historical reporting integrity.
