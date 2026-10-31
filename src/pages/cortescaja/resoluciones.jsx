import { useState } from 'react';
import * as cortesCajaApi from '../../api/cortesCaja';
import * as cajasApi from '../../api/cajasRegistradoras';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';
import Modal from '../../components/Modal.jsx';
import { fmt, fmtFecha, Fila, OpcionRadio, METODO_CONTEO_LABEL, DESTINO_RETIRO, RESOLUCION_ENTREGA } from './comun.jsx';
import { confirmarAccion } from '../../utils/confirmaciones.js';

const errorDe = (err, def) => err.response?.data?.message || def;
const conSigno = (n) => `${n < 0 ? '−' : '+'}${fmt(Math.abs(n))}`;

function PersonaSelect({ label, personas, value, onChange }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Selecciona...</option>
        {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      </select>
    </div>
  );
}

// ------------------------------------------------------------------ entrega entre turnos
/**
 * Resolver la diferencia de una entrega (homologado con DemoPV#ResolveHandoverModal): fue un
 * retiro no registrado (se registra con su fecha real), una diferencia confirmada (si faltó,
 * genera un faltante a cargo de alguien) o un error de conteo. La diferencia nunca se borra.
 */
export function ResolverEntregaModal({ entrega, personas, onClose, onResuelta }) {
  const { user } = useAuth();
  const { notify, confirmDialog } = useNotify();
  const dif = Number(entrega.diferencia ?? 0);
  const [resolucion, setResolucion] = useState(dif < 0 ? 'RETIRO_NO_REGISTRADO' : 'ERROR_CONTEO');
  const [monto, setMonto] = useState(dif < 0 ? String(Math.abs(dif)) : '');
  const [ocurridoEn, setOcurridoEn] = useState('');
  const [personaId, setPersonaId] = useState(user?.id ?? null);
  const [destino, setDestino] = useState('');
  // Responsable por default: quien entregó, salvo que el último conteo lo haya hecho un admin en
  // persona (entonces no es seguro que la diferencia sea suya y se elige a mano).
  const [responsableId, setResponsableId] = useState(entrega.metodoConteoRecibido === 'ADMIN_PRESENCIAL' ? null : entrega.deUsuarioId ?? null);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const esFaltante = resolucion === 'FALTANTE' && dif < 0;
  const responsable = personas.find((p) => p.id === responsableId)?.nombre;

  async function enviar(e) {
    e.preventDefault();
    if (esFaltante && !responsableId) { notify('Indica quién es responsable del faltante', 'error'); return; }
    if (resolucion === 'RETIRO_NO_REGISTRADO') {
      if (!monto || Number(monto) <= 0) { notify('Captura el monto retirado', 'error'); return; }
      if (!destino) { notify('Indica el destino del dinero', 'error'); return; }
    }
    if (!nota.trim()) { notify('La nota es obligatoria', 'error'); return; }
    const msg = esFaltante
      ? `¿Resolver como faltante confirmado? Se generará un faltante de ${fmt(Math.abs(dif))} a cargo de ${responsable ?? 'la persona elegida'}.`
      : `¿Resolver la diferencia como «${(resolucion === 'FALTANTE' ? 'sobrante confirmado' : RESOLUCION_ENTREGA[resolucion]).toLowerCase()}»? Quedará registrada y no se puede deshacer.`;
    if (!(await confirmarAccion(confirmDialog, msg, { title: 'Resolver diferencia', confirmLabel: 'Sí, resolver' }))) return;
    setEnviando(true);
    try {
      await cajasApi.resolverEntrega(entrega.corteId, {
        resolucion,
        nota: nota.trim(),
        responsableId: esFaltante ? responsableId : null,
        ...(resolucion === 'RETIRO_NO_REGISTRADO' && {
          monto: Number(monto), personaId, destino, ocurridoEn: ocurridoEn ? `${ocurridoEn}:00` : null,
        }),
      });
      notify('Diferencia resuelta', 'success');
      onResuelta();
    } catch (err) {
      notify(errorDe(err, 'No se pudo resolver la diferencia'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  const opciones = [
    ...(dif < 0 ? [{ value: 'RETIRO_NO_REGISTRADO', titulo: 'Fue un retiro que no se registró', descripcion: 'Se registra el retiro con su fecha real, marcado como «registrado después».' }] : []),
    {
      value: 'FALTANTE',
      titulo: dif < 0 ? 'Faltante confirmado' : 'Sobrante confirmado',
      descripcion: dif < 0 ? 'El dinero no apareció: se genera un faltante a cargo de una persona, que podrá pagarlo o abonarlo.' : 'La diferencia queda registrada en esta entrega.',
    },
    { value: 'ERROR_CONTEO', titulo: 'Error de conteo', descripcion: 'Se volvió a contar y el dinero sí coincide; si el corte sigue abierto, su fondo se corrige.' },
  ];

  return (
    <Modal title="Resolver diferencia de entrega" onClose={onClose} wide>
      <form onSubmit={enviar} className="space-y-3">
        <p className="text-xs text-gray-500">
          {entrega.cajaNombre || 'Caja'} · de {entrega.deUsuarioNombre || '—'} ({fmtFecha(entrega.deCerradoEn)}) a {entrega.aUsuarioNombre} ({fmtFecha(entrega.aAbiertoEn)})
        </p>
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          <Fila label="Debía recibir">{fmt(entrega.esperado)}</Fila>
          <Fila label={`Contó ${entrega.aUsuarioNombre}`}>{fmt(entrega.recibido)}</Fila>
          <Fila label="Diferencia" fuerte tono={dif < 0 ? 'text-red-700' : 'text-amber-700'}>{conSigno(dif)}</Fila>
          {entrega.metodoConteoRecibido && <p className="text-xs text-gray-500">Último conteo: {METODO_CONTEO_LABEL[entrega.metodoConteoRecibido]}</p>}
          {entrega.notaRecepcion && <p className="text-xs text-gray-600">Nota de {entrega.aUsuarioNombre}: «{entrega.notaRecepcion}»</p>}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-gray-700 mb-1">¿Qué pasó?</legend>
          {opciones.map((o) => (
            <OpcionRadio key={o.value} name="resolucion-entrega" checked={resolucion === o.value}
              onChange={() => setResolucion(o.value)} titulo={o.titulo} descripcion={o.descripcion} />
          ))}
        </fieldset>

        {esFaltante && (
          <div className="space-y-2">
            <PersonaSelect label="¿Quién es responsable del faltante? *" personas={personas} value={responsableId} onChange={setResponsableId} />
            <p className="text-sm text-red-900 bg-red-50 rounded-lg p-2">
              Se generará un faltante de <strong>{fmt(Math.abs(dif))}</strong>{responsable ? <> a cargo de <strong>{responsable}</strong></> : ''}. Se cobra desde la pestaña <strong>Faltantes</strong>.
            </p>
          </div>
        )}

        {resolucion === 'RETIRO_NO_REGISTRADO' && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Monto retirado *</label>
              <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Cuándo se retiró?</label>
              <input type="datetime-local" className="input" value={ocurridoEn} onChange={(e) => setOcurridoEn(e.target.value)} />
            </div>
            <PersonaSelect label="¿Quién retiró?" personas={personas} value={personaId} onChange={setPersonaId} />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Destino *</label>
              <select className="input" value={destino} onChange={(e) => setDestino(e.target.value)}>
                <option value="">Selecciona...</option>
                {Object.entries(DESTINO_RETIRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nota *</label>
          <textarea className="input" rows={2} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>
        <p className="text-xs text-gray-500">La diferencia no se borra: queda como resuelta, con quién, cuándo y la causa.</p>
        <button className="btn-primary w-full" disabled={enviando}>{enviando ? 'Resolviendo...' : 'Resolver diferencia'}</button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ arqueo de cierre
/**
 * Resolver la diferencia del arqueo de cierre (homologado con DemoPV#ResolveArqueoModal). Muestra
 * también la diferencia al recibir la caja, porque el arqueo depende de ese conteo: si se resolvió
 * como error de conteo con el corte ya cerrado, la diferencia real del turno es otra
 * (diferenciaEfectivaArqueo, la calcula el backend). Si la recepción sigue sin resolver, no deja.
 */
export function ResolverArqueoModal({ corte, personas, onClose, onResuelto }) {
  const { notify, confirmDialog } = useNotify();
  const difCierre = Number(corte.diferenciaEfectivo ?? 0);
  const efectiva = Number(corte.diferenciaEfectivaArqueo ?? difCierre);
  const ajustada = Math.round((efectiva - difCierre) * 100) !== 0;
  const difRecibir = Number(corte.diferenciaEntrega ?? 0);
  const hayRecepcion = corte.montoInicialEsperado != null && difRecibir !== 0;
  const recepcionPendiente = corte.estadoEntrega === 'DIFERENCIA';

  const opciones = [
    ...(efectiva < 0 ? [{ value: 'FALTANTE', titulo: 'Faltante confirmado', descripcion: 'El dinero no apareció: se genera un faltante a cargo de una persona, que podrá pagarlo o abonarlo en Faltantes.' }] : []),
    ...(efectiva > 0 ? [{ value: 'SOBRANTE', titulo: 'Sobrante confirmado', descripcion: 'Sí sobró dinero: queda registrado. El dinero ya está en la caja (pasó al siguiente turno).' }] : []),
    { value: 'ERROR_CONTEO', titulo: 'Error de conteo', descripcion: 'Se contó mal y el dinero sí cuadraba. Si la caja sigue cerrada y este fue su último corte, se corrige lo que recibirá el siguiente turno.' },
  ];
  const [resolucion, setResolucion] = useState(opciones[0].value);
  const [responsableId, setResponsableId] = useState(corte.usuarioId ?? null);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const responsable = personas.find((p) => p.id === responsableId)?.nombre;

  async function enviar(e) {
    e.preventDefault();
    if (resolucion === 'FALTANTE' && !responsableId) { notify('Indica quién es responsable del faltante', 'error'); return; }
    if (!nota.trim()) { notify('La nota es obligatoria', 'error'); return; }
    const msg = resolucion === 'FALTANTE'
      ? `¿Resolver como faltante confirmado? Se generará un faltante de ${fmt(Math.abs(efectiva))} a cargo de ${responsable ?? 'la persona elegida'}.`
      : `¿Resolver la diferencia del arqueo como «${opciones.find((o) => o.value === resolucion).titulo.toLowerCase()}»? Quedará registrada y no se puede deshacer.`;
    if (!(await confirmarAccion(confirmDialog, msg, { title: 'Resolver diferencia de arqueo', confirmLabel: 'Sí, resolver' }))) return;
    setEnviando(true);
    try {
      await cortesCajaApi.resolverArqueo(corte.id, {
        resolucion, nota: nota.trim(), responsableId: resolucion === 'FALTANTE' ? responsableId : null,
      });
      notify('Diferencia de arqueo resuelta', 'success');
      onResuelto();
    } catch (err) {
      notify(errorDe(err, 'No se pudo resolver la diferencia'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={`Resolver arqueo · corte #${corte.id}`} onClose={onClose} wide>
      <form onSubmit={enviar} className="space-y-3">
        <p className="text-xs text-gray-500">{corte.cajaNombre || 'Caja'} · {corte.usuarioNombre}</p>
        {hayRecepcion && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
            <p className="text-xs font-semibold text-gray-600">Al recibir la caja</p>
            <Fila label={`Debía recibir${corte.corteAnteriorUsuarioNombre ? ` (de ${corte.corteAnteriorUsuarioNombre})` : ''}`}>{fmt(corte.montoInicialEsperado)}</Fila>
            <Fila label="Contó">{fmt(Number(corte.montoInicialEsperado) + difRecibir)}</Fila>
            <Fila label="Diferencia" tono={difRecibir < 0 ? 'text-red-700' : 'text-amber-700'}>{conSigno(difRecibir)}</Fila>
            <p className={'text-xs font-semibold ' + (recepcionPendiente ? 'text-red-700' : 'text-gray-600')}>
              {recepcionPendiente ? 'Pendiente de resolver' : `Resuelta como ${(RESOLUCION_ENTREGA[corte.resolucionEntrega] || '—').toLowerCase()}`}
            </p>
          </div>
        )}
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          <p className="text-xs font-semibold text-gray-600">Al cerrar (arqueo)</p>
          <Fila label="Efectivo esperado">{fmt(corte.montoFinal)}</Fila>
          <Fila label="Contado">{fmt(corte.montoContado)}</Fila>
          <Fila label="Diferencia" tono={difCierre < 0 ? 'text-red-700' : 'text-amber-700'}>{conSigno(difCierre)}</Fila>
        </div>
        {ajustada && (
          <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-900 space-y-1">
            <p>La diferencia al recibir se resolvió como <strong>error de conteo</strong>: el fondo real era {fmt(corte.montoInicialEsperado)}, así que el esperado real al cerrar era {fmt(Number(corte.montoFinal) - difRecibir)}.</p>
            <p className="font-semibold">Diferencia real del turno: {conSigno(efectiva)}</p>
          </div>
        )}

        {recepcionPendiente ? (
          <p className="text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg p-3">
            Primero resuelve la diferencia al recibir la caja (pestaña <strong>Cajas</strong> → Últimas entregas). El arqueo depende de ese conteo.
          </p>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-gray-700 mb-1">¿Qué pasó?</legend>
              {opciones.map((o) => (
                <OpcionRadio key={o.value} name="resolucion-arqueo" checked={resolucion === o.value}
                  onChange={() => setResolucion(o.value)} titulo={o.titulo} descripcion={o.descripcion} />
              ))}
            </fieldset>
            {resolucion === 'FALTANTE' && (
              <div className="space-y-2">
                <PersonaSelect label="¿Quién es responsable del faltante? *" personas={personas} value={responsableId} onChange={setResponsableId} />
                <p className="text-sm text-red-900 bg-red-50 rounded-lg p-2">
                  Se generará un faltante de <strong>{fmt(Math.abs(efectiva))}</strong>{responsable ? <> a cargo de <strong>{responsable}</strong></> : ''}. Se cobra desde la pestaña <strong>Faltantes</strong>.
                </p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nota *</label>
              <textarea className="input" rows={2} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />
            </div>
            <button className="btn-primary w-full" disabled={enviando}>{enviando ? 'Resolviendo...' : 'Resolver diferencia'}</button>
          </>
        )}
      </form>
    </Modal>
  );
}
