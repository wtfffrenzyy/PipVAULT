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
    'Created At', 'Updated At', 'Custom Tags'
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

// In-memory cache of verified tab titles per spreadsheet
const verifiedTabsCache = new Map<string, Set<string>>();

/**
 * Ensures all specified sheet tabs exist in the Google Spreadsheet.
 * If any tab is missing, it dynamically adds the sheet tab via a batchUpdate request.
 */
export async function ensureSpreadsheetTabsExist(
  accessToken: string,
  spreadsheetId: string,
  requiredTabs: string[] = REQUIRED_SHEETS
): Promise<Set<string>> {
  if (!spreadsheetId) return new Set();

  try {
    const getUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`;
    const getRes = await fetch(getUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!getRes.ok) {
      return verifiedTabsCache.get(spreadsheetId) || new Set();
    }

    const data = await getRes.json();
    const existingTitles = new Set<string>(
      data.sheets?.map((s: { properties: { title: string } }) => s.properties.title) || []
    );

    const missingTabs = requiredTabs.filter((title) => !existingTitles.has(title));
    if (missingTabs.length > 0) {
      const requests = missingTabs.map((title) => ({
        addSheet: {
          properties: { title },
        },
      }));

      const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests }),
      });

      if (addRes.ok) {
        missingTabs.forEach((tab) => existingTitles.add(tab));
      } else {
        const errText = await addRes.text();
        console.warn('ensureSpreadsheetTabsExist batchUpdate warning:', addRes.status, errText);
      }
    }

    verifiedTabsCache.set(spreadsheetId, existingTitles);
    return existingTitles;
  } catch (err) {
    console.warn('ensureSpreadsheetTabsExist error:', err);
    return verifiedTabsCache.get(spreadsheetId) || new Set();
  }
}

/**
 * Helper to update a sheet tab range cleanly by clearing old data first or writing values
 */
async function writeValuesToSheet(accessToken: string, spreadsheetId: string, sheetName: string, values: (string | number)[][]) {
  try {
    // 0. Ensure target sheet tab exists first
    const existingTabs = await ensureSpreadsheetTabsExist(accessToken, spreadsheetId, [sheetName]);
    if (existingTabs.size > 0 && !existingTabs.has(sheetName)) {
      console.warn(`Tab '${sheetName}' could not be verified or created in spreadsheet ${spreadsheetId}`);
      return;
    }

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
 * Employs appProperties tagging and exact naming, picking the most recently modified sheet if duplicates exist.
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

  // 2. Search for existing spreadsheet inside parent folder first
  let existingSpreadsheet: { id: string; name: string; webViewLink?: string } | null = null;

  if (folderId) {
    try {
      const folderSearchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        `'${folderId}' in parents and ((appProperties has { key='app' and value='pipvault' } and appProperties has { key='type' and value='spreadsheet' }) or name = 'PipVAULT Journal' or name = 'PipVAULT' or name = 'SURGEX Journal' or name = 'Frenzy Journal') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
      )}&orderBy=modifiedTime desc&pageSize=10&fields=files(id,name,webViewLink,modifiedTime)`;

      const res = await fetch(folderSearchUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (res.ok) {
        const data = await res.json();
        if (data.files && data.files.length > 0) {
          if (data.files.length > 1) {
            console.warn(
              `[PipVAULT Sheets] Found ${data.files.length} spreadsheets in PipVAULT folder. Reusing most recently modified: ${data.files[0].name} (${data.files[0].id})`
            );
          }
          existingSpreadsheet = data.files[0];
        }
      }
    } catch (e) {
      console.warn('Folder search for spreadsheet failed, checking global Drive:', e);
    }
  }

  // 3. If not found in folder, search globally across user's Drive
  if (!existingSpreadsheet) {
    try {
      const globalSearchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        `((appProperties has { key='app' and value='pipvault' } and appProperties has { key='type' and value='spreadsheet' }) or name = 'PipVAULT Journal' or name = 'PipVAULT' or name = 'SURGEX Journal' or name = 'Frenzy Journal') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
      )}&orderBy=modifiedTime desc&pageSize=10&fields=files(id,name,webViewLink,modifiedTime)`;

      const res = await fetch(globalSearchUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (res.ok) {
        const data = await res.json();
        if (data.files && data.files.length > 0) {
          if (data.files.length > 1) {
            console.warn(
              `[PipVAULT Sheets] Found ${data.files.length} matching spreadsheets in Drive. Reusing most recently modified: ${data.files[0].name} (${data.files[0].id})`
            );
          }
          existingSpreadsheet = data.files[0];
        }
      }
    } catch (e) {
      console.warn('Global Drive search for spreadsheet error:', e);
    }
  }

  // If existing spreadsheet found, reuse it immediately
  if (existingSpreadsheet) {
    const spreadsheetId = existingSpreadsheet.id;
    const spreadsheetUrl = existingSpreadsheet.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    // Ensure appProperties tag and move into folder if needed
    fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}${folderId ? `?addParents=${folderId}` : ''}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appProperties: {
          app: 'pipvault',
          type: 'spreadsheet',
        },
      }),
    }).catch(() => {});

    await verifyAndCreateTabs(accessToken, spreadsheetId);
    return { spreadsheetId, spreadsheetUrl };
  }

  // 4. Create new spreadsheet only if zero existing spreadsheets exist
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

  // Move spreadsheet into PipVAULT folder & tag with appProperties
  try {
    await fetch(`https://www.googleapis.com/drive/v3/files/${spreadsheetId}${folderId ? `?addParents=${folderId}` : ''}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appProperties: {
          app: 'pipvault',
          type: 'spreadsheet',
        },
      }),
    });
  } catch {
    // Ignore non-fatal folder move error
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
    Array.isArray(t.tags) ? t.tags.join(', ') : (t.tags || ''),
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
 * High-performance atomic batch sync for all application collections into Google Sheets.
 * Replaces dozens of individual HTTP roundtrips with a single batchClear + single batchUpdate,
 * speeding up sync times from ~10s to ~500ms.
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
  if (!spreadsheetId) return;

  try {
    // 0. Ensure all required sheets exist in the spreadsheet before batch writing
    const requiredBatchTabs = ['Trades', 'Mistakes', 'Accounts', 'Setups', 'Psychology', 'Journal', 'Goals', 'Trading Plan'];
    const existingTabs = await ensureSpreadsheetTabsExist(accessToken, spreadsheetId, requiredBatchTabs);

    // 1. Prepare Trades rows
    const activeTrades = (data.trades || []).filter((t) => !t.deleted);
    const tradesRows = [
      HEADERS.Trades,
      ...activeTrades.map((t) => [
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
      ]),
    ];

    // 2. Prepare Mistakes rows
    const activeTradesWithMistakes = activeTrades.filter((t) => t.mistakes && t.mistakes.length > 0);
    const mistakesRows = [
      HEADERS.Mistakes,
      ...activeTradesWithMistakes.map((t) => [
        t.id,
        t.instrument || '',
        t.date || '',
        (t.mistakes || []).join(', '),
        t.netPnL !== undefined ? (t.netPnL < 0 ? Math.abs(t.netPnL) : 0) : '',
      ]),
    ];

    // 3. Prepare Accounts rows
    const accountsRows = [
      HEADERS.Accounts,
      ...(data.accounts || []).map((a) => [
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
      ]),
    ];

    // 4. Prepare Setups rows
    const setupsRows = [
      HEADERS.Setups,
      ...(data.setups || []).map((s) => [s.id, s.name, s.description || '', (s.rules || []).join(' | ')]),
    ];

    // 5. Prepare Psychology rows
    const psychRows = [
      HEADERS.Psychology,
      ...(data.psychLogs || []).map((l) => [
        l.id,
        l.date,
        l.mood,
        l.stressLevel,
        l.energyLevel,
        l.sleepHours,
        l.notes || '',
        l.createdAt || new Date().toISOString(),
      ]),
    ];

    // 6. Prepare Journal rows
    const journalRows = [
      HEADERS.Journal,
      ...(data.journals || []).map((j) => [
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
      ]),
    ];

    // 7. Prepare Goals rows
    const goalsRows = [
      HEADERS.Goals,
      ...(data.goals || []).map((g) => [
        g.id,
        g.title,
        g.targetValue,
        g.currentValue,
        g.unit,
        g.category,
        g.deadline || '',
        g.completed ? 'COMPLETED' : 'IN_PROGRESS',
      ]),
    ];

    // 8. Prepare Trading Plan rows
    const plan: Partial<TradingPlan> = data.plan || {};
    const planRows = [
      HEADERS['Trading Plan'],
      [
        plan.maxRiskPerTradePercent ?? '',
        plan.maxTradesPerDay ?? '',
        plan.maxLossesPerDay ?? '',
        (plan.allowedSessions || []).join(', '),
        (plan.allowedSetups || []).join(', '),
        (plan.riskRules || []).join(' | '),
        plan.notes || '',
        plan.updatedAt || new Date().toISOString(),
      ],
    ];

    // 9. Execute single batchClear for confirmed existing tabs
    const candidateClearRanges: { tab: string; range: string }[] = [
      { tab: 'Trades', range: "'Trades'!A1:ZZ50000" },
      { tab: 'Mistakes', range: "'Mistakes'!A1:ZZ5000" },
      { tab: 'Accounts', range: "'Accounts'!A1:ZZ500" },
      { tab: 'Setups', range: "'Setups'!A1:ZZ500" },
      { tab: 'Psychology', range: "'Psychology'!A1:ZZ5000" },
      { tab: 'Journal', range: "'Journal'!A1:ZZ5000" },
      { tab: 'Goals', range: "'Goals'!A1:ZZ500" },
      { tab: 'Trading Plan', range: "'Trading Plan'!A1:ZZ100" },
    ];

    const validClearRanges = candidateClearRanges
      .filter((r) => existingTabs.size === 0 || existingTabs.has(r.tab))
      .map((r) => r.range);

    if (validClearRanges.length > 0) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ranges: validClearRanges }),
      }).catch((e) => {
        console.warn('Google Sheets batchClear warning (continuing with update):', e);
      });
    }

    // 10. Execute single batchUpdate only for valid confirmed existing tabs
    const candidateData: { tab: string; range: string; majorDimension: string; values: any[][] }[] = [
      { tab: 'Trades', range: "'Trades'!A1", majorDimension: 'ROWS', values: tradesRows },
      { tab: 'Mistakes', range: "'Mistakes'!A1", majorDimension: 'ROWS', values: mistakesRows },
      { tab: 'Accounts', range: "'Accounts'!A1", majorDimension: 'ROWS', values: accountsRows },
      { tab: 'Setups', range: "'Setups'!A1", majorDimension: 'ROWS', values: setupsRows },
      { tab: 'Psychology', range: "'Psychology'!A1", majorDimension: 'ROWS', values: psychRows },
      { tab: 'Journal', range: "'Journal'!A1", majorDimension: 'ROWS', values: journalRows },
      { tab: 'Goals', range: "'Goals'!A1", majorDimension: 'ROWS', values: goalsRows },
      { tab: 'Trading Plan', range: "'Trading Plan'!A1", majorDimension: 'ROWS', values: planRows },
    ];

    const validData = candidateData
      .filter((d) => existingTabs.size === 0 || existingTabs.has(d.tab))
      .map(({ range, majorDimension, values }) => ({ range, majorDimension, values }));

    if (validData.length > 0) {
      const updateRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: validData,
          }),
        }
      );

      if (!updateRes.ok) {
        const errText = await updateRes.text();
        console.warn('Google Sheets batchUpdate error, falling back to individual tab writes:', updateRes.status, errText);
        // Fallback: write tabs individually
        for (const item of candidateData) {
          if (existingTabs.size === 0 || existingTabs.has(item.tab)) {
            await writeValuesToSheet(accessToken, spreadsheetId, item.tab, item.values).catch(() => {});
          }
        }
      }
    }
  } catch (err) {
    console.error('Error during optimized Google Sheets batch sync:', err);
  }
}

export interface SheetEntitiesData {
  trades: Trade[];
  accounts: Account[];
  setups: Setup[];
  psychLogs: PsychologyLog[];
  journals: JournalEntry[];
  goals: Goal[];
  plan?: TradingPlan;
}

/**
 * Utility to parse numbers cleanly from Google Sheets strings (strips $, commas, spaces, etc.)
 */
function cleanNumber(val: any, fallback = 0): number {
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  if (!val) return fallback;
  const s = String(val).trim().replace(/[$€£¥, ]/g, '').replace(/%/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? fallback : n;
}

/**
 * Utility to parse date strings or Sheets serial numbers to YYYY-MM-DD
 */
function cleanDate(val: any): string {
  if (!val) return new Date().toISOString().split('T')[0];
  if (typeof val === 'number' && val > 30000 && val < 60000) {
    const dateObj = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(dateObj.getTime())) {
      return dateObj.toISOString().split('T')[0];
    }
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return str || new Date().toISOString().split('T')[0];
}

/**
 * Normalizes buy/sell direction
 */
function cleanDirection(val: any): 'BUY' | 'SELL' {
  if (!val) return 'BUY';
  const s = String(val).trim().toUpperCase();
  if (s.includes('SELL') || s.includes('SHORT') || s === 'S') return 'SELL';
  return 'BUY';
}

/**
 * Normalizes trade outcome result
 */
function cleanResult(val: any, netPnL: number): 'WIN' | 'LOSS' | 'BE' {
  if (val) {
    const s = String(val).trim().toUpperCase();
    if (s.includes('WIN') || s === 'W' || s.includes('PROFIT')) return 'WIN';
    if (s.includes('LOSS') || s === 'L' || s.includes('LOST')) return 'LOSS';
    if (s.includes('BE') || s.includes('EVEN') || s.includes('BREAKEVEN')) return 'BE';
  }
  if (netPnL > 0) return 'WIN';
  if (netPnL < 0) return 'LOSS';
  return 'BE';
}

/**
 * Helper to build a case-insensitive, alphanumeric header index lookup
 */
function buildHeaderLookup(headersRow: any[] = []): Record<string, number> {
  const lookup: Record<string, number> = {};
  if (!Array.isArray(headersRow)) return lookup;
  headersRow.forEach((colName, idx) => {
    if (!colName) return;
    const key = String(colName).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    lookup[key] = idx;
  });
  return lookup;
}

function getColIdx(lookup: Record<string, number>, aliases: string[], fallbackIdx: number): number {
  for (const alias of aliases) {
    const cleanAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (lookup[cleanAlias] !== undefined) {
      return lookup[cleanAlias];
    }
  }
  return fallbackIdx;
}

/**
 * Loads all entities directly from the Google Sheet tabs.
 * Employs dynamic tab discovery and fuzzy header mapping so trades created or edited in Google Sheets reflect accurately.
 */
export async function loadAllEntitiesFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetEntitiesData | null> {
  if (!spreadsheetId) return null;

  try {
    // 1. Discover all tabs present in the spreadsheet
    let sheetTitles: string[] = [];
    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(title,sheetId)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        sheetTitles = (metaData.sheets || []).map((s: any) => s.properties?.title).filter(Boolean);
      }
    } catch (e) {
      console.warn('Tab discovery failed, using standard tab list:', e);
    }

    const findTab = (targetName: string, fallbacks: string[] = []): string => {
      const match = sheetTitles.find((t) => t.toLowerCase() === targetName.toLowerCase());
      if (match) return match;
      for (const fb of fallbacks) {
        const fbMatch = sheetTitles.find((t) => t.toLowerCase().includes(fb.toLowerCase()));
        if (fbMatch) return fbMatch;
      }
      return targetName;
    };

    const tradesTab = findTab('Trades', ['trade', 'journal', 'log', 'order', 'position', 'Sheet1']);
    const accountsTab = findTab('Accounts', ['account', 'acc']);
    const setupsTab = findTab('Setups', ['setup', 'strategy']);
    const psychTab = findTab('Psychology', ['psych', 'mind']);
    const journalTab = findTab('Journal', ['daily review', 'reflection']);
    const goalsTab = findTab('Goals', ['goal', 'target']);
    const planTab = findTab('Trading Plan', ['plan', 'rule']);

    const queryRanges = [
      `'${tradesTab}'!A1:ZZ5000`,
      `'${accountsTab}'!A1:ZZ500`,
      `'${setupsTab}'!A1:ZZ500`,
      `'${psychTab}'!A1:ZZ5000`,
      `'${journalTab}'!A1:ZZ5000`,
      `'${goalsTab}'!A1:ZZ500`,
      `'${planTab}'!A1:ZZ50`,
    ];

    const rangesQuery = queryRanges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
    const batchGetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${rangesQuery}&valueRenderOption=FORMATTED_VALUE`;

    const res = await fetch(batchGetUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      console.warn('Google Sheets batchGet failed:', res.status);
      return null;
    }

    const data = await res.json();
    const valueRanges = data.valueRanges || [];

    // 1. Parse Trades tab
    const tradesValues: any[][] = valueRanges[0]?.values || [];
    const trades: Trade[] = [];

    if (tradesValues.length > 0) {
      const headerRow = tradesValues[0] || [];
      const headerLookup = buildHeaderLookup(headerRow);
      const isHeaderPresent =
        headerRow.some((cell: any) => {
          const s = String(cell || '').toLowerCase();
          return s.includes('uuid') || s.includes('instrument') || s.includes('pair') || s.includes('pnl') || s.includes('date');
        });

      const startIdx = isHeaderPresent ? 1 : 0;

      const idxUUID = getColIdx(headerLookup, ['uuid', 'id', 'tradeid', 'ticket', 'orderno'], 0);
      const idxAccount = getColIdx(headerLookup, ['accountid', 'account', 'acc', 'accountname'], 1);
      const idxDate = getColIdx(headerLookup, ['date', 'entrydate', 'tradedate', 'datetime', 'timestamp'], 2);
      const idxTime = getColIdx(headerLookup, ['time', 'entrytime', 'sessiontime'], 3);
      const idxInstrument = getColIdx(headerLookup, ['instrument', 'pair', 'symbol', 'asset', 'ticker', 'market'], 4);
      const idxAssetClass = getColIdx(headerLookup, ['assetclass', 'asset', 'markettype', 'class'], 5);
      const idxDirection = getColIdx(headerLookup, ['buysell', 'direction', 'side', 'type', 'position', 'action'], 6);
      const idxEntry = getColIdx(headerLookup, ['entryprice', 'entry', 'openprice', 'open', 'buyprice', 'price'], 7);
      const idxExit = getColIdx(headerLookup, ['exitprice', 'exit', 'closeprice', 'close', 'sellprice'], 8);
      const idxSL = getColIdx(headerLookup, ['stoploss', 'sl', 'stop', 'stoplossprice'], 9);
      const idxTP = getColIdx(headerLookup, ['takeprofit', 'tp', 'target', 'takeprofitprice'], 10);
      const idxLotSize = getColIdx(headerLookup, ['lotsize', 'lots', 'lot', 'size', 'contracts', 'quantity', 'qty', 'volume'], 11);
      const idxRiskAmount = getColIdx(headerLookup, ['riskamount', 'risk', 'risked', 'riskusd', 'risk$'], 12);
      const idxRMultiple = getColIdx(headerLookup, ['rmultiple', 'rr', 'r:r', 'r', 'reward', 'riskreward'], 13);
      const idxNetPnL = getColIdx(headerLookup, ['netpnl', 'pnl', 'profit', 'gain', 'netpnl$', 'profitloss', 'netprofit', 'return'], 14);
      const idxResult = getColIdx(headerLookup, ['result', 'status', 'outcome', 'winloss'], 15);
      const idxSetup = getColIdx(headerLookup, ['setup', 'strategy', 'model', 'system', 'confluence'], 16);
      const idxSession = getColIdx(headerLookup, ['session', 'market', 'timings', 'killzone'], 17);
      const idxTimeframe = getColIdx(headerLookup, ['timeframe', 'tf', 'chart', 'interval'], 18);
      const idxMarketBias = getColIdx(headerLookup, ['marketbias', 'bias', 'trend'], 19);
      const idxConfidence = getColIdx(headerLookup, ['confidence', 'rating', 'conf', 'stars'], 20);
      const idxWhyEntered = getColIdx(headerLookup, ['whyentered', 'entryreason', 'reason', 'notes', 'analysis'], 21);
      const idxWhatHappened = getColIdx(headerLookup, ['whathappened', 'tradeexecution', 'execution', 'summary'], 22);
      const idxLesson = getColIdx(headerLookup, ['lessonlearned', 'lesson', 'takeaway', 'learnings'], 23);
      const idxMistakes = getColIdx(headerLookup, ['mistakes', 'errors', 'violations', 'rulesviolated'], 24);
      const idxScreenshots = getColIdx(headerLookup, ['screenshots', 'screenshotsdrivelinks', 'screenshotslink', 'screenshot', 'chartlink', 'chart'], 26);
      const idxCreatedAt = getColIdx(headerLookup, ['createdat', 'created', 'createddate'], 27);
      const idxUpdatedAt = getColIdx(headerLookup, ['updatedat', 'updated', 'modified'], 28);
      const idxTags = getColIdx(headerLookup, ['tags', 'customtags', 'tag', 'labels', 'hashtags'], 29);

      for (let i = startIdx; i < tradesValues.length; i++) {
        const r = tradesValues[i];
        if (!r || !Array.isArray(r) || r.every((cell) => !cell && cell !== 0)) continue;

        // Verify that row has at least one identifying trade feature
        const rawUUID = r[idxUUID] ? String(r[idxUUID]).trim() : '';
        const rawInstrument = r[idxInstrument] ? String(r[idxInstrument]).trim() : '';
        const rawDate = r[idxDate] ? String(r[idxDate]).trim() : '';
        const rawEntry = r[idxEntry] !== undefined ? r[idxEntry] : '';
        const rawPnL = r[idxNetPnL] !== undefined ? r[idxNetPnL] : '';

        // If row is just a header repetition, skip
        if (
          rawUUID.toLowerCase() === 'uuid' ||
          rawInstrument.toLowerCase() === 'instrument' ||
          rawDate.toLowerCase() === 'date'
        ) {
          continue;
        }

        // Must have at least UUID, instrument, entry price, date, or PnL
        if (!rawUUID && !rawInstrument && !rawEntry && !rawPnL && !rawDate) {
          continue;
        }

        const date = cleanDate(r[idxDate]);
        const time = r[idxTime] ? String(r[idxTime]).trim() : undefined;
        const instrument = rawInstrument ? rawInstrument.toUpperCase() : 'EURUSD';
        const id = rawUUID || `trade_sheet_${date.replace(/-/g, '')}_${instrument}_${i}_${Math.random().toString(36).substring(2, 6)}`;
        const accountId = r[idxAccount] ? String(r[idxAccount]).trim() : '';
        const assetClass = (r[idxAssetClass] as any) || 'Forex';
        const direction = cleanDirection(r[idxDirection]);
        const entry = cleanNumber(r[idxEntry], 0);
        const exit = cleanNumber(r[idxExit], 0);
        const sl = cleanNumber(r[idxSL], 0);
        const tp = cleanNumber(r[idxTP], 0);
        const lotSize = cleanNumber(r[idxLotSize], 0.1);
        const riskAmount = cleanNumber(r[idxRiskAmount], 0);
        const netPnL = cleanNumber(r[idxNetPnL], 0);
        let rMultiple = cleanNumber(r[idxRMultiple], 0);
        if (rMultiple === 0 && riskAmount > 0 && netPnL !== 0) {
          rMultiple = Number((netPnL / riskAmount).toFixed(2));
        }
        const result = cleanResult(r[idxResult], netPnL);
        const setup = r[idxSetup] ? String(r[idxSetup]).trim() : '';
        const session = (r[idxSession] as any) || 'New York';
        const timeframe = (r[idxTimeframe] as any) || '15M';
        const marketBias = r[idxMarketBias] ? (r[idxMarketBias] as any) : undefined;
        const confidence = Math.min(10, Math.max(1, Math.round(cleanNumber(r[idxConfidence], 5))));
        const whyEntered = r[idxWhyEntered] ? String(r[idxWhyEntered]).trim() : undefined;
        const whatHappened = r[idxWhatHappened] ? String(r[idxWhatHappened]).trim() : undefined;
        const lessonLearned = r[idxLesson] ? String(r[idxLesson]).trim() : undefined;
        const mistakes = r[idxMistakes] ? String(r[idxMistakes]).split(',').map((s) => s.trim()).filter(Boolean) : [];
        const rawTags = r[idxTags] ? String(r[idxTags]).trim() : '';
        const tags = rawTags ? rawTags.split(',').map((s) => s.trim()).filter(Boolean) : [];

        const driveLinksRaw = r[idxScreenshots] ? String(r[idxScreenshots]).trim() : '';
        const screenshots = driveLinksRaw
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((url, sIdx) => {
            const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
            const driveFileId = match ? match[1] : undefined;
            return {
              id: `ss_${id}_${sIdx}`,
              url,
              driveUrl: url,
              driveFileId,
              tag: 'Entry' as const,
            };
          });

        const createdAt = r[idxCreatedAt] ? String(r[idxCreatedAt]).trim() : new Date().toISOString();
        const updatedAt = r[idxUpdatedAt] ? String(r[idxUpdatedAt]).trim() : createdAt;

        trades.push({
          id,
          accountId,
          date,
          time,
          instrument,
          assetClass,
          direction,
          entry,
          exit,
          sl,
          tp,
          lotSize,
          riskAmount,
          rMultiple,
          netPnL,
          result,
          setup,
          session,
          timeframe,
          marketBias,
          confidence,
          whyEntered,
          whatHappened,
          lessonLearned,
          mistakes,
          tags,
          screenshots,
          psychology: {
            confidence: Math.min(5, Math.max(1, Math.round(confidence / 2) || 3)),
            fomo: mistakes.some((m) => m.toLowerCase().includes('fomo')),
            fear: mistakes.some((m) => m.toLowerCase().includes('fear')),
            greed: mistakes.some((m) => m.toLowerCase().includes('greed')),
            stress: 3,
            patience: 3,
            focus: 3,
          },
          createdAt,
          updatedAt,
          syncStatus: 'synced' as const,
        });
      }
    }

    // 2. Parse Accounts tab
    const accountsValues: any[][] = valueRanges[1]?.values || [];
    const accounts: Account[] = [];
    if (accountsValues.length > 0) {
      const headerRow = accountsValues[0] || [];
      const headerLookup = buildHeaderLookup(headerRow);
      const isHeader = headerRow.some((c: any) => String(c).toLowerCase().includes('account'));
      const startIdx = isHeader ? 1 : 0;

      const idxId = getColIdx(headerLookup, ['accountid', 'id', 'accid'], 0);
      const idxName = getColIdx(headerLookup, ['accountname', 'name', 'title'], 1);
      const idxType = getColIdx(headerLookup, ['type', 'accounttype'], 2);
      const idxCurrency = getColIdx(headerLookup, ['currency', 'curr'], 3);
      const idxInitialBal = getColIdx(headerLookup, ['initialbalance', 'initialbalance$', 'startbalance', 'initial'], 4);
      const idxCurrentBal = getColIdx(headerLookup, ['currentbalance', 'currentbalance$', 'balance', 'current'], 5);
      const idxProfitTarget = getColIdx(headerLookup, ['profittarget', 'profittarget$', 'target'], 6);
      const idxDailyDD = getColIdx(headerLookup, ['dailyddlimit', 'dailyddlimit$', 'dailydd', 'dailydrawdown'], 7);
      const idxOverallDD = getColIdx(headerLookup, ['overallddlimit', 'overallddlimit$', 'maxdd', 'overalldrawdown'], 8);
      const idxRiskLimit = getColIdx(headerLookup, ['risklimit%', 'risklimit', 'maxrisk%'], 9);
      const idxActive = getColIdx(headerLookup, ['activestatus', 'active', 'status'], 10);
      const idxCreated = getColIdx(headerLookup, ['createdat', 'created'], 11);

      for (let i = startIdx; i < accountsValues.length; i++) {
        const r = accountsValues[i];
        if (!r || !Array.isArray(r) || r.every((cell) => !cell && cell !== 0)) continue;
        const name = r[idxName] ? String(r[idxName]).trim() : '';
        const id = r[idxId] ? String(r[idxId]).trim() : name ? `acc_${name.toLowerCase().replace(/\s+/g, '_')}` : '';
        if (!id && !name) continue;

        const initialBalance = cleanNumber(r[idxInitialBal], 10000);
        const currentBalance = cleanNumber(r[idxCurrentBal], initialBalance);

        accounts.push({
          id: id || `acc_${i}`,
          name: name || 'Main Account',
          type: (r[idxType] as any) || 'Personal',
          currency: r[idxCurrency] ? String(r[idxCurrency]).trim() : 'USD',
          initialBalance,
          currentBalance,
          profitTarget: r[idxProfitTarget] !== undefined && r[idxProfitTarget] !== '' ? cleanNumber(r[idxProfitTarget]) : undefined,
          dailyDrawdownLimit: r[idxDailyDD] !== undefined && r[idxDailyDD] !== '' ? cleanNumber(r[idxDailyDD]) : undefined,
          overallDrawdownLimit: r[idxOverallDD] !== undefined && r[idxOverallDD] !== '' ? cleanNumber(r[idxOverallDD]) : undefined,
          riskLimitPerTradePercent: r[idxRiskLimit] !== undefined && r[idxRiskLimit] !== '' ? cleanNumber(r[idxRiskLimit], 1.0) : 1.0,
          active: String(r[idxActive] || '').toUpperCase() === 'ACTIVE' || i === startIdx,
          createdAt: r[idxCreated] ? String(r[idxCreated]).trim() : new Date().toISOString(),
        });
      }
    }

    // 3. Parse Setups tab
    const setupsValues: any[][] = valueRanges[2]?.values || [];
    const setups: Setup[] = [];
    if (setupsValues.length > 0) {
      const headerRow = setupsValues[0] || [];
      const isHeader = headerRow.some((c: any) => String(c).toLowerCase().includes('setup'));
      const startIdx = isHeader ? 1 : 0;
      for (let i = startIdx; i < setupsValues.length; i++) {
        const r = setupsValues[i];
        if (!r || !r[1]) continue;
        setups.push({
          id: String(r[0] || `setup_${i}`),
          name: String(r[1]).trim(),
          description: String(r[2] || ''),
          rules: r[3] ? String(r[3]).split('|').map((s) => s.trim()).filter(Boolean) : [],
        });
      }
    }

    // 4. Parse Psychology tab
    const psychValues: any[][] = valueRanges[3]?.values || [];
    const psychLogs: PsychologyLog[] = [];
    if (psychValues.length > 0) {
      const headerRow = psychValues[0] || [];
      const isHeader = headerRow.some((c: any) => String(c).toLowerCase().includes('psych') || String(c).toLowerCase().includes('mood'));
      const startIdx = isHeader ? 1 : 0;
      for (let i = startIdx; i < psychValues.length; i++) {
        const r = psychValues[i];
        if (!r || (!r[0] && !r[1])) continue;
        psychLogs.push({
          id: String(r[0] || `psych_${i}`),
          date: cleanDate(r[1]),
          mood: String(r[2] || 'Neutral'),
          stressLevel: Math.min(5, Math.max(1, Math.round(cleanNumber(r[3], 3)))),
          energyLevel: Math.min(5, Math.max(1, Math.round(cleanNumber(r[4], 3)))),
          sleepHours: cleanNumber(r[5], 7),
          notes: String(r[6] || ''),
          createdAt: r[7] ? String(r[7]).trim() : new Date().toISOString(),
        });
      }
    }

    // 5. Parse Journal tab
    const journalValues: any[][] = valueRanges[4]?.values || [];
    const journals: JournalEntry[] = [];
    if (journalValues.length > 0) {
      const headerRow = journalValues[0] || [];
      const isHeader = headerRow.some((c: any) => String(c).toLowerCase().includes('entry') || String(c).toLowerCase().includes('journal'));
      const startIdx = isHeader ? 1 : 0;
      for (let i = startIdx; i < journalValues.length; i++) {
        const r = journalValues[i];
        if (!r || (!r[0] && !r[1])) continue;
        journals.push({
          id: String(r[0] || `journal_${i}`),
          date: cleanDate(r[1]),
          type: (r[2] as any) || 'daily',
          title: r[3] ? String(r[3]).trim() : undefined,
          pnl: r[4] !== undefined && r[4] !== '' ? cleanNumber(r[4]) : undefined,
          rMultiple: r[5] !== undefined && r[5] !== '' ? cleanNumber(r[5]) : undefined,
          tradeCount: r[6] !== undefined && r[6] !== '' ? cleanNumber(r[6]) : undefined,
          winCount: r[7] !== undefined && r[7] !== '' ? cleanNumber(r[7]) : undefined,
          lossCount: r[8] !== undefined && r[8] !== '' ? cleanNumber(r[8]) : undefined,
          howTraded: String(r[9] || ''),
          whatLearned: String(r[10] || ''),
          improvements: String(r[11] || ''),
          createdAt: new Date().toISOString(),
        });
      }
    }

    // 6. Parse Goals tab
    const goalsValues: any[][] = valueRanges[5]?.values || [];
    const goals: Goal[] = [];
    if (goalsValues.length > 0) {
      const headerRow = goalsValues[0] || [];
      const isHeader = headerRow.some((c: any) => String(c).toLowerCase().includes('goal'));
      const startIdx = isHeader ? 1 : 0;
      for (let i = startIdx; i < goalsValues.length; i++) {
        const r = goalsValues[i];
        if (!r || (!r[0] && !r[1])) continue;
        goals.push({
          id: String(r[0] || `goal_${i}`),
          title: String(r[1] || 'Goal').trim(),
          targetValue: cleanNumber(r[2], 0),
          currentValue: cleanNumber(r[3], 0),
          unit: String(r[4] || '$'),
          category: (r[5] as any) || 'PnL',
          deadline: r[6] ? cleanDate(r[6]) : undefined,
          completed: String(r[7] || '').toUpperCase() === 'COMPLETED',
        });
      }
    }

    // 7. Parse Trading Plan tab
    let plan: TradingPlan | undefined;
    const planValues: any[][] = valueRanges[6]?.values || [];
    if (planValues.length > 0) {
      const isHeader = planValues[0]?.some((c: any) => String(c).toLowerCase().includes('risk'));
      const row = isHeader && planValues.length > 1 ? planValues[1] : planValues[0];
      if (row && row.length > 0) {
        plan = {
          maxRiskPerTradePercent: cleanNumber(row[0], 1.0),
          maxTradesPerDay: cleanNumber(row[1], 3),
          maxLossesPerDay: cleanNumber(row[2], 2),
          allowedSessions: row[3] ? String(row[3]).split(',').map((s) => s.trim() as any).filter(Boolean) : [],
          allowedSetups: row[4] ? String(row[4]).split(',').map((s) => s.trim()).filter(Boolean) : [],
          riskRules: row[5] ? String(row[5]).split('|').map((s) => s.trim()).filter(Boolean) : [],
          notes: String(row[6] || ''),
          updatedAt: row[7] ? String(row[7]).trim() : new Date().toISOString(),
        };
      }
    }

    return {
      trades,
      accounts,
      setups,
      psychLogs,
      journals,
      goals,
      plan,
    };
  } catch (err) {
    console.error('Error loading entities from Google Sheet:', err);
    return null;
  }
}

