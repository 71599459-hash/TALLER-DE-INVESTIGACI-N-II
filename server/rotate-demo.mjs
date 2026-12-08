// Rotates the passwords of the demo accounts and updates the login quick access.
// Usage: npm run demo:rotar (uses AULARAIZ_DATA_DIR, or ./data by default).
import { createApp } from './index.mjs';
import { rotateDemoPasswords } from './demo-accounts.mjs';

const app = createApp();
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
