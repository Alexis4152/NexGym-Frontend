import { tx } from '../i18n';
const NOMBRES = {
  LUNES: tx('lunes'), MARTES: tx('martes'), MIERCOLES: tx('miércoles'), JUEVES: tx('jueves'),
  VIERNES: tx('viernes'), SABADO: tx('sábado'), DOMINGO: tx('domingo'),
};

/** "MIERCOLES" -> "miércoles" (los dias vienen del enum DiaSemana del backend). */
export const nombreDia = (dia) => NOMBRES[dia] || (dia ? String(dia).toLowerCase() : '');

// DiaSemana del backend -> Date#getDay() (0 = domingo).
const GET_DAY = { DOMINGO: 0, LUNES: 1, MARTES: 2, MIERCOLES: 3, JUEVES: 4, VIERNES: 5, SABADO: 6 };

/** Proximas `n` fechas (YYYY-MM-DD, hoy incluido) en que cae ese dia de la semana. */
export function proximasFechas(dia, n = 6) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (d.getDay() !== GET_DAY[dia]) d.setDate(d.getDate() + 1);
  const fechas = [];
  for (let i = 0; i < n; i++) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    fechas.push(`${y}-${m}-${day}`);
    d.setDate(d.getDate() + 7);
  }
  return fechas;
}

/** "07:00:00" -> "07:00". */
export const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
