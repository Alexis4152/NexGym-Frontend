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

const ESTADO_COLOR = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  ACTIVA: 'bg-emerald-100 text-emerald-700',
  SUSPENDIDA: 'bg-orange-100 text-orange-700',
  VENCIDA: 'bg-red-100 text-red-700',
  CANCELADA: 'bg-gray-100 text-gray-600',
};
const INDICADOR_LABEL = {
  PROXIMA_A_VENCER: 'Próxima a vencer',
  SALDO_PENDIENTE: 'Saldo pendiente',
  PAGO_VENCIDO: 'Pago vencido',
  CLASES_POR_AGOTARSE: 'Clases por agotarse',
  AGOTADA: 'Agotada',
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
    }).catch((err) => setError(err.response?.data?.message || 'No se pudieron cargar las membresías'));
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
      ? '¿Cancelar este pago a crédito? Se quitará de su deuda y la membresía quedará con ese saldo pendiente.'
      : '¿Cancelar este pago? Se anulará su movimiento en Caja.', { danger: true });
    if (!ok) return;
    const motivo = window.prompt('Motivo de la cancelación del pago:');
    if (!motivo) return;
    try {
      await membresiasApi.cancelarPagoMembresia(seleccionada.id, pagoId, motivo);
      notify('Pago cancelado', 'success');
      cargarMembresias();
      cargarPagos(seleccionada.id);
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo cancelar el pago', 'error');
    }
  }

  function handleRenovada(nueva) {
    setModalRenovar(false);
    setSeleccionada(nueva);
    cargarMembresias();
  }

  async function handleReanudar() {
    if (!(await confirmarAccion(confirmDialog, '¿Reanudar esta membresía?', { title: 'Confirmar reanudación', confirmLabel: 'Sí, reanudar' }))) return;
    try {
      await membresiasApi.reanudarMembresia(seleccionada.id);
      notify('Membresía reanudada', 'success');
      cargarMembresias();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo reanudar', 'error');
    }
  }

  async function handleMotivoSubmit(e) {
    e.preventDefault();
    const { accion, motivo } = modalMotivo;
    if (!motivo.trim()) {
      notify('El motivo es obligatorio', 'error');
      return;
    }
    if (!(await confirmarAccion(confirmDialog,
      accion === 'suspender' ? '¿Suspender esta membresía?' : '¿Cancelar esta membresía? Esta acción no se puede deshacer.',
      { title: accion === 'suspender' ? 'Confirmar suspensión' : 'Confirmar cancelación',
        confirmLabel: accion === 'suspender' ? 'Sí, suspender' : 'Sí, cancelar', danger: true }))) return;
    try {
      if (accion === 'suspender') {
        await membresiasApi.suspenderMembresia(seleccionada.id, motivo);
        notify('Membresía suspendida', 'success');
      } else {
        await membresiasApi.cancelarMembresia(seleccionada.id, motivo);
        notify('Membresía cancelada', 'success');
      }
      setModalMotivo(null);
      cargarMembresias();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo completar la acción', 'error');
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!membresias) return <p className="text-gray-400">Cargando...</p>;

  const actual = membresias[0];
  const esActual = seleccionada?.id === actual?.id;
  // Una que ya paso solo se consulta (y se puede cobrar si quedo a deber).
  const soloConsulta = !esActual && seleccionada?.estado === 'VENCIDA';

  return (
    <div>
      <Link to="/membresias" className="text-sm text-brand-600 hover:underline">
        ← Volver a membresías
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3 mb-4">
        <h1 className="text-xl font-bold text-gray-800">Membresías de {actual?.alumnoNombre || 'este alumno'}</h1>
        {hasSection('ALUMNOS') && <Link to={`/alumnos/${id}`} className="btn-secondary text-sm">Ver datos del alumno</Link>}
      </div>

      {seleccionada && (
        <div className="card mb-6">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="font-semibold text-gray-800">
              {esActual ? (['ACTIVA', 'SUSPENDIDA', 'PENDIENTE'].includes(seleccionada.estado) ? 'Membresía actual' : 'Última membresía') : 'Membresía del historial'}
              {!esActual && (
                <button type="button" className="ml-3 text-xs font-normal text-brand-600 hover:underline" onClick={() => setSeleccionada(actual)}>Ver la actual</button>
              )}
            </h2>
            <div className="flex gap-2 flex-wrap">
              {seleccionada.estado !== 'CANCELADA' && (
                <button className="btn-secondary text-sm" disabled={Number(seleccionada.saldo) <= 0}
                  title={Number(seleccionada.saldo) <= 0 ? 'Esta membresía ya está pagada' : undefined} onClick={() => setModalPago(true)}>Registrar pago</button>
              )}
              {seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
                <button className="btn-secondary text-sm" disabled={!!seleccionada.motivoNoRenovable} title={seleccionada.motivoNoRenovable || undefined}
                  onClick={() => setModalRenovar(true)}>Renovar</button>
              )}
              {seleccionada.estado === 'SUSPENDIDA' ? (
                <button className="btn-secondary text-sm" onClick={handleReanudar}>Reanudar</button>
              ) : seleccionada.estado !== 'CANCELADA' && seleccionada.estado !== 'VENCIDA' ? (
                <button className="btn-secondary text-sm" onClick={() => setModalMotivo({ accion: 'suspender', motivo: '' })}>Suspender</button>
              ) : null}
              {seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
                <button className="btn-danger text-sm" onClick={() => setModalMotivo({ accion: 'cancelar', motivo: '' })}>
                  Cancelar membresía
                </button>
              )}
            </div>
          </div>

          {seleccionada.motivoNoRenovable && seleccionada.estado !== 'CANCELADA' && !soloConsulta && (
            <p className="text-xs text-gray-500 -mt-1 mb-3 text-right">Renovar: {seleccionada.motivoNoRenovable}</p>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-400 text-xs">Plan</p>
              <p className="font-medium text-gray-800">{seleccionada.planNombre}</p>
              <p className="text-gray-500 text-xs">{seleccionada.disciplinaNombres?.join(', ') || 'Todas las disciplinas'}</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs">Vigencia</p>
              <p className="text-gray-700">{seleccionada.fechaInicio} — {seleccionada.fechaFin || 'sin fecha (por clases)'}</p>
              <span className={'inline-block mt-1 px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[seleccionada.estado]}>{seleccionada.estado}</span>
            </div>
            <div>
              <p className="text-gray-400 text-xs">Precio contratado</p>
              <p className="text-gray-700">${Number(seleccionada.precioFinal).toFixed(2)} {seleccionada.descuento > 0 && (
                <span className="text-xs text-gray-400">(desc. ${Number(seleccionada.descuento).toFixed(2)})</span>
              )}</p>
              <p className="text-gray-500 text-xs">Pagado: ${Number(seleccionada.totalPagado).toFixed(2)} · Saldo: ${Number(seleccionada.saldo).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-gray-400 text-xs">Clases</p>
              <p className="text-gray-700">
                {seleccionada.numeroClasesContratadas != null
                  ? `${seleccionada.clasesRestantes} restantes de ${seleccionada.numeroClasesContratadas}`
                  : 'No aplica'}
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
              {seleccionada.renovada && <span className="px-2 py-0.5 rounded-full text-xs bg-brand-50 text-brand-700">Renovada ✓</span>}
            </div>
          )}
          {seleccionada.suspendidaMotivo && seleccionada.estado === 'SUSPENDIDA' && (
            <p className="text-xs text-orange-700 mt-2">Motivo de suspensión: {seleccionada.suspendidaMotivo}</p>
          )}
          {seleccionada.canceladaMotivo && (
            <p className="text-xs text-gray-500 mt-2">Motivo de cancelación: {seleccionada.canceladaMotivo}</p>
          )}
        </div>
      )}

      <div className="card mb-6 overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-800">Historial de membresías</h2>
        </div>
        {membresias.length === 0 ? (
          <p className="text-sm text-gray-400">Este alumno aun no tiene membresias registradas.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2">Plan</th>
                <th>Disciplinas</th>
                <th>Vigencia</th>
                <th>Total</th>
                <th>Saldo</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {membresias.map((m) => (
                <tr key={m.id} className={'border-b border-gray-50 cursor-pointer ' + (seleccionada?.id === m.id ? 'bg-brand-50/50' : '')}
                    onClick={() => setSeleccionada(m)}>
                  <td className="py-2 text-gray-800">
                    {m.planNombre}
                    {m.id === actual.id && m.estado === 'ACTIVA' && <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-600 text-white">Actual</span>}
                  </td>
                  <td className="text-gray-500 text-xs">{m.disciplinaNombres?.join(', ') || '-'}</td>
                  <td className="text-gray-600">{m.fechaInicio} — {m.fechaFin || 'sin fecha'}</td>
                  <td className="text-gray-600">${Number(m.precioFinal).toFixed(2)}</td>
                  <td className="text-gray-600">${Number(m.saldo).toFixed(2)}</td>
                  <td>
                    <span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[m.estado]}>{m.estado}</span>
                    {m.renovada && <span className="ml-1 text-[10px] text-brand-600">renovada</span>}
                  </td>
                  <td className="text-right">
                    <IconButton icon={DollarIcon} label="Ver pagos" variant="primary" onClick={(e) => { e.stopPropagation(); verPagos(m); }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {seleccionada && (
        <div className="card" ref={pagosRef}>
          <h2 className="font-semibold text-gray-800 mb-3">Historial de pagos — {seleccionada.planNombre}</h2>
          {pagos.length === 0 ? (
            <p className="text-sm text-gray-400">Aun no hay pagos registrados para esta membresía.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-100">
                  <th className="py-2">Fecha</th>
                  <th>Monto</th>
                  <th>Método</th>
                  <th>Registrado por</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-b border-gray-50">
                    <td className="py-2 text-gray-600">{p.fecha}</td>
                    <td className="text-gray-800">${Number(p.monto).toFixed(2)}</td>
                    <td className="text-gray-600">{p.metodoPago === 'CREDITO' ? 'A CRÉDITO (en su cuenta)' : p.metodoPago}</td>
                    <td className="text-gray-600">{p.registradoPorNombre || '-'}</td>
                    <td>
                      <span className={'px-2 py-0.5 rounded-full text-xs ' + (p.estado === 'VALIDO' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500 line-through')}>
                        {p.estado}
                      </span>
                    </td>
                    <td className="text-right">
                      {p.estado === 'VALIDO' && (
                        <IconButton icon={XCircleIcon} label="Cancelar pago" variant="danger" onClick={() => handleCancelarPago(p.id)} />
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
        <Modal title="Registrar pago" onClose={handlePagoRegistrado}>
          <RegistrarPagoForm membresia={seleccionada} onSuccess={handlePagoRegistrado} />
        </Modal>
      )}

      {modalRenovar && seleccionada && (
        <Modal title="Renovar membresía" onClose={() => { setModalRenovar(false); cargarMembresias(); }}>
          <RenovarMembresiaForm membresia={seleccionada} onSuccess={handleRenovada} onCancel={() => setModalRenovar(false)} />
        </Modal>
      )}

      {modalMotivo && (
        <Modal title={modalMotivo.accion === 'suspender' ? 'Suspender membresía' : 'Cancelar membresía'} onClose={() => setModalMotivo(null)}>
          <form onSubmit={handleMotivoSubmit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Motivo (obligatorio)</label>
              <textarea maxLength={300} className="input" rows={3} value={modalMotivo.motivo} onChange={(e) => setModalMotivo({ ...modalMotivo, motivo: e.target.value })} />
            </div>
            <button className={'w-full mt-2 ' + (modalMotivo.accion === 'cancelar' ? 'btn-danger' : 'btn-primary')}>
              {modalMotivo.accion === 'suspender' ? 'Suspender' : 'Cancelar membresía'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
