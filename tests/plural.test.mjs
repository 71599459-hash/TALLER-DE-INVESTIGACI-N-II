import test from 'node:test';
import assert from 'node:assert/strict';
import { countLabel, accountsSummary, savedProgress, shownAttempts } from '../public/plural.js';

test('countLabel uses the singular only for exactly one', () => {
  assert.equal(countLabel(1, 'material', 'materiales'), '1 material');
  assert.equal(countLabel(0, 'material', 'materiales'), '0 materiales');
  assert.equal(countLabel(3, 'material', 'materiales'), '3 materiales');
  assert.equal(countLabel(1, 'curso disponible', 'cursos disponibles'), '1 curso disponible');
  assert.equal(countLabel(0, 'curso disponible', 'cursos disponibles'), '0 cursos disponibles');
});

test('accountsSummary agrees in number for total and admin accounts', () => {
  assert.equal(accountsSummary(1, 1), '1 cuenta, incluida 1 de administración.');
  assert.equal(accountsSummary(5, 1), '5 cuentas, incluida 1 de administración.');
  assert.equal(accountsSummary(5, 2), '5 cuentas, incluidas 2 de administración.');
  assert.equal(accountsSummary(0, 0), '0 cuentas, incluidas 0 de administración.');
});

test('savedProgress replaces the "(s)" form with agreeing words', () => {
  assert.equal(
    savedProgress(1),
    'Tienes 1 avance guardado en este dispositivo, pendiente de confirmar.'
  );
  assert.equal(
    savedProgress(3),
    'Tienes 3 avances guardados en este dispositivo, pendientes de confirmar.'
  );
});

test('shownAttempts agrees with the total count', () => {
  assert.equal(shownAttempts(1, 1), 'Mostrando 1 de 1 intento');
  assert.equal(shownAttempts(0, 1), 'Mostrando 0 de 1 intento');
  assert.equal(shownAttempts(2, 4), 'Mostrando 2 de 4 intentos');
});
