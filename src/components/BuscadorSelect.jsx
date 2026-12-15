import { useEffect, useRef, useState } from 'react';

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Combo escribible (type-to-search): un input que filtra una lista en un dropdown.
 * - items / getId / getLabel: la lista y cómo leer id y texto de cada elemento.
 * - value: id seleccionado (controlado por el padre).
 * - onSelect(id, item): al elegir un elemento existente.
 * - displayLabel: texto a mostrar cuando el input no tiene foco (si el padre quiere forzarlo,
 *   p. ej. el nombre de un artículo nuevo que aún no existe en la lista). Si no se pasa, se deriva
 *   del elemento seleccionado.
 * - onCrearNuevo(texto) + textoCrear: si se pasan, ofrece "+ Crear «texto»" cuando no hay match exacto.
 */
export default function BuscadorSelect({
  items = [], value = '', onSelect,
  getId = (it) => it.id, getLabel = (it) => it.nombre,
  placeholder = 'Buscar...', disabled = false, className = '',
  displayLabel, onCrearNuevo, textoCrear = 'Crear',
}) {
  const [q, setQ] = useState('');
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function fuera(e) { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); }
    // Fase de captura: se ejecuta antes de que el contenedor del Modal haga stopPropagation,
    // asi el click "por fuera" (aunque sea dentro del modal) si cierra el dropdown.
    document.addEventListener('mousedown', fuera, true);
    return () => document.removeEventListener('mousedown', fuera, true);
  }, []);

  const seleccionado = items.find((it) => String(getId(it)) === String(value));
  const query = norm(q.trim());
  const filtrados = query ? items.filter((it) => norm(getLabel(it)).includes(query)) : items;
  const hayExacto = items.some((it) => norm(getLabel(it)) === query);
  const mostrarCrear = typeof onCrearNuevo === 'function' && q.trim() && !hayExacto;

  const textoCerrado = displayLabel !== undefined && displayLabel !== null
    ? displayLabel
    : (seleccionado ? getLabel(seleccionado) : '');
  const textoInput = abierto ? q : textoCerrado;

  function elegir(it) { onSelect?.(getId(it), it); setAbierto(false); setQ(''); }
  function crear() { onCrearNuevo(q.trim()); setAbierto(false); setQ(''); }

  return (
    <div className={'relative ' + className} ref={ref}>
      <input
        className="input"
        placeholder={placeholder}
        disabled={disabled}
        value={textoInput}
        onChange={(e) => { setQ(e.target.value); setAbierto(true); }}
        onFocus={() => { setAbierto(true); setQ(''); }}
      />
      {abierto && !disabled && (
        <div className="absolute z-20 mt-1 w-full max-h-56 overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {filtrados.slice(0, 50).map((it) => (
            <button
              type="button"
              key={getId(it)}
              onClick={() => elegir(it)}
              className={'block w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50 ' +
                (String(getId(it)) === String(value) ? 'bg-brand-50 text-brand-700' : 'text-gray-700')}
            >
              {getLabel(it)}
            </button>
          ))}
          {filtrados.length === 0 && !mostrarCrear && (
            <p className="px-3 py-2 text-xs text-gray-400">Sin coincidencias</p>
          )}
          {mostrarCrear && (
            <button
              type="button"
              onClick={crear}
              className="block w-full text-left px-3 py-1.5 text-sm text-brand-700 hover:bg-brand-50 border-t border-gray-100"
            >
              + {textoCrear} «{q.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}
