#!/usr/bin/env node
const { execFileSync } = require('child_process');

// Field Option Mappings
const TRACK_MAP = {
  'track: core': 'Core & CLI',
  'track: plugins': 'Plugins',
  'track: ui': 'UI & Theming',
  'track: i18n': 'i18n & Locales',
  'track: engines': 'Engines & Perf',
  'track: devops': 'CI/CD & DevOps',
  'track: docs': 'Docs & Guides'
};

const PRIORITY_MAP = {
  'priority: p0-urgent': 'P0 - Urgent',
  'priority: p1-high': 'P1 - High',
  'priority: p2-normal': 'P2 - Normal',
  'priority: p3-low': 'P3 - Low'
};

const RELEASE_MAP = {
  'release: v0.10.3': 'v0.10.3',
  'release: v0.10.3-beta.0': 'v0.10.3-beta.0',
  'release: v0.11.0': 'v0.11.0',
  'release: v1.0.0': 'v1.0.0',
  'release: future': 'Future'
};

function runGh(args) {
  try {
    return execFileSync('gh', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : '';
    throw new Error(stderr || err.message);
  }
}

async function main() {
  const itemUrl = process.env.ITEM_URL || process.argv[2];
  const projectNumber = process.env.PROJECT_NUMBER || '2';
  const owner = process.env.PROJECT_OWNER || 'docmd-io';
  const labelsRaw = process.env.LABELS_JSON || '[]';

  if (!itemUrl) {
    console.error('Usage: project-sync.js <issue-or-pr-url>');
    process.exit(1);
  }

  let labelNames = [];
  try {
    const parsed = JSON.parse(labelsRaw);
    if (Array.isArray(parsed)) {
      labelNames = parsed.map(l => (typeof l === 'string' ? l : l.name)).filter(Boolean);
    }
  } catch {
    // If not valid JSON, check comma separated
    labelNames = labelsRaw.split(',').map(s => s.trim()).filter(Boolean);
  }

  // If no labels provided from env, fetch them via gh CLI
  if (labelNames.length === 0) {
    try {
      const isPr = itemUrl.includes('/pull/');
      const viewCmd = isPr ? ['pr', 'view', itemUrl, '--json', 'labels'] : ['issue', 'view', itemUrl, '--json', 'labels'];
      const out = JSON.parse(runGh(viewCmd));
      if (out && out.labels) {
        labelNames = out.labels.map(l => l.name);
      }
    } catch (e) {
      console.warn('Could not fetch labels for item:', e.message);
    }
  }

  console.log(`Syncing item: ${itemUrl}`);
  console.log(`Labels: ${labelNames.join(', ') || '(none)'}`);

  // 1. Add item to project (idempotent; ignores if already added)
  try {
    runGh(['project', 'item-add', projectNumber, '--owner', owner, '--url', itemUrl]);
    console.log(`✓ Added item to project #${projectNumber}`);
  } catch (err) {
    if (err.message.includes('already exists') || err.message.includes('Duplicate')) {
      console.log(`Item already in project #${projectNumber}`);
    } else {
      console.warn(`Notice adding item: ${err.message}`);
    }
  }

  // 2. Resolve Track
  let matchedTrack = null;
  for (const label of labelNames) {
    if (TRACK_MAP[label]) {
      matchedTrack = TRACK_MAP[label];
      break;
    }
  }
  if (matchedTrack) {
    try {
      runGh(['project', 'item-edit', projectNumber, '--owner', owner, '--url', itemUrl, '--field', 'Track', '--value', matchedTrack]);
      console.log(`✓ Track updated to: ${matchedTrack}`);
    } catch (err) {
      console.warn(`Failed setting Track: ${err.message}`);
    }
  }

  // 3. Resolve Priority
  let matchedPriority = null;
  for (const label of labelNames) {
    if (PRIORITY_MAP[label]) {
      matchedPriority = PRIORITY_MAP[label];
      break;
    }
  }
  if (matchedPriority) {
    try {
      runGh(['project', 'item-edit', projectNumber, '--owner', owner, '--url', itemUrl, '--field', 'Priority', '--value', matchedPriority]);
      console.log(`✓ Priority updated to: ${matchedPriority}`);
    } catch (err) {
      console.warn(`Failed setting Priority: ${err.message}`);
    }
  }

  // 4. Resolve Target Release
  let matchedRelease = null;
  for (const label of labelNames) {
    if (RELEASE_MAP[label]) {
      matchedRelease = RELEASE_MAP[label];
      break;
    }
  }
  if (matchedRelease) {
    try {
      runGh(['project', 'item-edit', projectNumber, '--owner', owner, '--url', itemUrl, '--field', 'Target Release', '--value', matchedRelease]);
      console.log(`✓ Target Release updated to: ${matchedRelease}`);
    } catch (err) {
      console.warn(`Failed setting Target Release: ${err.message}`);
    }
  }

  console.log('Done syncing to project.');
}

main().catch(err => {
  console.error('Project sync error:', err.message);
  process.exit(0); // Exit 0 to avoid breaking PR/issue workflows
});