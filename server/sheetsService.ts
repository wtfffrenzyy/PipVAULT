/**
 * Server-side Google Sheets service for PipVAULT REST API.
 * Provides direct CRUD operations onto Google Sheets tabs with single-request batchGet,
 * formatted tab schemas, in-place updates, and non-destructive soft-deletes.
 */

export const TAB_HEADERS: Record<string, string[]> = {
  Trades: [
    'UUID', 'Account ID', 'Date', 'Time', 'Instrument', 'Asset Class', 'Buy/Sell',
    'Entry Price', 'Exit Price', 'Stop Loss', 'Take Profit', 'Lot Size', 'Risk Amount ($)',
    'R Multiple', 'Net PnL ($)', 'Result', 'Setup', 'Session', 'Timeframe', 'Market Bias',
    'Confidence (1-10)', 'Why Entered', 'What Happened', 'Lesson Learned', 'Mistakes',
    'Screenshots Count', 'Screenshots (Drive Links)', 'Created At', 'Updated At', 'Custom Tags', 'Deleted'
  ],
  Accounts: [
    'Account ID', 'Account Name', 'Type', 'Currency', 'Initial Balance ($)', 'Current Balance ($)',
    'Profit Target ($)', 'Daily DD Limit ($)', 'Overall DD Limit ($)', 'Risk Limit %', 'Active Status', 'Created At', 'Deleted'
  ],
  Setups: ['Setup ID', 'Name', 'Description', 'Rules / Confluences', 'Deleted'],
  PlaybookSetups: ['Setup ID', 'Name', 'Description', 'Rules / Confluences', 'Deleted'],
  Psychology: ['Log ID', 'Date', 'Mood', 'Stress Level (1-5)', 'Energy Level (1-5)', 'Sleep Hours', 'Notes / Observations', 'Created At', 'Deleted'],
  Journal: ['Entry ID', 'Date', 'Type', 'Title', 'PnL ($)', 'R Multiple', 'Trade Count', 'Wins', 'Losses', 'How Traded', 'What Learned', 'Improvements / Fixes', 'Deleted'],
  Goals: ['Goal ID', 'Title', 'Target Value', 'Current Value', 'Unit', 'Category', 'Deadline', 'Completed Status', 'Deleted'],
  'Trading Plan': ['Max Risk %', 'Max Trades/Day', 'Max Losses/Day', 'Allowed Sessions', 'Allowed Setups', 'Risk Rules', 'Notes', 'Updated At'],
  TradingPlan: ['Max Risk %', 'Max Trades/Day', 'Max Losses/Day', 'Allowed Sessions', 'Allowed Setups', 'Risk Rules', 'Notes', 'Updated At'],
  Mistakes: ['Trade UUID', 'Instrument', 'Date', 'Mistakes Identified', 'Net Loss ($)'],
  'Daily Reviews': ['Date', 'Trades Executed', 'P&L ($)', 'Win Rate %', 'Psychology Rating', 'Key Observations'],
  'App Metadata': ['Key', 'Value', 'Last Updated'],
  Settings: ['Key', 'Value', 'Updated At'],
};

/**
 * Ensures tab exists in spreadsheet before reading or writing.
 */
export async function ensureServerTabExists(accessToken: string, spreadsheetId: string, tabName: string): Promise<boolean> {
  try {
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`;
    const metaRes = await fetch(metaUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!metaRes.ok) return false;
    const metaData = await metaRes.json();
    const existing = (metaData.sheets || []).some((s: any) => s.properties?.title?.toLowerCase() === tabName.toLowerCase());
    if (!existing) {
      const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: { title: tabName },
              },
            },
          ],
        }),
      });
      return addRes.ok;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Initializes all tab headers on the spreadsheet if they are not already set.
 */
export async function initializeSpreadsheetTabs(accessToken: string, spreadsheetId: string): Promise<boolean> {
  try {
    const tabNames = Object.keys(TAB_HEADERS);
    for (const tabName of tabNames) {
      await ensureServerTabExists(accessToken, spreadsheetId, tabName);
      const existingRows = await fetchTabValues(accessToken, spreadsheetId, tabName);
      if (existingRows.length === 0) {
        await writeTabValues(accessToken, spreadsheetId, tabName, [TAB_HEADERS[tabName]]);
      }
    }
    return true;
  } catch (err) {
    console.warn('initializeSpreadsheetTabs warning:', err);
    return false;
  }
}

/**
 * Fetches values for a single tab.
 */
export async function fetchTabValues(accessToken: string, spreadsheetId: string, tabName: string): Promise<any[][]> {
  const range = `'${tabName}'!A1:ZZ5000`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.values || [];
}

/**
 * Batch retrieves all tabs in a single network request.
 */
export async function batchGetAllTabs(accessToken: string, spreadsheetId: string): Promise<Record<string, any[][]>> {
  const tabNames = ['Trades', 'Accounts', 'Setups', 'Psychology', 'Journal', 'Goals', 'Trading Plan', 'Settings'];
  const ranges = tabNames.map((t) => `ranges=${encodeURIComponent(`'${t}'!A1:ZZ5000`)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${ranges}&valueRenderOption=FORMATTED_VALUE`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const result: Record<string, any[][]> = {};
  tabNames.forEach((t) => (result[t] = []));

  if (!res.ok) {
    if (res.status === 401) {
      const err = new Error('GOOGLE_ACCESS_REVOKED');
      (err as any).code = 'INVALID_GRANT';
      (err as any).status = 401;
      throw err;
    }
    return result;
  }

  const data = await res.json();
  const valueRanges = data.valueRanges || [];

  valueRanges.forEach((vr: any, idx: number) => {
    const tabName = tabNames[idx];
    if (tabName) {
      result[tabName] = vr.values || [];
    }
  });

  return result;
}

/**
 * Overwrites entire tab values.
 */
export async function writeTabValues(accessToken: string, spreadsheetId: string, tabName: string, values: (string | number)[][]): Promise<boolean> {
  try {
    const tabWhole = `'${tabName}'`;
    // 1. Clear tab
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

    // 2. Put fresh values
    const writeRange = `'${tabName}'!A1`;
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
    return res.ok;
  } catch (err) {
    console.error(`Error writing to tab ${tabName}:`, err);
    return false;
  }
}

/**
 * Appends a new row to a tab and returns boolean success.
 */
export async function appendRowToTab(accessToken: string, spreadsheetId: string, tabName: string, row: (string | number)[]): Promise<boolean> {
  try {
    const appendRange = `'${tabName}'!A1`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: appendRange,
        majorDimension: 'ROWS',
        values: [row],
      }),
    });
    return res.ok;
  } catch (err) {
    console.error(`Error appending row to tab ${tabName}:`, err);
    return false;
  }
}

/**
 * In-place update of a specific row in a tab by row index (1-based row number).
 */
export async function updateRowInTab(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rowNumber: number,
  row: (string | number)[]
): Promise<boolean> {
  try {
    const writeRange = `'${tabName}'!A${rowNumber}`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values: [row],
      }),
    });
    return res.ok;
  } catch (err) {
    console.error(`Error updating row ${rowNumber} in tab ${tabName}:`, err);
    return false;
  }
}

// --- FORMATTERS (Object -> Row Array) ---

export function formatTradeRow(t: any, isDeleted: boolean = false): (string | number)[] {
  const screenshots = Array.isArray(t.screenshots) ? t.screenshots : [];
  const screenshotsCount = screenshots.length;
  const screenshotsLinks = screenshots
    .map((s: any) => s?.driveUrl || (typeof s === 'string' && s.startsWith('http') ? s : ''))
    .filter(Boolean)
    .join(' ; ');

  return [
    t.id || `trade_${Date.now()}`,
    t.accountId || '',
    t.date || new Date().toISOString().split('T')[0],
    t.time || '',
    (t.instrument || 'EURUSD').toUpperCase(),
    t.assetClass || 'Forex',
    t.direction || 'BUY',
    t.entry ?? 0,
    t.exit ?? 0,
    t.sl ?? 0,
    t.tp ?? 0,
    t.lotSize ?? 0,
    t.riskAmount ?? 0,
    t.rMultiple ?? 0,
    t.netPnL ?? 0,
    t.result || (Number(t.netPnL || 0) > 0 ? 'WIN' : Number(t.netPnL || 0) < 0 ? 'LOSS' : 'BE'),
    t.setup || '',
    t.session || '',
    t.timeframe || '',
    t.marketBias || '',
    t.confidence ?? 5,
    t.whyEntered || '',
    t.whatHappened || '',
    t.lessonLearned || '',
    Array.isArray(t.mistakes) ? t.mistakes.join(', ') : '',
    screenshotsCount,
    screenshotsLinks,
    t.createdAt || new Date().toISOString(),
    t.updatedAt || new Date().toISOString(),
    Array.isArray(t.tags) ? t.tags.join(', ') : (t.tags || ''),
    isDeleted || t.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatAccountRow(a: any, isDeleted: boolean = false): (string | number)[] {
  return [
    a.id || `acc_${Date.now()}`,
    a.name || 'Account',
    a.type || 'Personal',
    a.currency || 'USD',
    a.initialBalance ?? 10000,
    a.currentBalance ?? 10000,
    a.profitTarget ?? 0,
    a.dailyDrawdownLimit ?? 0,
    a.overallDrawdownLimit ?? 0,
    a.riskLimitPerTradePercent ?? 1.0,
    a.active ? 'ACTIVE' : 'INACTIVE',
    a.createdAt || new Date().toISOString(),
    isDeleted || a.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatSetupRow(s: any, isDeleted: boolean = false): (string | number)[] {
  return [
    s.id || `setup_${Date.now()}`,
    s.name || 'Setup',
    s.description || '',
    Array.isArray(s.rules) ? s.rules.join(' | ') : (s.rules || ''),
    isDeleted || s.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatPsychologyRow(p: any, isDeleted: boolean = false): (string | number)[] {
  return [
    p.id || `psych_${Date.now()}`,
    p.date || new Date().toISOString().split('T')[0],
    p.mood || 'Disciplined',
    p.stressLevel ?? 2,
    p.energyLevel ?? 4,
    p.sleepHours ?? 7,
    p.notes || '',
    p.createdAt || new Date().toISOString(),
    isDeleted || p.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatJournalRow(j: any, isDeleted: boolean = false): (string | number)[] {
  return [
    j.id || `journal_${Date.now()}`,
    j.date || new Date().toISOString().split('T')[0],
    j.type || 'Daily',
    j.title || 'Daily Review',
    j.pnl ?? 0,
    j.rMultiple ?? 0,
    j.tradeCount ?? 0,
    j.wins ?? 0,
    j.losses ?? 0,
    j.howTraded || '',
    j.whatLearned || '',
    j.improvements || '',
    isDeleted || j.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatGoalRow(g: any, isDeleted: boolean = false): (string | number)[] {
  return [
    g.id || `goal_${Date.now()}`,
    g.title || 'Trading Goal',
    g.targetValue ?? 0,
    g.currentValue ?? 0,
    g.unit || '',
    g.category || 'Discipline',
    g.deadline || '',
    g.completed ? 'COMPLETED' : 'IN_PROGRESS',
    isDeleted || g.deleted ? 'TRUE' : 'FALSE',
  ];
}

export function formatPlanRow(p: any): (string | number)[] {
  return [
    p.maxRiskPerTradePercent ?? 1.0,
    p.maxDailyTrades ?? 3,
    p.maxDailyLossPercent ?? 3.0,
    Array.isArray(p.allowedSessions) ? p.allowedSessions.join(', ') : '',
    Array.isArray(p.allowedSetups) ? p.allowedSetups.join(', ') : '',
    Array.isArray(p.riskRules) ? p.riskRules.join(' | ') : '',
    p.dailyRoutineNotes || '',
    p.updatedAt || new Date().toISOString(),
  ];
}

// --- PARSERS (Row Array -> Typed Object) ---

export function parseTradesFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const header = rows[0].map((h: any) => String(h || '').trim());
  const idIdx = header.indexOf('UUID') !== -1 ? header.indexOf('UUID') : 0;
  const deletedIdx = header.indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length === 0 || !r[idIdx]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') {
      continue; // Skip soft-deleted trades
    }

    const screenshotsLinksStr = r[26] || '';
    const screenshotLinks = typeof screenshotsLinksStr === 'string'
      ? screenshotsLinksStr.split(';').map((s) => s.trim()).filter(Boolean)
      : [];

    const screenshots = screenshotLinks.map((link, sIdx) => ({
      id: `ss_${r[idIdx]}_${sIdx}`,
      driveUrl: link,
      url: link,
      tag: 'chart',
      createdAt: r[27] || new Date().toISOString(),
    }));

    results.push({
      id: String(r[0] || `trade_${i}`),
      accountId: String(r[1] || ''),
      date: String(r[2] || new Date().toISOString().split('T')[0]),
      time: String(r[3] || ''),
      instrument: String(r[4] || 'EURUSD'),
      assetClass: String(r[5] || 'Forex'),
      direction: String(r[6] || 'BUY') as 'BUY' | 'SELL',
      entry: Number(r[7] || 0),
      exit: Number(r[8] || 0),
      sl: Number(r[9] || 0),
      tp: Number(r[10] || 0),
      lotSize: Number(r[11] || 0),
      riskAmount: Number(r[12] || 0),
      rMultiple: Number(r[13] || 0),
      netPnL: Number(r[14] || 0),
      result: (String(r[15] || 'BE').toUpperCase()) as 'WIN' | 'LOSS' | 'BE',
      setup: String(r[16] || ''),
      session: String(r[17] || ''),
      timeframe: String(r[18] || ''),
      marketBias: String(r[19] || ''),
      confidence: Number(r[20] || 5),
      whyEntered: String(r[21] || ''),
      whatHappened: String(r[22] || ''),
      lessonLearned: String(r[23] || ''),
      mistakes: String(r[24] || '')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
      tags: (() => {
        const tagsIdx = header.findIndex((h: string) => /tags|tag|labels|hashtags/i.test(h));
        const rawTags = tagsIdx !== -1 ? r[tagsIdx] : r[29];
        return typeof rawTags === 'string'
          ? rawTags.split(',').map((m: string) => m.trim()).filter(Boolean)
          : Array.isArray(rawTags) ? rawTags : [];
      })(),
      screenshots,
      createdAt: String(r[27] || new Date().toISOString()),
      updatedAt: String(r[28] || new Date().toISOString()),
    });
  }
  return results;
}

export function parseAccountsFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const header = rows[0].map((h: any) => String(h || '').trim());
  const idIdx = header.indexOf('Account ID') !== -1 ? header.indexOf('Account ID') : 0;
  const deletedIdx = header.indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length === 0 || !r[idIdx]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') {
      continue;
    }

    results.push({
      id: String(r[0]),
      name: String(r[1] || 'Account'),
      type: String(r[2] || 'Personal'),
      currency: String(r[3] || 'USD'),
      initialBalance: Number(r[4] || 10000),
      currentBalance: Number(r[5] || 10000),
      profitTarget: Number(r[6] || 0),
      dailyDrawdownLimit: Number(r[7] || 0),
      overallDrawdownLimit: Number(r[8] || 0),
      riskLimitPerTradePercent: Number(r[9] || 1.0),
      active: String(r[10] || '').toUpperCase() === 'ACTIVE',
      createdAt: String(r[11] || new Date().toISOString()),
    });
  }
  return results;
}

export function parseSetupsFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const deletedIdx = rows[0].indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') continue;

    results.push({
      id: String(r[0]),
      name: String(r[1] || 'Setup'),
      description: String(r[2] || ''),
      rules: String(r[3] || '')
        .split('|')
        .map((rule) => rule.trim())
        .filter(Boolean),
    });
  }
  return results;
}

export function parsePsychologyFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const deletedIdx = rows[0].indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') continue;

    results.push({
      id: String(r[0]),
      date: String(r[1] || new Date().toISOString().split('T')[0]),
      mood: String(r[2] || 'Disciplined'),
      stressLevel: Number(r[3] || 2),
      energyLevel: Number(r[4] || 4),
      sleepHours: Number(r[5] || 7),
      notes: String(r[6] || ''),
      createdAt: String(r[7] || new Date().toISOString()),
    });
  }
  return results;
}

export function parseJournalFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const deletedIdx = rows[0].indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') continue;

    results.push({
      id: String(r[0]),
      date: String(r[1] || new Date().toISOString().split('T')[0]),
      type: String(r[2] || 'Daily'),
      title: String(r[3] || 'Daily Review'),
      pnl: Number(r[4] || 0),
      rMultiple: Number(r[5] || 0),
      tradeCount: Number(r[6] || 0),
      wins: Number(r[7] || 0),
      losses: Number(r[8] || 0),
      howTraded: String(r[9] || ''),
      whatLearned: String(r[10] || ''),
      improvements: String(r[11] || ''),
    });
  }
  return results;
}

export function parseGoalsFromRows(rows: any[][]): any[] {
  if (!rows || rows.length <= 1) return [];
  const deletedIdx = rows[0].indexOf('Deleted');

  const results: any[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    if (deletedIdx !== -1 && String(r[deletedIdx] || '').toUpperCase() === 'TRUE') continue;

    results.push({
      id: String(r[0]),
      title: String(r[1] || 'Goal'),
      targetValue: Number(r[2] || 0),
      currentValue: Number(r[3] || 0),
      unit: String(r[4] || ''),
      category: String(r[5] || 'Discipline'),
      deadline: String(r[6] || ''),
      completed: String(r[7] || '').toUpperCase() === 'COMPLETED',
    });
  }
  return results;
}

export function parsePlanFromRows(rows: any[][]): any | null {
  if (!rows || rows.length <= 1) return null;
  const r = rows[1];
  if (!r) return null;

  return {
    maxRiskPerTradePercent: Number(r[0] || 1.0),
    maxDailyTrades: Number(r[1] || 3),
    maxDailyLossPercent: Number(r[2] || 3.0),
    allowedSessions: String(r[3] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    allowedSetups: String(r[4] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    riskRules: String(r[5] || '')
      .split('|')
      .map((rule) => rule.trim())
      .filter(Boolean),
    dailyRoutineNotes: String(r[6] || ''),
    updatedAt: String(r[7] || new Date().toISOString()),
  };
}
