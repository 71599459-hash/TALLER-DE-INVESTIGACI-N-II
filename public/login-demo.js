// Las cuentas de ejemplo se seleccionan únicamente a petición del usuario.
// Las credenciales vienen del servidor (GET /api/demo-accounts) para que una
// rotación de contraseñas no exija publicar una nueva versión del navegador.
export async function fetchDemoAccounts(fetchImpl = fetch) {
  const response = await fetchImpl('/api/demo-accounts', { cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudieron obtener las cuentas de demostración.');
  return response.json();
}

export function selectDemoUser(form, role, accounts) {
  const account = accounts && Object.hasOwn(accounts, role) ? accounts[role] : null;
  if (!account?.email || !account?.password || !form?.elements) return false;
  const email = form.elements.namedItem('email');
  const password = form.elements.namedItem('password');
  if (!email || !password) return false;

  // Sustituye los dos datos para evitar mezclar cuentas al cambiar de perfil.
  email.value = account.email;
  password.value = account.password;
  return true;
}
