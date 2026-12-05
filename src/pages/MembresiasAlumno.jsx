import IconButton from '../components/IconButton.jsx';
import { DollarIcon, XCircleIcon } from '../components/icons.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as membresiasApi from '../api/membresias';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import RegistrarPagoForm from '../components/RegistrarPagoForm.jsx';
import RenovarMembresiaForm from '../components/RenovarMembresiaForm.jsx';
import { tx } from '../i18n';

const ESTADO_COLOR = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  ACTIVA: 'bg-emerald-100 text-emerald-700',
  SUSPENDIDA: 'bg-orange-100 text-orange-700',
  VENCIDA: 'bg-red-100 text-red-700',
  CANCELADA: 'bg-gray-100 text-gray-600',
};
const INDICADOR_LABEL = {
  PROXIMA_A_VENCER: tx('Próxima a vencer'),
  SALDO_PENDIENTE: tx('Saldo pendiente'),
  PAGO_VENCIDO: tx('Pago vencido'),
  CLASES_POR_AGOTARSE: tx('Clases por agotarse'),
  AGOTADA: tx('Agotada'),
};
const INDICADOR_COLOR = {
  PROXIMA_A_VENCER: 'bg-amber-100 text-amber-700',
  SALDO_PENDIENTE: 'bg-red-100 text-red-700',
  PAGO_VENCIDO: 'bg-red-200 text-red-800',
  CLASES_POR_AGOTARSE: 'bg-amber-100 text-amber-700',
  AGOTADA: 'bg-gray-200 text-gray-700',
};

/**
 * Membresias de UN alumno: la actual (con sus acciones) y su historial. El historial llega ordenado
 * del backend: la primera es la que tiene actualmente.
 */
export default function MembresiasAlumno() {
  const { id } = useParams();
  const [membresias, setMembresias] = useState(null); // null = cargando
  const [error, setError] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [pagos, setPagos] = useState([]);
  const [modalPago, setModalPago] = useState(false);
  const [modalRenovar, setModalRenovar] = useState(false);
  const [modalMotivo, setModalMotivo] = useState(null); // { accion: 'suspender'|'cancelar', motivo: '' }
  const [verHistorial, setVerHistorial] = useState(false);
  const { notify, confirmDialog } = useNotify();
  const { hasSection } = useAuth();
  const pagosRef = useRef(null);

  useEffect(() => {
    setMembresias(null);
    setSeleccionada(null);
    cargarMembresias(true);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPagos([]);
    if (seleccionada) cargarPagos(seleccionada.id);
  }, [seleccionada?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargarMembresias(irALaActual = false) {
    membresiasApi.listMembresiasPorAlumno(id, 0, 200).then(({ data }) => {
      const lista = data.data.content;
      setMembresias(lista);
      setSeleccionada((prev) => (!irALaActual && prev && lista.find((m) => m.id === prev.id)) || lista[0] || null);
    }).catch((err) => setError(err.response?.data?.message || tx('No se pudieron cargar las membresías')));
  }

  function cargarPagos(membresiaId) {
    membresiasApi.listPagosMembresia(membresiaId).then(({ data }) => setPagos(data.data));
  }

  function verPagos(m) {
    setSeleccionada(m);
    pagosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handlePagoRegistrado() {
    setModalPago(false);
    cargarMembresias();
    cargarPagos(seleccionada.id);
  }

  function handleRenovada() {
    setModalRenovar(false);
    cargarMembresias(true);
  }

  async function handleCancelarPago(pagoId) {
    const esCredito = pagos.find((p) => p.id === pagoId)?.metodoPago === 'CREDITO';
    const ok = await confirmDialog(esCredito
      ? tx('¿Cancelar este pago a crédito? Se quitará de su deuda y la membresía quedará con ese saldo pendiente.')
      : tx('¿Cancelar este pago? Se anulará su movimiento en Caja.'), { danger: true });
    if (!ok) return;
    const motivo = window.prompt(tx('Motivo de la cancelación del pago:'));
    if (!motivo) return;
    try {
      await membresiasApi.cancelarPagoMembresia(seleccionada.id, pagoId, motivo);
      notify(tx('Pago cancelado'), 'success');
      cargarMembresias();
      cargarPagos(seleccionada.id);
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cancelar el pago'), 'error');
    }
  }

  function handleRenovada(nueva) {
    setModalRenovar(false);
    setSeleccionada(nueva);
    cargarMembresias();
  }

  async function handleReanudar() {
    if (!(await confirmarAccion(confirmDialog, tx('¿Reanudar esta membresía?'), { title: tx('Confirmar reanudación'), confirmLabel: tx('Sí, reanudar') }))) return;
    try {
      await membresiasApi.reanudarMembresia(seleccionada.id);
      notify(tx('Membresía reanudada'), 'success');
      cargarMembresias();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo reanudar'), 'error');
    }
  }

  async function handleMotivoSubmit(e) {
    e.preventDefault();
    const { accion, motivo } = modalMotivo;
    if (!motivo.trim()) {
      notify(tx('El motivo es obligatorio'), 'error');
      return;
    }
    if (!(await confirmarAccion(confirmDialog,
      accion === 'suspender' ? tx('¿Suspender esta membresía?') : tx('¿Cancelar esta membresía? Esta acción no se puede deshacer.'),
      { title: accion === 'suspender' ? tx('Confirmar suspensión') : tx('Confirmar cancelación'),
        confirmLabel: accion === 'suspender' ? tx('Sí, suspender') : tx('Sí, cancelar'), danger: true }))) return;
    try {
      if (accion === 'suspender') {
        await membresiasApi.suspenderMembresia(seleccionada.id, motivo);
        notify(tx('Membresía suspendida'), 'success');
      } else {
        await membresiasApi.cancelarMembresia(seleccionada.id, motivo);
        notify(tx('Membresía cancelada'), 'success');
      }
      setModalMotivo(null);
      cargarMembresias();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo completar la acción'), 'error');
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!membresias) return <p className="text-gray-400">{tx('Cargando...')}</p>;

  const actual = membresias[0];
  const esActual = seleccionada?.id === actual?.id;
  // Una que ya paso solo se consulta (y se puede cobrar si quedo a deber).
  const soloConsulta = !esActual && seleccionada?.estado === 'VENCIDA';

  return (
    <div>
      <Link to="/membresias" className="btn-chip-neutro">
        ← {tx('Volver a membresías')}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 mb-4">
        <h1 className="text-xl font-bold text-gray-800">{tx('Membresías de {0}', actual?.alumnoNombre || tx('este alumno'))}</h1>
        {hasSection('ALUMNOS') && <Link to={`/alumnos/${id}`} className="btn-secondary text-sm">{tx('Ver datos del alumno')}</Link>}
      </div>

      {seleccionada && (
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="font-semibold text-gray-800">
              {esActual ? (['ACTIVA', 'SUSPENDIDA', 'PENDIENTE'].includes(seleccionada.estado) ? tx('Membresía actual') : tx('Última membresía')) : tx('Membresía del historial')}
              {!esActual && (
                <button type="button" className="btn-chip ml-3" onClick={() => setSeleccionada(actual)}>{tx('Ver la actual')}</button>
              )}
            </h2>
            <div className="flex gap-2 flex-wrap">
              {seleccionada.estado !== 'CANCELADA' && (
                <button className="btn-secondary text-sm" disabled={Number(seleccionada.saldo) <= 0}
                  title={Number(seleccionada.saldo) <= 0 ? tx('Esta membresía ya está pagada') : undefined} onClick={() => setModalPago(true)}>{tx('Registrar pago')}</button>
              )}
              {seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
                <button className="btn-secondary text-sm" disabled={!!seleccionada.motivoNoRenovable} title={seleccionada.motivoNoRenovable || undefined}
                  onClick={() => setModalRenovar(true)}>{tx('Renovar')}</button>
              )}
              {seleccionada.estado === 'SUSPENDIDA' ? (
                <button className="btn-secondary text-sm" onClick={handleReanudar}>{tx('Reanudar')}</button>
              ) : seleccionada.estado !== 'CANCELADA' && seleccionada.estado !== 'VENCIDA' ? (
                <button className="btn-secondary text-sm" onClick={() => setModalMotivo({ accion: 'suspender', motivo: '' })}>{tx('Suspender')}</button>
              ) : null}
              {seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
                <button className="btn-danger text-sm" onClick={() => setModalMotivo({ accion: 'cancelar', motivo: '' })}>
                  {tx('Cancelar membresía')}
                </button>
              )}
            </div>
          </div>

          {seleccionada.motivoNoRenovable && seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
            <p className="text-xs text-gray-500 -mt-1 mb-3 text-right">{tx('Renovar')}: {seleccionada.motivoNoRenovable}</p>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-400 text-xs">{tx('Plan')}</p>
              <p className="font-medium text-gray-800">{seleccionada.planNombre}</p>
              <p className="text-gray-500 text-xs">{seleccionada.disciplinaNombres?.join(', ') || tx('Todas las disciplinas')}</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs">{tx('Vigencia')}</p>
              <p className="text-gray-700">{seleccionada.fechaInicio} — {seleccionada.fechaFin || tx('sin fecha (por clases)')}</p>
              <span className={'inline-block mt-1 px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[seleccionada.estado]}>{tx(seleccionada.estado)}</span>
            </div>
            <div>
              <p className="text-gray-400 text-xs">{tx('Precio contratado')}</p>
              <p className="text-gray-700">${Number(seleccionada.precioFinal).toFixed(2)} {seleccionada.descuento > 0 && (
                <span className="text-xs text-gray-400">({tx('desc.')} ${Number(seleccionada.descuento).toFixed(2)})</span>
              )}</p>
              <p className="text-gray-500 text-xs">{tx('Pagado')}: ${Number(seleccionada.totalPagado).toFixed(2)} · {tx('Saldo')}: ${Number(seleccionada.saldo).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs">{tx('Clases')}</p>
              <p className="text-gray-700">
                {seleccionada.numeroClasesContratadas != null
                  ? tx('{0} restantes de {1}', seleccionada.clasesRestantes, seleccionada.numeroClasesContratadas)
                  : tx('No aplica')}
              </p>
            </div>
          </div>

          {(seleccionada.indicadores?.length > 0 || seleccionada.renovada) && (
            <div className="flex flex-wrap gap-2 mt-3">
              {seleccionada.indicadores.map((ind) => (
                <span key={ind} className={'px-2 py-0.5 rounded-full text-xs ' + (INDICADOR_COLOR[ind] || 'bg-gray-100 text-gray-600')}>
                  {INDICADOR_LABEL[ind] || ind}
                </span>
              ))}
              {seleccionada.renovada && <span className="px-2 py-0.5 rounded-full text-xs bg-brand-50 text-brand-700">{tx('Renovada')} ✓</span>}
            </div>
          )}
          {seleccionada.suspendidaMotivo && seleccionada.estado === 'SUSPENDIDA' && (
            <p className="text-xs text-orange-700 mt-2">{tx('Motivo de suspensión')}: {seleccionada.suspendidaMotivo}</p>
          )}
          {seleccionada.canceladaMotivo && (
            <p className="text-xs text-gray-500 mt-2">{tx('Motivo de cancelación')}: {seleccionada.canceladaMotivo}</p>
          )}
        </div>
      )}

      <div className="card mb-6 overflow-x-auto">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="font-semibold text-gray-800">
            {verHistorial ? tx('Historial de membresías') : tx('Membresía actual')}
          </h2>
          {membresias.length > 1 && (
            <button type="button" className="btn-chip" onClick={() => setVerHistorial((v) => !v)}>
              {verHistorial ? tx('Ocultar historial') : tx('Ver historial ({0})', membresias.length - 1)}
            </button>
          )}
        </div>
        {membresias.length === 0 ? (
          <p className="text-sm text-gray-400">{tx('Este alumno aún no tiene membresías registradas.')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2">{tx('Plan')}</th>
                <th>{tx('Disciplinas')}</th>
                <th>{tx('Vigencia')}</th>
                <th>{tx('Total')}</th>
                <th>{tx('Saldo')}</th>
                <th>{tx('Estado')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(verHistorial ? membresias : membresias.slice(0, 1)).map((m) => (
                <tr key={m.id} className={'border-b border-gray-50 cursor-pointer ' + (seleccionada?.id === m.id ? 'bg-brand-50/50' : '')}
                    onClick={() => setSeleccionada(m)}>
                  <td className="py-2 text-gray-800">
                    {m.planNombre}
                    {m.id === actual.id && m.estado === 'ACTIVA' && <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-600 text-white">{tx('Actual')}</span>}
                  </td>
                  <td className="text-gray-500 text-xs">{m.disciplinaNombres?.join(', ') || '-'}</td>
                  <td className="text-gray-600">{m.fechaInicio} — {m.fechaFin || tx('sin fecha')}</td>
                  <td className="text-gray-600">${Number(m.precioFinal).toFixed(2)}</td>
                  <td className="text-gray-600">${Number(m.saldo).toFixed(2)}</td>
                  <td>
                    <span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[m.estado]}>{tx(m.estado)}</span>
                    {m.renovada && <span className="ml-1 text-[10px] text-brand-600">{tx('renovada')}</span>}
                  </td>
                  <td className="text-right">
                    <IconButton icon={DollarIcon} label={tx('Ver pagos')} variant="primary" onClick={(e) => { e.stopPropagation(); verPagos(m); }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {seleccionada && (
        <div className="card" ref={pagosRef}>
          <h2 className="font-semibold text-gray-800 mb-3">{tx('Historial de pagos')} — {seleccionada.planNombre}</h2>
          {pagos.length === 0 ? (
            <p className="text-sm text-gray-400">{tx('Aún no hay pagos registrados para esta membresía.')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-2">{tx('Fecha')}</th>
                  <th>{tx('Monto')}</th>
                  <th>{tx('Método')}</th>
                  <th>{tx('Registrado por')}</th>
                  <th>{tx('Estado')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-b border-gray-50">
                    <td className="py-2 text-gray-600">{p.fecha}</td>
                    <td className="text-gray-800">${Number(p.monto).toFixed(2)}</td>
                    <td className="text-gray-600">{p.metodoPago === 'CREDITO' ? tx('A CRÉDITO (en su cuenta)') : tx(p.metodoPago)}</td>
                    <td className="text-gray-600">{p.registradoPorNombre || '-'}</td>
                    <td>
                      <span className={'px-2 py-0.5 rounded-full text-xs ' + (p.estado === 'VALIDO' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500 line-through')}>
                        {tx(p.estado)}
                      </span>
                    </td>
                    <td className="text-right">
                      {p.estado === 'VALIDO' && (
                        <IconButton icon={XCircleIcon} label={tx('Cancelar pago')} variant="danger" onClick={() => handleCancelarPago(p.id)} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {modalPago && seleccionada && (
        <Modal title={tx('Registrar pago')} onClose={handlePagoRegistrado}>
          <RegistrarPagoForm membresia={seleccionada} onSuccess={handlePagoRegistrado} />
        </Modal>
      )}

      {modalRenovar && seleccionada && (
        <Modal title={tx('Renovar membresía')} onClose={() => { setModalRenovar(false); cargarMembresias(); }}>
          <RenovarMembresiaForm membresia={seleccionada} onSuccess={handleRenovada} onCancel={() => setModalRenovar(false)} />
        </Modal>
      )}

      {modalMotivo && (
        <Modal title={modalMotivo.accion === 'suspender' ? tx('Suspender membresía') : tx('Cancelar membresía')} onClose={() => setModalMotivo(null)}>
          <form onSubmit={handleMotivoSubmit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Motivo (obligatorio)')}</label>
              <textarea maxLength={300} className="input" rows={3} value={modalMotivo.motivo} onChange={(e) => setModalMotivo({ ...modalMotivo, motivo: e.target.value })} />
            </div>
            <button className={'w-full mt-2 ' + (modalMotivo.accion === 'cancelar' ? 'btn-danger' : 'btn-primary')}>
              {modalMotivo.accion === 'suspender' ? tx('Suspender') : tx('Cancelar membresía')}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
