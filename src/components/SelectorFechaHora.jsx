// Selector de fecha y hora legible (en lugar del datetime-local nativo, que en Windows muestra
// columnas de 24 h mezcladas con a. m./p. m.): fecha + hora 1-12 + minutos cada 5 + a. m./p. m.
// value/onChange usan el mismo formato que datetime-local: 'YYYY-MM-DDTHH:mm' (o '' vacio).

const HORAS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTOS = Array.from({ length: 12 }, (_, i) => i * 5);

const dos = (n) => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DDTHH:mm' en hora local. */
export function aValorLocal(fecha) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}

/** Redondea hacia arriba al siguiente multiplo de 5 minutos (sin segundos). */
export function redondear5(fecha) {
  const d = new Date(fecha);
  d.setSeconds(0, 0);
  const resto = d.getMinutes() % 5;
  if (resto) d.setMinutes(d.getMinutes() + (5 - resto));
  return d;
}

/** 'jueves 3 de diciembre, 7:20 p. m.' */
export function fechaHoraLegible(valor) {
  const d = new Date(valor);
  const dia = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${dia}, ${hora}`;
}

export default function SelectorFechaHora({ value, onChange, minFecha, id }) {
  const fecha = value ? value.slice(0, 10) : '';
  const h24 = value ? Number(value.slice(11, 13)) : null;
  const min = value ? Number(value.slice(14, 16)) : null;
  const pm = h24 != null && h24 >= 12;
  const h12 = h24 == null ? '' : (h24 % 12 === 0 ? 12 : h24 % 12);

  // Sin valor todavia: al elegir cualquier parte se completa con la siguiente hora en punto.
  function base() {
    if (value) return { fecha, h24, min };
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return { fecha: aValorLocal(d).slice(0, 10), h24: d.getHours(), min: 0 };
  }

  function emitir(partes) {
    const p = { ...base(), ...partes };
    onChange(`${p.fecha}T${dos(p.h24)}:${dos(p.min)}`);
  }

  function cambiarHora12(h) {
    const b = base();
    const esPm = b.h24 >= 12;
    emitir({ h24: (Number(h) % 12) + (esPm ? 12 : 0) });
  }

  function cambiarPeriodo(aPm) {
    const b = base();
    const h = b.h24 % 12;
    emitir({ h24: h + (aPm ? 12 : 0) });
  }

  const segmento = (activo) =>
    'px-3 py-2 text-sm font-medium transition-colors ' +
    (activo ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        id={id}
        type="date"
        className="input w-auto"
        min={minFecha}
        value={fecha}
        onChange={(e) => e.target.value && emitir({ fecha: e.target.value })}
      />
      <div className="flex items-center gap-1">
        <select
          aria-label="Hora"
          className="input w-auto pr-8"
          value={h12}
          onChange={(e) => cambiarHora12(e.target.value)}
        >
          {h12 === '' && <option value="" disabled>--</option>}
          {HORAS.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
        <span className="font-semibold text-gray-400">:</span>
        <select
          aria-label="Minutos"
          className="input w-auto pr-8"
          value={min ?? ''}
          onChange={(e) => emitir({ min: Number(e.target.value) })}
        >
          {min == null && <option value="" disabled>--</option>}
          {/* Un minuto que no es multiplo de 5 (p. ej. de un valor guardado) se conserva como opcion */}
          {min != null && min % 5 !== 0 && <option value={min}>{dos(min)}</option>}
          {MINUTOS.map((m) => <option key={m} value={m}>{dos(m)}</option>)}
        </select>
      </div>
      <div className="inline-flex overflow-hidden rounded-lg border border-gray-300" role="group" aria-label="a. m. o p. m.">
        <button type="button" className={segmento(h24 != null && !pm)} onClick={() => cambiarPeriodo(false)}>a. m.</button>
        <button type="button" className={segmento(pm) + ' border-l border-gray-300'} onClick={() => cambiarPeriodo(true)}>p. m.</button>
      </div>
    </div>
  );
}
