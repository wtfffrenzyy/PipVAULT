#!/usr/bin/env node
/**
 * Standalone manual Admin CLI utility to audit, downgrade, or remove Pro/Elite users
 * from PipVault's Firestore database (and optionally Firebase Authentication).
 *
 * SAFETY:
 * - Dry-run by default (reads only; modifies nothing).
 * - NEVER imported into src/ or /api/, and NEVER auto-run anywhere in the app.
 * - Uses Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS / gcloud ADC)
 *   via the repo's pinned `firebase-admin` (13.10.0) dependency. Do NOT commit keys.
 *
 * USAGE:
 *   # 1. Preview matching Pro/Elite users (dry-run, no writes)
 *   node scripts/cleanup-pro-users.mjs
 *
 *   # 2. Safe downgrade (keep user & trades, reset to Free, remove Dodo billing fields)
 *   node scripts/cleanup-pro-users.mjs --downgrade
 *
 *   # 3. Permanently delete matching Firestore user docs, ALL subcollections, and leaderboard entries
 *   node scripts/cleanup-pro-users.mjs --delete
 *
 *   # 4. Permanently delete Firestore data + leaderboard entries + Firebase Auth accounts
 *   node scripts/cleanup-pro-users.mjs --delete --delete-auth
 *
 * OPTIONAL ENV VARS:
 *   FIREBASE_PROJECT_ID   (defaults to projectId in firebase-applet-config.json)
 *   FIREBASE_DATABASE_ID  (defaults to ai-studio-pipvault-89f9f23b-2f3c-45ee-8d19-79cb933ecdd3)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const DEFAULT_DATABASE_ID = 'ai-studio-pipvault-89f9f23b-2f3c-45ee-8d19-79cb933ecdd3';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '..', 'firebase-applet-config.json');

function readAppletConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return {};
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function parseFlags(argv) {
  const flags = new Set(argv.slice(2));
  const shouldDelete = flags.has('--delete');
  const shouldDeleteAuth = flags.has('--delete-auth');
  const shouldDowngrade = flags.has('--downgrade');
  const showHelp = flags.has('--help') || flags.has('-h');

  if (showHelp) {
    console.log(
      [
        'Usage: node scripts/cleanup-pro-users.mjs [--downgrade | --delete [--delete-auth]]',
        '',
        '  (no flags)      Dry-run: list matching Pro/Elite users without modifying anything',
        '  --downgrade     Reset matching users to free & delete Dodo billing fields',
        '  --delete        Recursively delete matching users/{uid} docs, subcollections & leaderboard entry',
        '  --delete-auth   Used with --delete; also delete matching users from Firebase Auth',
      ].join('\n')
    );
    process.exit(0);
  }

  if (shouldDelete && shouldDowngrade) {
    console.error('Error: Cannot combine --delete and --downgrade. Choose one mode.');
    process.exit(1);
  }
  if (shouldDeleteAuth && !shouldDelete) {
    console.error('Error: --delete-auth must be combined with --delete.');
    process.exit(1);
  }

  return {
    shouldDelete,
    shouldDeleteAuth,
    shouldDowngrade,
    isDryRun: !shouldDelete && !shouldDowngrade,
  };
}

function isMatchingProUser(data) {
  if (!data || typeof data !== 'object') return false;
  const plan = String(data.plan || '').trim().toLowerCase();
  const status = String(data.subscriptionStatus || '').trim().toLowerCase();
  return plan === 'pro' || plan === 'elite' || status === 'active' || status === 'trialing';
}

function initAdmin() {
  const cfg = readAppletConfig();
  const projectId = (process.env.FIREBASE_PROJECT_ID || cfg.projectId || '').trim();
  const databaseId = (process.env.FIREBASE_DATABASE_ID || DEFAULT_DATABASE_ID).trim();

  if (!projectId) {
    console.error('Error: Could not resolve FIREBASE_PROJECT_ID or firebase-applet-config.json projectId.');
    process.exit(1);
  }

  const app = getApps().length ? getApp() : initializeApp({ projectId });
  const db =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);
  const auth = getAuth(app);

  return { projectId, databaseId, db, auth };
}

async function removeLeaderboardEntries(db, uids) {
  if (uids.length === 0) return 0;
  const lbRef = db.collection('leaderboards').doc('global_v1');
  const lbSnap = await lbRef.get();
  if (!lbSnap.exists) return 0;

  const entries = lbSnap.data()?.entries;
  if (!entries || typeof entries !== 'object') return 0;

  const patch = {};
  let removed = 0;
  for (const uid of uids) {
    if (Object.prototype.hasOwnProperty.call(entries, uid)) {
      patch[`entries.${uid}`] = FieldValue.delete();
      removed += 1;
    }
  }
  if (removed > 0) {
    await lbRef.update(patch);
  }
  return removed;
}

async function main() {
  const { shouldDelete, shouldDeleteAuth, shouldDowngrade, isDryRun } = parseFlags(process.argv);
  const { projectId, databaseId, db, auth } = initAdmin();

  const modeLabel = isDryRun
    ? 'DRY-RUN (no changes will be made)'
    : shouldDowngrade
      ? 'DOWNGRADE (reset to Free, keep users & trades)'
      : shouldDeleteAuth
        ? 'DELETE + DELETE AUTH (permanent)'
        : 'DELETE FIRESTORE ONLY (permanent)';

  console.log(`Project:  ${projectId}`);
  console.log(`Database: ${databaseId}`);
  console.log(`Mode:     ${modeLabel}\n`);

  const usersSnap = await db.collection('users').get();
  const matches = [];

  usersSnap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    if (isMatchingProUser(data)) {
      matches.push({
        uid: docSnap.id,
        ref: docSnap.ref,
        email: String(data.email || data.userEmail || '(no email)'),
        plan: String(data.plan || '(unset)'),
        subscriptionStatus: String(data.subscriptionStatus || '(unset)'),
      });
    }
  });

  console.log(`Scanned ${usersSnap.size} user document(s). Matching Pro/Elite users: ${matches.length}\n`);

  if (matches.length === 0) {
    console.log('No matching Pro/Elite users found.');
    return;
  }

  for (const user of matches) {
    console.log(
      `- uid=${user.uid} | email=${user.email} | plan=${user.plan} | subscriptionStatus=${user.subscriptionStatus}`
    );
  }

  if (isDryRun) {
    console.log('\nDry-run complete. Re-run with --downgrade or --delete [--delete-auth] to apply changes.');
    return;
  }

  if (shouldDowngrade) {
    console.log('\nDowngrading matching users to Free...');
    let downgraded = 0;
    for (const user of matches) {
      await user.ref.update({
        plan: 'free',
        subscriptionStatus: 'inactive',
        dodoCustomerId: FieldValue.delete(),
        dodoSubscriptionId: FieldValue.delete(),
        nextBillingDate: FieldValue.delete(),
        cancelAtNextBillingDate: FieldValue.delete(),
        billingUpdatedAt: FieldValue.delete(),
      });
      downgraded += 1;
      console.log(`  [downgraded] ${user.uid} (${user.email})`);
    }
    console.log(`\nDone. Downgraded ${downgraded} user(s) to Free.`);
    return;
  }

  console.log('\nRecursively deleting matching Firestore user documents and subcollections...');
  let deletedDocs = 0;
  let deletedAuth = 0;
  const deletedUids = [];

  for (const user of matches) {
    await db.recursiveDelete(user.ref);
    deletedDocs += 1;
    deletedUids.push(user.uid);
    console.log(`  [deleted firestore] ${user.uid} (${user.email})`);

    if (shouldDeleteAuth) {
      try {
        await auth.deleteUser(user.uid);
        deletedAuth += 1;
        console.log(`  [deleted auth]      ${user.uid} (${user.email})`);
      } catch (err) {
        if (err && err.code === 'auth/user-not-found') {
          console.log(`  [auth not found]    ${user.uid} (${user.email})`);
        } else {
          console.error(`  [auth delete error] ${user.uid}:`, err?.message || err);
        }
      }
    }
  }

  const lbRemoved = await removeLeaderboardEntries(db, deletedUids);
  console.log(
    `\nDone. Deleted ${deletedDocs} Firestore user(s), removed ${lbRemoved} leaderboard entr${lbRemoved === 1 ? 'y' : 'ies'}` +
      (shouldDeleteAuth ? `, deleted ${deletedAuth} Firebase Auth user(s).` : '.')
  );
}

main().catch((err) => {
  console.error('\nFatal error:', err?.message || err);
  process.exit(1);
});
