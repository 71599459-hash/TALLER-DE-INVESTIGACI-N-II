import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { passwordHash } from './seed.mjs';

// Demo accounts created by seed.mjs, keyed by the role used in the login quick access.
const DEMO_IDS = Object.freeze({ student: 'alumno-demo', teacher: 'docente-demo' });

// Seed credentials (see seed.mjs); valid until the first rotation.
const SEED_CREDENTIALS = Object.freeze({
  student: Object.freeze({ email: 'alumno@aularaiz.local', password: 'Alumno2026!' }),
  teacher: Object.freeze({ email: 'docente@aularaiz.local', password: 'Docente2026!' })
});

const credentialsFile = (dataDir) => resolve(dataDir, 'demo-accounts.json');

// Credentials offered by the login quick access: the last rotation, or the seed ones.
// Only the student and teacher email/password are returned; a missing or
// unreadable file falls back to the seed credentials.
export function demoCredentials(dataDir) {
  const file = credentialsFile(dataDir);
  let stored;
  try {
    stored = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  } catch {
    stored = null;
  }
  const result = {};
  for (const role of Object.keys(DEMO_IDS)) {
    const entry = stored?.[role];
    const valid = typeof entry?.email === 'string' && typeof entry?.password === 'string';
    result[role] = valid ? { email: entry.email, password: entry.password } : SEED_CREDENTIALS[role];
  }
  return result;
}

// Sets a new random password for each demo account, revokes its sessions and
// stores the new credentials (mode 600) for the login quick access.
export function rotateDemoPasswords(db, dataDir) {
  const rotated = {};
  for (const [role, id] of Object.entries(DEMO_IDS)) {
    const user = db.prepare('SELECT email FROM users WHERE id = ?').get(id);
    if (!user) throw new Error(`No existe la cuenta de demostración ${id}.`);
    rotated[role] = { email: user.email, password: randomBytes(12).toString('base64url') };
  }

  // The file is written first and published right after the commit: a failed
  // database update never publishes passwords the database rejects. Only a
  // failed rename after the commit could leave the quick access out of date;
  // running the command again fixes it.
  const file = credentialsFile(dataDir);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(rotated, null, 2)}\n`, { mode: 0o600 });
  db.exec('BEGIN');
  try {
    for (const [role, id] of Object.entries(DEMO_IDS)) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
        passwordHash(rotated[role].password),
        id
      );
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    rmSync(`${file}.tmp`, { force: true });
    throw error;
  }
  renameSync(`${file}.tmp`, file);
  return rotated;
}
