import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import * as cortesCajaApi from '../api/cortesCaja';
import * as cajasApi from '../api/cajasRegistradoras';
import * as faltantesApi from '../api/faltantes';
import * as reembolsosApi from '../api/reembolsos';
import MiCajaTab from './cortescaja/MiCajaTab.jsx';
import CajasTab from './cortescaja/CajasTab.jsx';
import HistorialTab from './cortescaja/HistorialTab.jsx';
import FaltantesTab from './cortescaja/FaltantesTab.jsx';
import ReembolsosTab from './cortescaja/ReembolsosTab.jsx';
import ConfiguracionTab from './cortescaja/ConfiguracionTab.jsx';

// Cortes de caja, homologado con DemoPV (pages/CashCuts): cajas fisicas por sucursal, entrega
// del efectivo entre turnos, arqueo al cerrar (incluye pagos de membresia en efectivo),
// movimientos de efectivo del turno, cierre forzado y automatico, resolucion de diferencias,
// faltantes, reembolsos y corte de fin de dia con reporte por correo. Las pestañas de
// administracion solo las ven Encargado/Dueño/SUPER_ADMIN, con un contador cuando hay algo pendiente.
export default function CortesCaja() {
  const { isSuperAdmin, isEncargadoOSuperior } = useAuth();
  const esAdmin = isSuperAdmin || isEncargadoOSuperior;
  const [tab, setTab] = useState('mia');
  const [version, setVersion] = useState(0); // fuerza recargar las otras pestañas tras un cambio
  const [pendientes, setPendientes] = useState({ entregas: 0, arqueos: 0, faltantes: 0, reembolsos: 0 });

  function cargarPendientes() {
    if (!esAdmin) return;
    const num = (p, campo) => p.then(({ data }) => setPendientes((x) => ({ ...x, [campo]: Number(data.data ?? 0) }))).catch(() => {});
    num(cajasApi.contarEntregasSinResolver(), 'entregas');
    num(cortesCajaApi.contarArqueosSinResolver(), 'arqueos');
    num(faltantesApi.totalFaltantesPendiente(), 'faltantes');
    num(reembolsosApi.totalReembolsosPendiente(), 'reembolsos');
  }
  useEffect(() => { cargarPendientes(); }, [esAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  function cambio() {
    setVersion((v) => v + 1);
    cargarPendientes();
  }

  const tabs = [
    { key: 'mia', label: 'Mi caja' },
    ...(esAdmin ? [{ key: 'cajas', label: 'Cajas', badge: pendientes.entregas || null }] : []),
    { key: 'historial', label: 'Historial', badge: esAdmin ? pendientes.arqueos || null : null },
    ...(esAdmin ? [
      { key: 'faltantes', label: 'Faltantes', badge: pendientes.faltantes > 0 ? '•' : null },
      { key: 'reembolsos', label: 'Reembolsos', badge: pendientes.reembolsos > 0 ? '•' : null },
      { key: 'config', label: 'Configuración' },
    ] : []),
  ];

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-800 mb-4">Cortes de caja</h1>
      <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-gray-200 mb-4 text-sm">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={'pb-2 flex items-center gap-1.5 ' + (tab === t.key ? 'border-b-2 border-brand-600 text-brand-700 font-medium' : 'text-gray-500')}>
            {t.label}
            {t.badge != null && <span className="min-w-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] leading-[18px] text-center">{t.badge}</span>}
          </button>
        ))}
      </div>
      {/* Mi caja se recarga sola (sin key por version: perderia el aviso de "corte cerrado"). */}
      {tab === 'mia' && <MiCajaTab onCambio={cambio} />}
      {tab === 'cajas' && esAdmin && <CajasTab key={`cajas-${version}`} onCambio={cambio} />}
      {tab === 'historial' && <HistorialTab key={`hist-${version}`} onCambio={cambio} />}
      {tab === 'faltantes' && esAdmin && <FaltantesTab onCambio={cambio} />}
      {tab === 'reembolsos' && esAdmin && <ReembolsosTab onCambio={cambio} />}
      {tab === 'config' && esAdmin && <ConfiguracionTab />}
    </div>
  );
}
