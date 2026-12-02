#!/usr/bin/env node
/**
 * Vidhyadhirsti — Database Migration Runner
 * Runs migrations 002 and 003 against the Supabase project.
 *
 * Usage: node proxy-server/db/migrate.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const https = require('https');
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

// Extract project ref from URL: https://<ref>.supabase.co
const projectRef = SUPABASE_URL.replace('https://', '').replace('.supabase.co', '');

async function runSQL(label, sql) {
  console.log(`\n▶ Running: ${label}`);
  
  // Supabase Management API for raw SQL
  const mgmtUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`;
  
  const res = await fetch(mgmtUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify({ query: sql }),
  });

  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }

  if (res.ok) {
    console.log(`✅ ${label}: success`);
    return true;
  } else {
    console.log(`❌ ${label}: HTTP ${res.status}`);
    console.log('Response:', JSON.stringify(parsed).substring(0, 500));
    return false;
  }
}

async function main() {
  const migrations = [
    '002_auth_and_teacher.sql',
    '003_teacher_resources.sql',
  ];

  const migrationsDir = path.join(__dirname, 'migrations');
  let allOk = true;

  for (const filename of migrations) {
    const filepath = path.join(migrationsDir, filename);
    if (!fs.existsSync(filepath)) {
      console.error(`Migration file not found: ${filepath}`);
      process.exit(1);
    }
    const sql = fs.readFileSync(filepath, 'utf8');
    const ok = await runSQL(filename, sql);
    if (!ok) allOk = false;
  }

  if (allOk) {
    console.log('\n✅ All migrations applied successfully.');
  } else {
    console.log('\n⚠️  Some migrations failed. See errors above.');
    console.log('\nAlternatively, run each migration manually in the Supabase SQL editor:');
    console.log(`  https://supabase.com/dashboard/project/${projectRef}/sql/new`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
