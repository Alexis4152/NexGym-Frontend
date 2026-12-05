// Selector de SOLO hora con el mismo diseño que SelectorFechaHora (el de mantenimiento):
// hora 1-12 + minutos cada 5 + a. m./p. m., en lugar del input type="time" nativo (que en
// Windows mezcla columnas de 24 h con a. m./p. m.). value/onChange usan 'HH:mm' (24 h) o '' vacio.

const HORAS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTOS = Array.from({ length: 12 }, (_, i) => i * 5);

const dos = (n) => String(n).padStart(2, '0');

export default function SelectorHora({ value, onChange, id }) {
  const h24 = value ? Number(value.slice(0, 2)) : null;
  const min = value ? Number(value.slice(3, 5)) : null;
  const pm = h24 != null && h24 >= 12;
  const h12 = h24 == null ? '' : (h24 % 12 === 0 ? 12 : h24 % 12);

  // Sin valor todavia: al elegir cualquier parte se completa con una hora base (08:00).
  function base() {
    if (value) return { h24, min };
    return { h24: 8, min: 0 };
  }

  function emitir(partes) {
    const p = { ...base(), ...partes };
    onChange(`${dos(p.h24)}:${dos(p.min)}`);
  }

  function cambiarHora12(h) {
    const esPm = base().h24 >= 12;
    emitir({ h24: (Number(h) % 12) + (esPm ? 12 : 0) });
  }

  function cambiarPeriodo(aPm) {
    const h = base().h24 % 12;
    emitir({ h24: h + (aPm ? 12 : 0) });
  }

  const segmento = (activo) =>
    'px-3 py-2 text-sm font-medium transition-colors ' +
    (activo ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1">
        <select
          id={id}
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
          {/* Un minuto que no es multiplo de 5 (de un valor guardado) se conserva como opcion */}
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
