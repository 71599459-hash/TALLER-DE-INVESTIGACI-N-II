// Interface counters: the noun agrees in number with the count (1 -> singular).
export function countLabel(n, singular, plural) {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function accountsSummary(total, admins) {
  return `${countLabel(total, 'cuenta', 'cuentas')}, ${admins === 1 ? 'incluida' : 'incluidas'} ${admins} de administración.`;
}

export function savedProgress(n) {
  return n === 1
    ? 'Tienes 1 avance guardado en este dispositivo, pendiente de confirmar.'
    : `Tienes ${n} avances guardados en este dispositivo, pendientes de confirmar.`;
}

export function shownAttempts(shown, total) {
  return `Mostrando ${shown} de ${countLabel(total, 'intento', 'intentos')}`;
}
