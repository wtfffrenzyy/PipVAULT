import { Trade, Account, Setup, PsychologyLog, JournalEntry, Goal, TradingPlan } from '../types';

export interface SheetInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
}

const REQUIRED_SHEETS = [
  'Trades',
  'Accounts',
  'Setups',
  'Psychology',
  'Mistakes',
  'Journal',
  'Goals',
  'Trading Plan',
  'Daily Reviews',
  'App Metadata',
];

const HEADERS: Record<string, string[]> = {
  Trades: [
    'UUID', 'Account ID', 'Date', 'Time', 'Instrument', 'Asset Class', 'Buy/Sell',
    'Entry Price', 'Exit Price', 'Stop Loss', 'Take Profit', 'Lot Size', 'Risk Amount ($)',
    'R Multiple', 'Net PnL ($)', 'Result', 'Setup', 'Session', 'Timeframe', 'Market Bias',
    'Confidence (1-10)', 'Why Entered', 'What Happened', 'Lesson Learned', 'Mistakes', 'Screenshots Count', 'Screenshots (Drive Links)',
    'Created At', 'Updated At'
  ],
  Accounts: [
    'Account ID', 'Account Name', 'Type', 'Currency', 'Initial Balance ($)', 'Current Balance ($)',
    'Profit Target ($)', 'Daily DD Limit ($)', 'Overall DD Limit ($)', 'Risk Limit %', 'Active Status', 'Created At'
  ],
  Setups: ['Setup ID', 'Name', 'Description', 'Rules / Confluences'],
  Psychology: ['Log ID', 'Date', 'Mood', 'Stress Level (1-5)', 'Energy Level (1-5)', 'Sleep Hours', 'Notes / Observations', 'Created At'],
  Journal: ['Entry ID', 'Date', 'Type', 'Title', 'PnL ($)', 'R Multiple', 'Trade Count', 'Wins', 'Losses', 'How Traded', 'What Learned', 'Improvements / Fixes'],
  Goals: ['Goal ID', 'Title', 'Target Value', 'Current Value', 'Unit', 'Category', 'Deadline', 'Completed Status'],
  'Trading Plan': ['Max Risk %', 'Max Trades/Day', 'Max Losses/Day', 'Allowed Sessions', 'Allowed Setups', 'Risk Rules', 'Notes', 'Updated At'],
  Mistakes: ['Trade UUID', 'Instrument', 'Date', 'Mistakes Identified', 'Net Loss ($)'],
  'Daily Reviews': ['Date', 'Trades Executed', 'P&L ($)', 'Win Rate %', 'Psychology Rating', 'Key Observations'],
  'App Metadata': ['Key', 'Value', 'Last Updated'],
};

/**
 * Helper to update a sheet tab range cleanly by clearing old data first or writing values
 */
async function writeValuesToSheet(accessToken: string, spreadsheetId: string, sheetName: string, values: (string | number)[][]) {
  try {
    const tabWhole = `'${sheetName}'`;
    const rangeNotation = `'${sheetName}'!A1:ZZ50000`;
    
    // 1. Clear existing tab values completely to purge all leftover, stale, or deleted rows
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(tabWhole)}:clear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    ).catch(() => {});

    // Also clear wide range notation as a robust fallback
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(rangeNotation)}:clear`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    ).catch((err) => {
      console.warn(`Clear range warning for ${sheetName}:`, err);
    });

    // 2. Put fresh active values starting at A1
    const writeRange = `'${sheetName}'!A1`;
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          range: writeRange,
          majorDimension: 'ROWS',
          values,
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.warn(`Failed writing to sheet ${sheetName}:`, res.status, errText);
    }
  } catch (err) {
    console.error(`Error writing to sheet tab ${sheetName}:`, err);
  }
}

/**
 * Searches for or creates the "PipVAULT Journal" Google Sheet in the user's Drive, or verifies an existing spreadsheet ID.
 */
export async function ensureSpreadsheet(
  accessToken: string,
  folderId?: string,
  preferredSpreadsheetId?: string
): Promise<SheetInfo> {
  // 1. If preferredSpreadsheetId is supplied, verify accessibility first
  if (preferredSpreadsheetId) {
    try {
      const getRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${preferredSpreadsheetId}?fields=spreadsheetId,spreadsheetUrl`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (getRes.ok) {
        const data = await getRes.json();
        const spreadsheetId = data.spreadsheetId;
        const spreadsheetUrl = data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
        await verifyAndCreateTabs(accessToken, spreadsheetId);
        return { spreadsheetId, spreadsheetUrl };
      }
    } catch (err) {
      console.warn(`Preferred spreadsheet ${preferredSpreadsheetId} verification error, falling back to Drive search:`, err);
    }
  }

  // 2. Search for existing spreadsheet titled "PipVAULT Journal" or legacy titles in Google Drive
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    `(name = 'PipVAULT Journal' or name = 'PipVAULT' or name = 'SURGEX Journal' or name = 'Frenzy Journal') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  )}&fields=files(id,name,webViewLink)`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (searchRes.status === 401) {
    throw new Error(`Failed to access Google Sheets: 401 UNAUTHENTICATED`);
  }

  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      const existing = searchData.files[0];
      const spreadsheetId = existing.id;
      const spreadsheetUrl = existing.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
      
      // Ensure all required tabs exist
      await verifyAndCreateTabs(accessToken, spreadsheetId);
      return { spreadsheetId, spreadsheetUrl };
    }
  }

  // 3. Create new spreadsheet only if no existing spreadsheet was found
  const createBody = {
    properties: {
      title: 'PipVAULT Journal',
    },
    sheets: REQUIRED_SHEETS.map((title) => ({
      properties: { title },
    })),
  };

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createBody),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Google Sheet: ${createRes.status} ${createRes.statusText} - ${errText}`);
  }

  const sheetData = await createRes.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl = sheetData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Move spreadsheet into Frenzy Journal folder if provided
  if (folderId) {
    try {
      await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}?addParents=${folderId}&fields=id,parents`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      // Ignore non-fatal folder move error
    }
  }

  // Write headers to newly created sheets
  await initializeHeaders(accessToken, spreadsheetId);

  return { spreadsheetId, spreadsheetUrl };
}

/**
 * Ensures all required tabs exist in an existing spreadsheet.
 */
async function verifyAndCreateTabs(accessToken: string, spreadsheetId: string) {
  try {
    const getUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`;
    const getRes = await fetch(getUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!getRes.ok) return;

    const data = await getRes.json();
    const existingTitles = new Set(data.sheets?.map((s: { properties: { title: string } }) => s.properties.title) || []);

    const requests = REQUIRED_SHEETS.filter((title) => !existingTitles.has(title)).map((title) => ({
      addSheet: {
        properties: { title },
      },
    }));

    if (requests.length > 0) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests }),
      });
    }

    await initializeHeaders(accessToken, spreadsheetId);
  } catch (e) {
    console.warn('Error in verifyAndCreateTabs:', e);
  }
}

/**
 * Initializes header rows for each tab if empty.
 */
async function initializeHeaders(accessToken: string, spreadsheetId: string) {
  for (const sheetName of REQUIRED_SHEETS) {
    const headers = HEADERS[sheetName];
    if (!headers) continue;

    try {
      const checkUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`'${sheetName}'!A1:Z1`)}`;
      const checkRes = await fetch(checkUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (checkRes.ok) {
        const data = await checkRes.json();
        if (!data.values || data.values.length === 0) {
          await writeValuesToSheet(accessToken, spreadsheetId, sheetName, [headers]);
        }
      }
    } catch {
      // Continue to next sheet
    }
  }
}

/**
 * Batch updates Trades tab in Google Sheets.
 */
export async function syncTradesToSheet(accessToken: string, spreadsheetId: string, trades: Trade[]) {
  const headers = HEADERS.Trades;
  const activeTrades = trades.filter((t) => !t.deleted);
  const rows = activeTrades.map((t) => [
    t.id,
    t.accountId || '',
    t.date || '',
    t.time || '',
    t.instrument || '',
    t.assetClass || '',
    t.direction || '',
    t.entry ?? '',
    t.exit ?? '',
    t.sl ?? '',
    t.tp ?? '',
    t.lotSize ?? '',
    t.riskAmount ?? '',
    t.rMultiple ?? '',
    t.netPnL ?? '',
    t.result || '',
    t.setup || '',
    t.session || '',
    t.timeframe || '',
    t.marketBias || '',
    t.confidence ?? '',
    t.whyEntered || '',
    t.whatHappened || '',
    t.lessonLearned || '',
    (t.mistakes || []).join(', '),
    (t.screenshots || []).length,
    (t.screenshots || [])
      .map((s) => s.driveUrl || (s.driveFileId ? `https://drive.google.com/file/d/${s.driveFileId}/view` : ''))
      .filter(Boolean)
      .join('\n'),
    t.createdAt || new Date().toISOString(),
    t.updatedAt || new Date().toISOString(),
  ]);

  await writeValuesToSheet(accessToken, spreadsheetId, 'Trades', [headers, ...rows]);
}

/**
 * Batch updates Mistakes tab in Google Sheets.
 */
export async function syncMistakesToSheet(accessToken: string, spreadsheetId: string, trades: Trade[]) {
  const headers = HEADERS.Mistakes;
  const activeTradesWithMistakes = trades.filter((t) => !t.deleted && t.mistakes && t.mistakes.length > 0);
  const rows = activeTradesWithMistakes.map((t) => [
    t.id,
    t.instrument || '',
    t.date || '',
    (t.mistakes || []).join(', '),
    t.netPnL !== undefined ? (t.netPnL < 0 ? Math.abs(t.netPnL) : 0) : '',
  ]);
  await writeValuesToSheet(accessToken, spreadsheetId, 'Mistakes', [headers, ...rows]);
}

/**
 * Batch updates Accounts tab in Google Sheets.
 */
export async function syncAccountsToSheet(accessToken: string, spreadsheetId: string, accounts: Account[]) {
  const headers = HEADERS.Accounts;
  const rows = accounts.map((a) => [
    a.id,
    a.name,
    a.type,
    a.currency,
    a.initialBalance,
    a.currentBalance,
    a.profitTarget || '',
    a.dailyDrawdownLimit || '',
    a.overallDrawdownLimit || '',
    a.riskLimitPerTradePercent || '',
    a.active ? 'ACTIVE' : 'INACTIVE',
    a.createdAt || new Date().toISOString(),
  ]);

  await writeValuesToSheet(accessToken, spreadsheetId, 'Accounts', [headers, ...rows]);
}

/**
 * Batch updates Setups tab in Google Sheets.
 */
export async function syncSetupsToSheet(accessToken: string, spreadsheetId: string, setups: Setup[]) {
  const headers = HEADERS.Setups;
  const rows = setups.map((s) => [s.id, s.name, s.description || '', (s.rules || []).join(' | ')]);
  await writeValuesToSheet(accessToken, spreadsheetId, 'Setups', [headers, ...rows]);
}

/**
 * Batch updates Psychology tab in Google Sheets.
 */
export async function syncPsychologyToSheet(accessToken: string, spreadsheetId: string, logs: PsychologyLog[]) {
  const headers = HEADERS.Psychology;
  const rows = logs.map((l) => [
    l.id,
    l.date,
    l.mood,
    l.stressLevel,
    l.energyLevel,
    l.sleepHours,
    l.notes || '',
    l.createdAt || new Date().toISOString(),
  ]);
  await writeValuesToSheet(accessToken, spreadsheetId, 'Psychology', [headers, ...rows]);
}

/**
 * Batch updates Journal tab in Google Sheets.
 */
export async function syncJournalToSheet(accessToken: string, spreadsheetId: string, journals: JournalEntry[]) {
  const headers = HEADERS.Journal;
  const rows = journals.map((j) => [
    j.id,
    j.date,
    j.type,
    j.title || '',
    j.pnl ?? '',
    j.rMultiple ?? '',
    j.tradeCount ?? '',
    j.winCount ?? '',
    j.lossCount ?? '',
    j.howTraded || '',
    j.whatLearned || '',
    j.improvements || '',
  ]);
  await writeValuesToSheet(accessToken, spreadsheetId, 'Journal', [headers, ...rows]);
}

/**
 * Batch updates Goals tab in Google Sheets.
 */
export async function syncGoalsToSheet(accessToken: string, spreadsheetId: string, goals: Goal[]) {
  const headers = HEADERS.Goals;
  const rows = goals.map((g) => [
    g.id,
    g.title,
    g.targetValue,
    g.currentValue,
    g.unit,
    g.category,
    g.deadline || '',
    g.completed ? 'COMPLETED' : 'IN_PROGRESS',
  ]);
  await writeValuesToSheet(accessToken, spreadsheetId, 'Goals', [headers, ...rows]);
}

/**
 * Batch updates Trading Plan tab in Google Sheets.
 */
export async function syncTradingPlanToSheet(accessToken: string, spreadsheetId: string, plan: TradingPlan) {
  const headers = HEADERS['Trading Plan'];
  const row = [
    plan.maxRiskPerTradePercent,
    plan.maxTradesPerDay,
    plan.maxLossesPerDay,
    (plan.allowedSessions || []).join(', '),
    (plan.allowedSetups || []).join(', '),
    (plan.riskRules || []).join(' | '),
    plan.notes || '',
    plan.updatedAt || new Date().toISOString(),
  ];
  await writeValuesToSheet(accessToken, spreadsheetId, 'Trading Plan', [headers, row]);
}

/**
 * Syncs all application collections simultaneously into their respective Google Sheets tabs.
 */
export async function syncAllEntitiesToSheet(
  accessToken: string,
  spreadsheetId: string,
  data: {
    trades: Trade[];
    accounts: Account[];
    setups: Setup[];
    psychLogs: PsychologyLog[];
    journals: JournalEntry[];
    goals: Goal[];
    plan: TradingPlan;
  }
) {
  await Promise.allSettled([
    syncTradesToSheet(accessToken, spreadsheetId, data.trades),
    syncAccountsToSheet(accessToken, spreadsheetId, data.accounts),
    syncSetupsToSheet(accessToken, spreadsheetId, data.setups),
    syncPsychologyToSheet(accessToken, spreadsheetId, data.psychLogs),
    syncJournalToSheet(accessToken, spreadsheetId, data.journals),
    syncGoalsToSheet(accessToken, spreadsheetId, data.goals),
    syncTradingPlanToSheet(accessToken, spreadsheetId, data.plan),
    syncMistakesToSheet(accessToken, spreadsheetId, data.trades),
  ]);
}
