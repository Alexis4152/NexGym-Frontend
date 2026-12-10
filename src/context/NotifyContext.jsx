import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { tx } from '../i18n';

const NotifyContext = createContext(null);

// Limpia el texto de una etiqueta (espacios de sobra y el asterisco de "obligatorio").
function limpiarEtiqueta(s) {
  return (s || '').replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').trim();
}

// Nombre legible del campo: su <label> asociado, aria-label, el <label> hermano del mismo
// contenedor, o su placeholder. Si no hay nada, null (se usa un texto genérico).
function etiquetaCampo(el) {
  if (el.labels && el.labels.length && el.labels[0].textContent.trim()) return limpiarEtiqueta(el.labels[0].textContent);
  const aria = el.getAttribute?.('aria-label');
  if (aria) return limpiarEtiqueta(aria);
  const cont = el.closest?.('div');
  const lbl = cont?.querySelector?.('label');
  if (lbl && lbl.textContent.trim()) return limpiarEtiqueta(lbl.textContent);
  if (el.placeholder) return limpiarEtiqueta(el.placeholder);
  return null;
}

// Traduce la validación nativa del navegador a un mensaje claro en español.
function mensajeValidez(el) {
  const v = el.validity || {};
  const nombre = etiquetaCampo(el);
  const campo = nombre ? `«${nombre}»` : 'un campo';
  if (v.valueMissing) return `Completa ${campo}.`;
  if (v.badInput || v.typeMismatch) return `Revisa ${campo}: el valor está incompleto o no es válido.`;
  if (v.rangeUnderflow) return `El valor de ${campo} es muy bajo${el.min ? ` (mínimo ${el.min})` : ''}.`;
  if (v.rangeOverflow) return `El valor de ${campo} es muy alto${el.max ? ` (máximo ${el.max})` : ''}.`;
  if (v.stepMismatch) return `El valor de ${campo} no es válido.`;
  if (v.tooShort) return `${campo} es demasiado corto.`;
  if (v.tooLong) return `${campo} es demasiado largo.`;
  if (v.patternMismatch) return `El formato de ${campo} no es válido.`;
  return `Revisa ${campo}: la información no es válida.`;
}

export function NotifyProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const idRef = useRef(0);

  const notify = useCallback((message, type = 'info') => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  }, []);

  const confirmDialog = useCallback((message, opts = {}) => {
    return new Promise((resolve) => {
      setConfirmState({
        title: opts.title || null,
        message,
        confirmLabel: opts.confirmLabel || tx('Confirmar'),
        cancelLabel: opts.cancelLabel || tx('Cancelar'),
        danger: !!opts.danger,
        resolve,
      });
    });
  }, []);

  const handleConfirm = (result) => {
    confirmState?.resolve(result);
    setConfirmState(null);
  };

  // Reemplaza el globo gris nativo del navegador (validación HTML5) por nuestro toast, en TODOS
  // los formularios. El evento `invalid` se dispara (y NO burbujea) por cada campo inválido al
  // enviar: lo capturamos en fase de captura, quitamos su globo nativo (preventDefault) y mostramos
  // un solo toast para el primer campo, al que además enfocamos. El envío sigue bloqueado por el
  // navegador: solo cambiamos CÓMO se avisa, no que se valide.
  useEffect(() => {
    let ultimoAviso = 0;
    function onInvalid(e) {
      const el = e.target;
      if (!el || typeof el.willValidate !== 'boolean') return;
      e.preventDefault();
      const ahora = Date.now();
      if (ahora - ultimoAviso < 400) return; // un solo toast por intento de envío
      ultimoAviso = ahora;
      notify(mensajeValidez(el), 'error');
      setTimeout(() => { try { el.focus(); } catch { /* el campo pudo desmontarse */ } }, 0);
    }
    document.addEventListener('invalid', onInvalid, true);
    return () => document.removeEventListener('invalid', onInvalid, true);
  }, [notify]);

  return (
    <NotifyContext.Provider value={{ notify, confirmDialog }}>
      {children}

      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[90vw]">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={
              'rounded-lg shadow-lg px-4 py-3 text-sm text-white ' +
              (t.type === 'error' ? 'bg-red-600' : t.type === 'success' ? 'bg-emerald-600' : 'bg-slate-800')
            }
          >
            {t.message}
          </div>
        ))}
      </div>

      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onKeyDown={(e) => e.key === 'Escape' && handleConfirm(false)}
        >
          <div className="card w-full max-w-sm">
            {confirmState.title && <h3 className="font-semibold text-gray-900 mb-2">{confirmState.title}</h3>}
            <p className="text-sm text-gray-800 mb-4 whitespace-pre-line">{confirmState.message}</p>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => handleConfirm(false)}>
                {confirmState.cancelLabel}
              </button>
              <button
                className={confirmState.danger ? 'btn-danger' : 'btn-primary'}
                onClick={() => handleConfirm(true)}
                autoFocus
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </NotifyContext.Provider>
  );
}

export function useNotify() {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error('useNotify debe usarse dentro de NotifyProvider');
  return ctx;
}
