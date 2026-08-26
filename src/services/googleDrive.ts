import { Trade } from '../types';

export interface DriveFolderInfo {
  folderId: string;
  screenshotsFolderId: string;
  backupsFolderId: string;
  exportsFolderId: string;
  reportsFolderId: string;
}

/**
 * Searches for or creates a folder in Google Drive.
 */
async function getOrCreateFolder(accessToken: string, folderName: string, parentId?: string): Promise<string> {
  const queryParts = [
    `name = '${folderName}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    'trashed = false',
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  } else {
    queryParts.push(`'root' in parents`);
  }

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(queryParts.join(' and '))}&fields=files(id,name)`;
  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (searchRes.status === 401) {
    throw new Error(`Failed to access Google Drive: 401 UNAUTHENTICATED`);
  }

  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      return searchData.files[0].id;
    }
  }

  // Create folder if not found
  const createBody: { name: string; mimeType: string; parents?: string[] } = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    createBody.parents = [parentId];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createBody),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Google Drive folder '${folderName}': ${createRes.status} ${createRes.statusText} - ${errText}`);
  }

  const folderData = await createRes.json();
  return folderData.id;
}

async function verifyFolderExists(accessToken: string, folderId: string): Promise<boolean> {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,trashed,mimeType`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      return !data.trashed && data.mimeType === 'application/vnd.google-apps.folder';
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Ensures the full PipVAULT folder hierarchy exists in Drive.
 */
export async function ensureDriveFolders(
  accessToken: string,
  preferred?: {
    mainFolderId?: string;
    screenshotsFolderId?: string;
    backupsFolderId?: string;
    exportsFolderId?: string;
    reportsFolderId?: string;
  }
): Promise<DriveFolderInfo> {
  let mainFolderId = preferred?.mainFolderId;
  if (!mainFolderId || !(await verifyFolderExists(accessToken, mainFolderId))) {
    // Try to find existing PipVAULT, SURGEX, or Frenzy Journal folder
    try {
      const searchRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
          "(name = 'PipVAULT' or name = 'SURGEX' or name = 'Frenzy Journal') and mimeType = 'application/vnd.google-apps.folder' and 'root' in parents and trashed = false"
        )}&fields=files(id,name)`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.files && searchData.files.length > 0) {
          mainFolderId = searchData.files[0].id;
        }
      }
    } catch {
      // ignore search error and create new
    }

    if (!mainFolderId) {
      mainFolderId = await getOrCreateFolder(accessToken, 'PipVAULT');
    }
  }

  let screenshotsFolderId = preferred?.screenshotsFolderId;
  if (!screenshotsFolderId || !(await verifyFolderExists(accessToken, screenshotsFolderId))) {
    screenshotsFolderId = await getOrCreateFolder(accessToken, 'Screenshots', mainFolderId);
  }

  let backupsFolderId = preferred?.backupsFolderId;
  if (!backupsFolderId || !(await verifyFolderExists(accessToken, backupsFolderId))) {
    backupsFolderId = await getOrCreateFolder(accessToken, 'Backups', mainFolderId);
  }

  let exportsFolderId = preferred?.exportsFolderId;
  if (!exportsFolderId || !(await verifyFolderExists(accessToken, exportsFolderId))) {
    exportsFolderId = await getOrCreateFolder(accessToken, 'Exports', mainFolderId);
  }

  let reportsFolderId = preferred?.reportsFolderId;
  if (!reportsFolderId || !(await verifyFolderExists(accessToken, reportsFolderId))) {
    reportsFolderId = await getOrCreateFolder(accessToken, 'Reports', mainFolderId);
  }

  return {
    folderId: mainFolderId,
    screenshotsFolderId,
    backupsFolderId,
    exportsFolderId,
    reportsFolderId,
  };
}

function base64ToUint8Array(base64DataUrl: string): { bytes: Uint8Array; mimeType: string } {
  let mimeType = 'image/png';
  let base64String = base64DataUrl;

  if (base64DataUrl.includes(',')) {
    const parts = base64DataUrl.split(',');
    const match = parts[0].match(/:(.*?);/);
    if (match) {
      mimeType = match[1];
    }
    base64String = parts[1];
  }

  // Remove any whitespace
  base64String = base64String.replace(/[\r\n\s]/g, '');

  const binaryString = atob(base64String);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return { bytes, mimeType };
}

/**
 * Uploads a base64 image screenshot directly into the user's Screenshots folder in Drive.
 */
export async function uploadScreenshotToDrive(
  accessToken: string,
  screenshotsFolderId: string,
  fileName: string,
  base64DataUrl: string
): Promise<{ id: string; webViewLink?: string; thumbnailLink?: string }> {
  const { bytes, mimeType } = base64ToUint8Array(base64DataUrl);

  const metadata = {
    name: fileName,
    parents: [screenshotsFolderId],
    mimeType,
  };

  const boundary = '-------frenzy_boundary_' + Date.now();
  const metadataPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`;
  const footerPart = `\r\n--${boundary}--`;

  // Combine metadata header, binary image bytes, and closing boundary into a single multipart Blob
  const blob = new Blob([metadataPart, bytes, footerPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,thumbnailLink,webContentLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: blob,
    }
  );

  if (!uploadRes.ok) {
    const errorText = await uploadRes.text();
    console.warn('Screenshot upload error:', uploadRes.status, errorText);
    throw new Error(`Failed to upload screenshot to Drive: ${uploadRes.status} ${uploadRes.statusText} - ${errorText}`);
  }

  const result = await uploadRes.json();
  return result;
}

/**
 * Uploads a JSON backup file to the Backups folder in Drive.
 */
export async function uploadBackupToDrive(
  accessToken: string,
  backupsFolderId: string,
  jsonString: string
): Promise<{ id: string; webViewLink?: string }> {
  const fileName = `frenzy_journal_backup_${new Date().toISOString().split('T')[0]}.json`;
  const metadata = {
    name: fileName,
    parents: [backupsFolderId],
    mimeType: 'application/json',
  };

  const boundary = '-------frenzy_boundary_' + Date.now();
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelim = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    jsonString +
    closeDelim;

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    }
  );

  if (!uploadRes.ok) {
    const errorText = await uploadRes.text();
    console.warn('Backup upload error:', uploadRes.status, errorText);
    throw new Error(`Failed to save backup to Drive: ${uploadRes.status} ${uploadRes.statusText}`);
  }

  return await uploadRes.json();
}

/**
 * Retrieves the latest backup JSON string from the Backups folder.
 */
export async function fetchBackupFromDrive(
  accessToken: string,
  backupsFolderId: string
): Promise<string | null> {
  try {
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      `'${backupsFolderId}' in parents and mimeType = 'application/json' and trashed = false`
    )}&orderBy=createdTime desc&pageSize=1&fields=files(id,name)`;

    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!searchRes.ok) return null;
    const data = await searchRes.json();
    if (!data.files || data.files.length === 0) return null;

    const fileId = data.files[0].id;
    const downloadRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!downloadRes.ok) return null;
    return await downloadRes.text();
  } catch (e) {
    console.warn('Error fetching backup from Drive:', e);
    return null;
  }
}

/**
 * Deletes a file from Google Drive by its file ID.
 */
export async function deleteDriveFile(accessToken: string, fileId: string): Promise<boolean> {
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.ok || res.status === 404;
  } catch (e) {
    console.warn(`Error deleting Drive file ${fileId}:`, e);
    return false;
  }
}

/**
 * Deletes all Google Drive files and screenshots linked to a trade.
 */
export async function deleteTradeFilesFromDrive(
  accessToken: string,
  trade: Trade,
  screenshotsFolderId?: string
): Promise<void> {
  const fileIdsToDelete = new Set<string>();

  // 1. Collect direct screenshot driveFileIds
  if (trade.screenshots && trade.screenshots.length > 0) {
    for (const ss of trade.screenshots) {
      if (ss.driveFileId) {
        fileIdsToDelete.add(ss.driveFileId);
      }
    }
  }

  // 2. Search screenshots folder for any files referencing this trade ID
  if (screenshotsFolderId) {
    try {
      const query = `'${screenshotsFolderId}' in parents and (name contains '${trade.id}' or name contains '${trade.id.slice(0, 6)}') and trashed = false`;
      const searchRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (searchRes.ok) {
        const data = await searchRes.json();
        if (data.files && Array.isArray(data.files)) {
          for (const file of data.files) {
            fileIdsToDelete.add(file.id);
          }
        }
      }
    } catch (e) {
      console.warn('Error searching trade screenshots in Drive for deletion:', e);
    }
  }

  // 3. Delete all matched files from Google Drive
  for (const fileId of fileIdsToDelete) {
    await deleteDriveFile(accessToken, fileId);
  }
}

/**
 * Deletes any Google Drive files linked to a setup.
 */
export async function deleteSetupFilesFromDrive(
  accessToken: string,
  setupId: string,
  screenshotsFolderId?: string
): Promise<void> {
  if (!screenshotsFolderId) return;

  try {
    const query = `'${screenshotsFolderId}' in parents and name contains '${setupId}' and trashed = false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (searchRes.ok) {
      const data = await searchRes.json();
      if (data.files && Array.isArray(data.files)) {
        for (const file of data.files) {
          await deleteDriveFile(accessToken, file.id);
        }
      }
    }
  } catch (e) {
    console.warn('Error searching setup files in Drive for deletion:', e);
  }
}
