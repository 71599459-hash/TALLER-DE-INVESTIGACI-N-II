import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, statSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createApp } from '../server/index.mjs';
import { rotateDemoPasswords, demoCredentials } from '../server/demo-accounts.mjs';

async function startApp(t) {
  const dir = mkdtempSync(resolve(tmpdir(), 'aularaiz-demo-'));
  const app = createApp({ dataDir: dir });
  const server = http.createServer((req, res) => app.handler(req, res));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise((r) => {
      server.close(r);
      server.closeAllConnections();
    });
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const login = (email, password) =>
    fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
  return { app, dir, base, login };
}

test('sin rotación, los accesos rápidos entregan las cuentas de la semilla', async (t) => {
  const { base, login } = await startApp(t);
  const response = await fetch(base + '/api/demo-accounts');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const accounts = await response.json();
  assert.equal(accounts.student.email, 'alumno@aularaiz.local');
  assert.equal(accounts.teacher.email, 'docente@aularaiz.local');
  assert.equal((await login(accounts.student.email, accounts.student.password)).status, 200);
  assert.equal((await login(accounts.teacher.email, accounts.teacher.password)).status, 200);
});

test('rotar invalida las claves anteriores y sus sesiones, y actualiza los accesos rápidos', async (t) => {
  const { app, dir, base, login } = await startApp(t);
  const before = await (await fetch(base + '/api/demo-accounts')).json();
  const { token } = await (await login(before.student.email, before.student.password)).json();
  assert.equal(
    (await fetch(base + '/api/bootstrap', { headers: { Authorization: `Bearer ${token}` } })).status,
    200
  );

  const rotated = rotateDemoPasswords(app.db, dir);
  assert.deepEqual(Object.keys(rotated).sort(), ['student', 'teacher']);

  assert.equal((await login(before.student.email, before.student.password)).status, 401);
  assert.equal((await login(before.teacher.email, before.teacher.password)).status, 401);
  assert.equal(
    (await fetch(base + '/api/bootstrap', { headers: { Authorization: `Bearer ${token}` } })).status,
    401
  );

  const after = await (await fetch(base + '/api/demo-accounts')).json();
  assert.deepEqual(after, rotated);
  assert.notEqual(after.student.password, before.student.password);
  assert.notEqual(after.student.password, after.teacher.password);
  assert.ok(after.student.password.length >= 10);
  assert.equal((await login(after.student.email, after.student.password)).status, 200);
  assert.equal((await login(after.teacher.email, after.teacher.password)).status, 200);

  const file = resolve(dir, 'demo-accounts.json');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), rotated);
  assert.deepEqual(demoCredentials(dir), rotated);
  assert.equal(existsSync(`${file}.tmp`), false);
});

test('rotar usa el correo vigente de la cuenta demo y falla si falta una cuenta', async (t) => {
  const { app, dir } = await startApp(t);
  app.db.prepare("UPDATE users SET email='alumna@colegio.test' WHERE id='alumno-demo'").run();
  assert.equal(rotateDemoPasswords(app.db, dir).student.email, 'alumna@colegio.test');
  app.db.prepare("DELETE FROM users WHERE id='docente-demo'").run();
  assert.throws(() => rotateDemoPasswords(app.db, dir), /docente-demo/);
});

test('un archivo corrupto o con claves extra no expone más que las cuentas demo', async (t) => {
  const { dir, base } = await startApp(t);
  const file = resolve(dir, 'demo-accounts.json');
  writeFileSync(file, '{corrupto');
  const corrupt = await fetch(base + '/api/demo-accounts');
  assert.equal(corrupt.status, 200);
  assert.equal((await corrupt.json()).student.email, 'alumno@aularaiz.local');
  writeFileSync(
    file,
    JSON.stringify({
      student: { email: 'a@b.test', password: 'clave-larga-1', extra: 'x' },
      teacher: { email: 'c@d.test', password: 'clave-larga-2' },
      admin: { email: 'admin@x.test', password: 'secreta' }
    })
  );
  assert.deepEqual(await (await fetch(base + '/api/demo-accounts')).json(), {
    student: { email: 'a@b.test', password: 'clave-larga-1' },
    teacher: { email: 'c@d.test', password: 'clave-larga-2' }
  });
});

test('una rotación fallida no deja el archivo temporal ni cambia las claves', async (t) => {
  const { app, dir } = await startApp(t);
  const before = app.db.prepare("SELECT password_hash FROM users WHERE id='alumno-demo'").get();
  app.db.exec(
    "CREATE TRIGGER block_update BEFORE UPDATE ON users BEGIN SELECT RAISE(ABORT, 'bloqueado'); END"
  );
  assert.throws(() => rotateDemoPasswords(app.db, dir), /bloqueado/);
  assert.equal(existsSync(resolve(dir, 'demo-accounts.json.tmp')), false);
  assert.equal(existsSync(resolve(dir, 'demo-accounts.json')), false);
  assert.deepEqual(
    app.db.prepare("SELECT password_hash FROM users WHERE id='alumno-demo'").get(),
    before
  );
});

test('el comando se niega a crear una base nueva si el directorio de datos no tiene base', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'aularaiz-demo-empty-'));
  try {
    const result = spawnSync(process.execPath, ['server/rotate-demo.mjs'], {
      cwd: resolve(import.meta.dirname, '..'),
      env: { ...process.env, AULARAIZ_DATA_DIR: dir },
      encoding: 'utf8'
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No existe la base de datos/);
    assert.equal(existsSync(resolve(dir, 'aularaiz.sqlite')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
