// Rotates the passwords of the demo accounts and updates the login quick access.
// Usage: npm run demo:rotar (uses AULARAIZ_DATA_DIR, or ./data by default).
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './index.mjs';
import { rotateDemoPasswords } from './demo-accounts.mjs';

// Same default as createApp; refuse to create and seed a new database by mistake.
const dataDir = resolve(
  process.env.AULARAIZ_DATA_DIR || resolve(dirname(fileURLToPath(import.meta.url)), '../data')
);
if (!existsSync(resolve(dataDir, 'aularaiz.sqlite'))) {
  console.error(`No existe la base de datos en ${dataDir}. Revisa AULARAIZ_DATA_DIR.`);
  process.exit(1);
}

const app = createApp({ dataDir });
try {
  const rotated = rotateDemoPasswords(app.db, app.dataDir);
  for (const { email } of Object.values(rotated)) console.log(`Contraseña rotada: ${email}`);
  console.log('Las sesiones abiertas de estas cuentas se cerraron.');
  console.log('Los accesos rápidos de la pantalla de ingreso ya usan las nuevas contraseñas.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  app.close();
}
