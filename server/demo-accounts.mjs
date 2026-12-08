import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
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
export function demoCredentials(dataDir) {
  const file = credentialsFile(dataDir);
  if (!existsSync(file)) return SEED_CREDENTIALS;
  return JSON.parse(readFileSync(file, 'utf8'));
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

  // The file is written first and published after the commit, so a failure
  // never leaves the quick access offering passwords the database rejects.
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
    throw error;
  }
  renameSync(`${file}.tmp`, file);
  return rotated;
}
