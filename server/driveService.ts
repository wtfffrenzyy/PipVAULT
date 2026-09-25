/**
 * Server-side Google Drive service for PipVAULT.
 * Handles folder structure, duplicate detection, cleanup to Backups,
 * screenshot uploads, export and report file storage.
 */

export interface DriveWorkspaceInfo {
  rootFolderId: string;
  screenshotsFolderId: string;
  backupsFolderId: string;
  exportsFolderId: string;
  reportsFolderId: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}

/**
 * Searches for files in Google Drive matching query.
 */
export async function searchDriveFiles(
  accessToken: string,
  query: string,
  pageSize: number = 20
): Promise<DriveFileSummary[]> {
  try {
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&orderBy=modifiedTime desc&pageSize=${pageSize}&fields=files(id,name,mimeType,modifiedTime,parents,appProperties)`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      const err = new Error('GOOGLE_ACCESS_REVOKED');
      (err as any).code = 'INVALID_GRANT';
      (err as any).status = 401;
      throw err;
    }

    if (!res.ok) {
      console.warn(`Drive search query failed [${res.status}]:`, await res.text());
      return [];
    }

    const data = await res.json();
    return data.files || [];
  } catch (err: any) {
    if (err.code === 'INVALID_GRANT' || err.status === 401) throw err;
    console.warn('searchDriveFiles error:', err);
    return [];
  }
}

/**
 * Finds or creates a specific subfolder inside parent folder with appProperties tag.
 */
export async function getOrCreateFolder(
  accessToken: string,
  parentId: string,
  folderName: string,
  appType: string
): Promise<string> {
  // 1. Search existing by name in parent
  const query = `'${parentId}' in parents and name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const existing = await searchDriveFiles(accessToken, query, 5);
  if (existing.length > 0) {
    return existing[0].id;
  }

  // 2. Create folder with appProperties tag
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
      appProperties: {
        app: 'pipvault',
        type: appType,
      },
    }),
  });

  if (!createRes.ok) {
    const errorText = await createRes.text();
    throw new Error(`Failed to create Drive folder '${folderName}': ${createRes.status} ${errorText}`);
  }

  const data = await createRes.json();
  return data.id;
}

/**
 * Finds or creates the primary "PipVAULT" root folder.
 */
export async function getOrCreateRootFolder(accessToken: string): Promise<string> {
  // 1. Search for root folder by name
  const query = `(name = 'PipVAULT' or name = 'SURGEX' or name = 'Frenzy Journal') and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const existing = await searchDriveFiles(accessToken, query, 5);
  if (existing.length > 0) {
    return existing[0].id;
  }

  // 2. Create root folder
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'PipVAULT',
      mimeType: 'application/vnd.google-apps.folder',
      appProperties: {
        app: 'pipvault',
        type: 'root_folder',
      },
    }),
  });

  if (!createRes.ok) {
    const errorText = await createRes.text();
    throw new Error(`Failed to create PipVAULT root folder: ${createRes.status} ${errorText}`);
  }

  const data = await createRes.json();
  return data.id;
}

/**
 * Finds or creates the "PipVAULT Journal" Google Sheet inside root folder.
 */
export async function getOrCreateSpreadsheet(
  accessToken: string,
  rootFolderId: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  // 1. Search for spreadsheet in root folder
  const rootQuery = `'${rootFolderId}' in parents and (name = 'PipVAULT Journal' or name = 'PipVAULT' or name = 'SURGEX Journal' or name = 'Frenzy Trading Journal') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const existingInRoot = await searchDriveFiles(accessToken, rootQuery, 5);
  if (existingInRoot.length > 0) {
    const target = existingInRoot[0];
    return {
      spreadsheetId: target.id,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${target.id}/edit`,
    };
  }

  // Fallback global search across user's drive
  const globalQuery = `(name = 'PipVAULT Journal' or name = 'PipVAULT' or name = 'SURGEX Journal' or name = 'Frenzy Trading Journal') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const existingGlobal = await searchDriveFiles(accessToken, globalQuery, 5);
  if (existingGlobal.length > 0) {
    const target = existingGlobal[0];
    return {
      spreadsheetId: target.id,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${target.id}/edit`,
    };
  }

  // 2. Create brand new spreadsheet with pre-defined tabs
  const tabNames = ['Trades', 'Accounts', 'Psychology', 'PlaybookSetups', 'TradingPlan', 'Goals', 'Setups', 'Trading Plan', 'Journal', 'Mistakes', 'Daily Reviews', 'App Metadata', 'Settings'];
  const sheetsPayload = tabNames.map((title, idx) => ({
    properties: {
      sheetId: idx,
      title,
      gridProperties: {
        frozenRowCount: 1,
      },
    },
  }));

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: 'PipVAULT Journal',
      },
      sheets: sheetsPayload,
    }),
  });

  if (!createRes.ok) {
    const errorText = await createRes.text();
    throw new Error(`Failed to create PipVAULT Google Sheet: ${createRes.status} ${errorText}`);
  }

  const sheetData = await createRes.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 3. Move spreadsheet into root folder & tag with appProperties
  try {
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?addParents=${rootFolderId}&fields=id,parents,appProperties`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          appProperties: {
            app: 'pipvault',
            type: 'database',
          },
        }),
      }
    );
  } catch (patchErr) {
    console.warn('Could not move sheet into root folder:', patchErr);
  }

  return { spreadsheetId, spreadsheetUrl };
}

/**
 * One-time cleanup routine:
 * Detects any duplicate database files in the user's PipVAULT folder (e.g. multiple pipvault_database.json),
 * keeps the most recently modified as canonical, and moves older duplicates into Backups with a timestamped name.
 * Never silently deletes user data!
 */
export async function cleanupDuplicateFiles(
  accessToken: string,
  rootFolderId: string,
  backupsFolderId: string
): Promise<{ cleanedCount: number }> {
  try {
    // Search for all non-folder files in rootFolderId
    const query = `'${rootFolderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and mimeType != 'application/vnd.google-apps.spreadsheet' and trashed = false`;
    const files = await searchDriveFiles(accessToken, query, 50);

    // Group files by base name
    const jsonDbFiles = files.filter(
      (f) =>
        f.name.toLowerCase().includes('database') ||
        f.name.toLowerCase().includes('pipvault') ||
        f.name.toLowerCase().endsWith('.json')
    );

    if (jsonDbFiles.length <= 1) {
      return { cleanedCount: 0 };
    }

    // Sort by modifiedTime descending (newest first)
    jsonDbFiles.sort((a, b) => {
      const timeA = new Date(a.modifiedTime || 0).getTime();
      const timeB = new Date(b.modifiedTime || 0).getTime();
      return timeB - timeA;
    });

    // Keep the newest [0] in place, move all older duplicates [1..n] to backups folder
    const duplicates = jsonDbFiles.slice(1);
    let cleanedCount = 0;

    for (const dup of duplicates) {
      try {
        const timestamp = new Date(dup.modifiedTime || Date.now()).toISOString().replace(/[:.]/g, '-');
        const archivedName = `archived_dup_${timestamp}_${dup.name}`;

        // Move to backups folder and rename
        await fetch(
          `https://www.googleapis.com/drive/v3/files/${dup.id}?addParents=${backupsFolderId}&removeParents=${rootFolderId}&fields=id,name,parents`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name: archivedName,
            }),
          }
        );
        cleanedCount++;
      } catch (moveErr) {
        console.warn(`Failed to archive duplicate file ${dup.name}:`, moveErr);
      }
    }

    return { cleanedCount };
  } catch (err) {
    console.warn('cleanupDuplicateFiles error:', err);
    return { cleanedCount: 0 };
  }
}

/**
 * Uploads a file (base64 or string buffer) to a specific Google Drive folder.
 */
export async function uploadFileToFolder(
  accessToken: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  content: string | Buffer
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const boundary = '-------PipVaultMultipartBoundary' + Math.random().toString(36).substring(2);
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType,
  };

  let fileContentBuffer: Buffer;
  if (typeof content === 'string') {
    if (content.startsWith('data:')) {
      const base64Data = content.split(',')[1] || '';
      fileContentBuffer = Buffer.from(base64Data, 'base64');
    } else {
      fileContentBuffer = Buffer.from(content, 'utf-8');
    }
  } else {
    fileContentBuffer = content;
  }

  const multipartHeader = `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
    metadata
  )}\r\n${delimiter}Content-Type: ${mimeType}\r\nContent-Transfer-Encoding: base64\r\n\r\n`;

  const multipartBody = Buffer.concat([
    Buffer.from(multipartHeader, 'utf-8'),
    Buffer.from(fileContentBuffer.toString('base64'), 'utf-8'),
    Buffer.from(closeDelimiter, 'utf-8'),
  ]);

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
      'Content-Length': String(multipartBody.length),
    },
    body: multipartBody,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to upload file '${fileName}' to Drive: ${res.status} ${errText}`);
  }

  const data = await res.json();
  return {
    id: data.id,
    name: data.name,
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

/**
 * Loads and parses pipvault_config.json from Google Drive.
 */
export async function loadWorkspaceConfigFromDrive(
  accessToken: string,
  rootFolderId?: string
): Promise<DriveWorkspaceInfo | null> {
  try {
    const query = rootFolderId
      ? `'${rootFolderId}' in parents and name = 'pipvault_config.json' and trashed = false`
      : `name = 'pipvault_config.json' and trashed = false`;

    const files = await searchDriveFiles(accessToken, query, 5);
    if (files.length === 0) {
      console.log('[DriveService] No existing pipvault_config.json file found in user Drive.');
      return null;
    }

    const configId = files[0].id;
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${configId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      console.warn(`[DriveService] Failed to read pipvault_config.json [${res.status}]:`, await res.text());
      return null;
    }

    const config = await res.json();
    console.log('[DriveService] Successfully loaded and parsed pipvault_config.json from Drive:', {
      rootFolderId: config.rootFolderId,
      spreadsheetId: config.spreadsheetId,
      screenshotsFolderId: config.screenshotsFolderId,
      backupsFolderId: config.backupsFolderId,
      exportsFolderId: config.exportsFolderId,
      reportsFolderId: config.reportsFolderId,
    });

    if (config.rootFolderId && config.spreadsheetId) {
      return {
        rootFolderId: config.rootFolderId,
        screenshotsFolderId: config.screenshotsFolderId || '',
        backupsFolderId: config.backupsFolderId || '',
        exportsFolderId: config.exportsFolderId || '',
        reportsFolderId: config.reportsFolderId || '',
        spreadsheetId: config.spreadsheetId,
        spreadsheetUrl: config.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`,
      };
    }
    return null;
  } catch (err) {
    console.warn('[DriveService] Error loading pipvault_config.json:', err);
    return null;
  }
}

/**
 * Saves or updates pipvault_config.json in the user's root PipVAULT folder.
 */
export async function saveWorkspaceConfigToDrive(
  accessToken: string,
  rootFolderId: string,
  config: DriveWorkspaceInfo
): Promise<string | null> {
  try {
    const payload = {
      version: '5.0',
      rootFolderId: config.rootFolderId,
      screenshotsFolderId: config.screenshotsFolderId,
      backupsFolderId: config.backupsFolderId,
      exportsFolderId: config.exportsFolderId,
      reportsFolderId: config.reportsFolderId,
      spreadsheetId: config.spreadsheetId,
      spreadsheetUrl: config.spreadsheetUrl,
      updatedAt: new Date().toISOString(),
    };

    const query = `'${rootFolderId}' in parents and name = 'pipvault_config.json' and trashed = false`;
    const existing = await searchDriveFiles(accessToken, query, 5);

    if (existing.length > 0) {
      // Update existing
      const fileId = existing[0].id;
      const updateRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(payload, null, 2),
      });
      if (updateRes.ok) {
        console.log(`[DriveService] Updated pipvault_config.json (id=${fileId})`);
        return fileId;
      }
    }

    // Create new
    const uploaded = await uploadFileToFolder(
      accessToken,
      rootFolderId,
      'pipvault_config.json',
      'application/json',
      JSON.stringify(payload, null, 2)
    );
    console.log(`[DriveService] Created new pipvault_config.json (id=${uploaded.id})`);
    return uploaded.id;
  } catch (err) {
    console.warn('[DriveService] Error saving pipvault_config.json:', err);
    return null;
  }
}

