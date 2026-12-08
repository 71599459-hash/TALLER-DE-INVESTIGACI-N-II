import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectDemoUser } from '../public/login-demo.js';

// Same shape as GET /api/demo-accounts.
const ACCOUNTS = {
  student: { email: 'alumno@aularaiz.local', password: 'clave-alumno-rotada' },
  teacher: { email: 'docente@aularaiz.local', password: 'clave-docente-rotada' }
};

function createForm() {
  const fields = {
    email: { value: '' },
    password: { value: '' }
  };
  return {
    fields,
    elements: { namedItem(name) { return fields[name] || null; } }
  };
}

test('el correo docente se establece solo al elegir cuenta docente', () => {
  const form = createForm();
  assert.equal(form.fields.email.value, '');
  assert.equal(form.fields.password.value, '');
  assert.equal(selectDemoUser(form, 'teacher', ACCOUNTS), true);
  assert.equal(form.fields.email.value, 'docente@aularaiz.local');
  assert.equal(form.fields.password.value, 'clave-docente-rotada');
});

test('elegir alumno elimina las credenciales docentes y viceversa', () => {
  const form = createForm();
  selectDemoUser(form, 'teacher', ACCOUNTS);
  assert.equal(selectDemoUser(form, 'student', ACCOUNTS), true);
  assert.equal(form.fields.email.value, 'alumno@aularaiz.local');
  assert.equal(form.fields.password.value, 'clave-alumno-rotada');
  assert.equal(selectDemoUser(form, 'teacher', ACCOUNTS), true);
  assert.equal(form.fields.email.value, 'docente@aularaiz.local');
});

test('el administrador puede escribir su propia cuenta sin rellenado de demostración', () => {
  const form = createForm();
  form.fields.email.value = 'administrador@ejemplo.com';
  form.fields.password.value = 'MiClavePersonal';
  assert.equal(selectDemoUser(form, 'admin', ACCOUNTS), false);
  assert.equal(selectDemoUser(form, '', ACCOUNTS), false);
  assert.equal(form.fields.email.value, 'administrador@ejemplo.com');
  assert.equal(form.fields.password.value, 'MiClavePersonal');
});

test('el código del navegador no incluye contraseñas de demostración', () => {
  const source = readFileSync(new URL('../public/login-demo.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Alumno2026!|Docente2026!/);
});

test('sin credenciales del servidor no se rellena el formulario', () => {
  const form = createForm();
  assert.equal(selectDemoUser(form, 'student', undefined), false);
  assert.equal(selectDemoUser(form, 'student', {}), false);
  assert.equal(form.fields.email.value, '');
  assert.equal(form.fields.password.value, '');
});
