import { useState } from 'react';
import * as membresiasApi from '../api/membresias';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import AvisoSinCorte, { useCorteAbierto } from './AvisoSinCorte.jsx';
import CamposCobro, { calcularCobro } from './CamposCobro.jsx';
import MembresiaRegistradaPanel from './MembresiaRegistradaPanel.jsx';

/** Cobro del saldo (o un abono) de una membresia que ya existe. */
export default function RegistrarPagoForm({ membresia, onSuccess }) {
  const { notify, confirmDialog } = useNotify();
  const corte = useCorteAbierto();
  const [cobroForm, setCobroForm] = useState({ monto: '', metodoPago: 'EFECTIVO' });
  const [enviando, setEnviando] = useState(false);
  const [cobrado, setCobrado] = useState(null); // { cambio }
  const saldo = Math.max(0, Number(membresia.saldo));
  const cobro = calcularCobro(saldo, cobroForm.monto, cobroForm.metodoPago);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!corte) { notify('Debes abrir un corte de caja antes de registrar pagos', 'error'); return; }
    if (!(cobro.recibido > 0)) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (cobro.error) { notify(cobro.error, 'error'); return; }
    if (!(await confirmarAccion(confirmDialog,
      `¿Registrar un pago de $${cobro.aplicado.toFixed(2)} (${cobroForm.metodoPago}) a la membresía ${membresia.planNombre || ''}?` +
      (cobro.cambio > 0 ? ` Cambio a entregar: $${cobro.cambio.toFixed(2)}.` : ''),
      { title: 'Confirmar pago', confirmLabel: 'Sí, registrar' }))) return;
    setEnviando(true);
    try {
      // Se manda lo RECIBIDO: en efectivo el backend cobra hasta el saldo y guarda el cambio.
      await membresiasApi.registrarPagoMembresia(membresia.id, { monto: cobro.recibido, metodoPago: cobroForm.metodoPago });
      setCobrado({ cambio: cobro.cambio });
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar el pago', 'error');
    } finally {
      setEnviando(false);
    }
  }

  if (cobrado) {
    return <MembresiaRegistradaPanel titulo="Pago registrado" membresiaId={membresia.id} cambio={cobrado.cambio} onListo={onSuccess} />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {corte === null && <AvisoSinCorte accion="registrar pagos" />}
      <p className="text-sm text-gray-600">Saldo pendiente: <strong>${saldo.toFixed(2)}</strong></p>
      <CamposCobro total={saldo} {...cobroForm} onChange={setCobroForm} />
      <button className="btn-primary w-full mt-2" disabled={enviando || !corte || !!cobro.error || !(cobro.recibido > 0)}>
        {enviando ? 'Registrando...' : corte === null ? 'Abre un corte para cobrar' : 'Registrar pago'}
      </button>
    </form>
  );
}
