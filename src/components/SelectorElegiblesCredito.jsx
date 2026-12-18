import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';

const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Selector de muchos elementos elegibles a crédito (planes / productos): resumen compacto +
 * atajo "todos", y un modal con tabla buscable y casillas cuando hay N elementos. Reemplaza al
 * muro de chips para dar mejor experiencia cuando la lista es larga.
 *
 * Props:
 *  - titulo, labelTodos, placeholder, vacio, textoBoton
 *  - items: [{ id, nombre, sucursalNombre? }]
 *  - seleccionados: number[] (ids)
 *  - onChange(idsNuevos): reemplaza la lista completa de seleccionados
 *  - todos: boolean, onTodos(boolean): atajo "todos"
 *  - disabled
 */
export default function SelectorElegiblesCredito({
  titulo, labelTodos, placeholder, vacio, textoBoton = 'Elegir…',
  items = [], seleccionados, onChange, todos, onTodos, disabled,
}) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const ids = Array.isArray(seleccionados) ? seleccionados : [];
  const etiqueta = (it) => it.nombre + (it.sucursalNombre ? ' · ' + it.sucursalNombre : '');

  const seleccionadosItems = useMemo(
    () => items.filter((it) => ids.includes(it.id)),
    [items, ids],
  );

  const visibles = useMemo(() => {
    const query = norm(q.trim());
    if (!query) return items;
    return items.filter((it) => norm(etiqueta(it)).includes(query));
  }, [items, q]);

  const toggle = (id) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const marcarVisibles = () => onChange([...new Set([...ids, ...visibles.map((it) => it.id)])]);
  const quitarVisibles = () => {
    const quitar = new Set(visibles.map((it) => it.id));
    onChange(ids.filter((x) => !quitar.has(x)));
  };

  // Resumen compacto bajo el título (sin abrir el modal).
  const resumen = () => {
    if (todos) return null;
    if (items.length === 0) return <span className="text-xs text-gray-400">{vacio}</span>;
    if (ids.length === 0) return <span className="text-xs text-gray-400">Ninguno seleccionado.</span>;
    const nombres = seleccionadosItems.map(etiqueta);
    const visto = nombres.slice(0, 6);
    return (
      <div className="flex flex-wrap gap-1.5">
        {visto.map((n, i) => (
          <span key={i} className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs border border-brand-100">{n}</span>
        ))}
        {nombres.length > visto.length && (
          <span className="px-2 py-0.5 text-xs text-gray-400">y {nombres.length - visto.length} más</span>
        )}
      </div>
    );
  };

  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-1">
        {titulo}
        {!todos && ids.length > 0 && (
          <span className="text-xs font-normal text-gray-400"> ({ids.length} seleccionado{ids.length === 1 ? '' : 's'})</span>
        )}
      </p>
      <label className="flex items-center gap-2 text-sm text-gray-600 mb-2 cursor-pointer">
        <input type="checkbox" checked={!!todos} disabled={disabled} onChange={(e) => onTodos(e.target.checked)} />
        {labelTodos}
      </label>
      {!todos && (
        <div className="space-y-2">
          {resumen()}
          {items.length > 0 && (
            <button type="button" className="btn-secondary text-sm" disabled={disabled} onClick={() => { setQ(''); setAbierto(true); }}>
              {textoBoton}
            </button>
          )}
        </div>
      )}

      {abierto && (
        <Modal title={titulo} wide onClose={() => setAbierto(false)}>
          <div className="space-y-3">
            <input autoFocus className="input w-full" placeholder={placeholder}
              value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>{ids.length} de {items.length} seleccionado{ids.length === 1 ? '' : 's'}{q && ` · ${visibles.length} coinciden`}</span>
              <div className="flex gap-3">
                <button type="button" className="text-brand-600 hover:underline" onClick={marcarVisibles}>
                  Seleccionar {q ? 'los que coinciden' : 'todos'}
                </button>
                <button type="button" className="text-gray-500 hover:underline" onClick={quitarVisibles}>
                  Quitar {q ? 'los que coinciden' : 'todos'}
                </button>
              </div>
            </div>
            <div className="border border-gray-200 rounded-lg max-h-[50vh] overflow-y-auto divide-y divide-gray-50">
              {visibles.length === 0 && <p className="text-sm text-gray-400 text-center py-6">Sin coincidencias.</p>}
              {visibles.map((it) => {
                const activo = ids.includes(it.id);
                return (
                  <label key={it.id}
                    className={'flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50 ' + (activo ? 'bg-brand-50/40' : '')}>
                    <input type="checkbox" checked={activo} onChange={() => toggle(it.id)} />
                    <span className="text-sm text-gray-700">{it.nombre}</span>
                    {it.sucursalNombre && <span className="text-xs text-gray-400 ml-auto">{it.sucursalNombre}</span>}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end pt-1">
              <button type="button" className="btn-primary" onClick={() => setAbierto(false)}>Listo</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
