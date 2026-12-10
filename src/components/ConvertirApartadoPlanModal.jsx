import { useEffect, useState } from 'react';
import * as apartadosPlanApi from '../api/apartadosPlan';
import * as planesApi from '../api/membresiaPlanes';
import * as alumnosApi from '../api/alumnos';
import * as disciplinasApi from '../api/disciplinas';
import * as cortesCajaApi from '../api/cortesCaja';
import CamposCobro, { calcularCobro } from './CamposCobro.jsx';
import PanelCreditoPos, { errorCredito } from './PanelCreditoPos.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { describirPlan } from '../utils/planes.js';
import Modal from './Modal.jsx';
import InicioMembresiaSelector from './InicioMembresiaSelector.jsx';
import MembresiaRegistradaPanel from './MembresiaRegistradaPanel.jsx';
import CamposTelefonoAlumno, { erroresTelefonoAlumno, esMenor } from './CamposTelefonoAlumno.jsx';
import AvisoMembresiasVigentes, { useMembresiasVigentes } from './AvisoMembresiasVigentes.jsx';
import CampoDescuentoPlan, { errorDescuentoPlan } from './CampoDescuentoPlan.jsx';
import { tx } from '../i18n';
import AvisoSinCorte from './AvisoSinCorte.jsx';

const CREDITO_VACIO = { qr: '', alumnoId: null, cuenta: null, abono: '', metodoAbono: 'EFECTIVO', recibido: '' };
const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

// Convierte un apartado de plan de la tienda en linea en una membresia real: el staff liga
// el apartado a un alumno que ya existe (sugeridos por correo/telefono/nombre, o buscado a
// mano) o da de alta uno nuevo con los datos que dejo el cliente. El anticipo ya pagado
// queda como primer pago de la membresia (no se vuelve a cobrar); lo que falte se puede
// cobrar aqui mismo o despues como abono. Lo usan Apartados.jsx y Membresias.jsx.
export default function ConvertirApartadoPlanModal({ apartado, onClose, onConvertido }) {
  const { notify, confirmDialog } = useNotify();
  const [plan, setPlan] = useState(null);
  const [disciplinas, setDisciplinas] = useState([]);
  const [coincidencias, setCoincidencias] = useState(null); // null = cargando
  const [corteAbierto, setCorteAbierto] = useState(null);

  const [modo, setModo] = useState('existente'); // existente | nuevo
  const [alumnoSel, setAlumnoSel] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState([]);
  const [nuevo, setNuevo] = useState({
    nombre: apartado.clienteNombre,
    telefono: apartado.clienteTelefono ? `+52 ${String(apartado.clienteTelefono).replace(/\D/g, '').slice(-10)}` : '',
    email: apartado.clienteEmail || '',
    fechaNacimiento: '', menorDeEdad: false, tutorNombre: '', telefonoCompartido: false,
  });

  const [disciplinaIds, setDisciplinaIds] = useState([]);
  // Inicio de vigencia: automatico por clases de hoy (default) o una fecha futura elegida.
  const [inicio, setInicio] = useState({ modo: 'auto', fecha: '', sucursalId: '' });
  const [descuento, setDescuento] = useState('0');
  const [pagoAdicional, setPagoAdicional] = useState('');
  const [metodoPago, setMetodoPago] = useState('EFECTIVO');
  const [enviando, setEnviando] = useState(false);
  const [credito, setCredito] = useState(CREDITO_VACIO);
  const porTransferencia = apartado.metodoAnticipo === 'TRANSFERENCIA';
  const [comprobanteMostrado, setComprobanteMostrado] = useState(false);
  // Otro alumno (o alumno nuevo): lo capturado para el cobro a credito ya no vale.
  useEffect(() => {
    setCredito(CREDITO_VACIO);
    if (modo === 'nuevo') setMetodoPago((m) => (m === 'CREDITO' ? 'EFECTIVO' : m));
  }, [alumnoSel?.id, modo]);
  // Si el alumno existente ya tiene otra membresia vigente: aviso de horarios con casilla.
  const vigentes = useMembresiasVigentes(modo === 'existente' ? alumnoSel?.id : null, apartado.planId);
  const [aceptaAvisoCruce, setAceptaAvisoCruce] = useState(false);
  useEffect(() => { setAceptaAvisoCruce(false); }, [alumnoSel?.id, modo]);

  useEffect(() => {
    planesApi.listMembresiaPlanesActivos().then(({ data }) => setPlan(data.data.find((p) => p.id === apartado.planId) || null));
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
    cortesCajaApi.getCorteAbierto().then(({ data }) => setCorteAbierto(data.data)).catch(() => setCorteAbierto(null));
    apartadosPlanApi.alumnosCoincidentes(apartado.id)
      .then(({ data }) => {
        setCoincidencias(data.data);
        // Sin ninguna coincidencia lo mas probable es que sea alumno nuevo.
        if (data.data.length === 0) setModo('nuevo');
      })
      .catch(() => setCoincidencias([]));
  }, [apartado.id, apartado.planId]);

  useEffect(() => {
    if (!busqueda.trim()) { setResultados([]); return; }
    const t = setTimeout(() => {
      alumnosApi.listAlumnos(busqueda.trim(), 0, 8).then(({ data }) => setResultados(data.data.content));
    }, 250);
    return () => clearTimeout(t);
  }, [busqueda]);

  const precio = plan ? Number(plan.precio) : Number(apartado.precioPlan);
  const total = Math.max(0, precio - Number(descuento || 0));
  const anticipo = Number(apartado.montoAnticipo);
  const saldoTrasAnticipo = Math.max(0, total - anticipo);
  // Lo que entrega el cliente. En efectivo puede ser mas que el saldo: se abona solo hasta el
  // saldo y el resto es su cambio (el backend hace el mismo calculo). En tarjeta/transferencia
  // no hay cambio, asi que no puede pasar del saldo.
  const recibido = Number(pagoAdicional || 0);
  const aCredito = metodoPago === 'CREDITO';
  const deja = aCredito && credito.abono !== '' ? Number(credito.abono) : 0;
  const cobro = calcularCobro(saldoTrasAnticipo, pagoAdicional, metodoPago);
  const adicional = aCredito ? deja : cobro.aplicado;
  const cambio = aCredito
    ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Math.max(0, Number(credito.recibido || 0) - deja) : 0)
    : cobro.cambio;
  const saldoFinal = aCredito ? 0 : Math.max(0, saldoTrasAnticipo - adicional);
  // Despues de dar de alta: pantalla final con cambio, QR (alumno nuevo) y ticket.
  const [resultado, setResultado] = useState(null); // { apartado, alumnoNuevo, cambio }
  const requiereDisciplinas = plan && !plan.accesoCompleto && plan.disciplinaIds?.length > 0;
  const maxDisciplinas = plan?.maxDisciplinasSeleccionables || 1;

  function toggleDisciplina(id) {
    setDisciplinaIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      if (ids.length >= maxDisciplinas) return ids;
      return [...ids, id];
    });
  }

  function elegirAlumno(a) {
    setAlumnoSel(a);
    setBusqueda('');
    setResultados([]);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!plan) {
      notify(tx('El plan de este apartado ya no está activo; no se puede dar de alta la membresía'), 'error');
      return;
    }
    if (modo === 'existente' && !alumnoSel) {
      notify(tx('Selecciona el alumno o cambia a "Alumno nuevo"'), 'error');
      return;
    }
    if (modo === 'nuevo' && !nuevo.nombre.trim()) {
      notify(tx('El nombre del alumno es obligatorio'), 'error');
      return;
    }
    const faltan = modo === 'nuevo' ? Object.values(erroresTelefonoAlumno(nuevo)) : [];
    if (faltan.length) {
      notify(faltan[0], 'error');
      return;
    }
    if (vigentes.bloqueado) {
      notify(tx('El alumno ya tiene este plan vigente; para extenderlo usa Renovar'), 'error');
      return;
    }
    if (vigentes.requiereAviso && !aceptaAvisoCruce) {
      notify(tx('Explícale al alumno lo de los horarios y marca la casilla'), 'error');
      return;
    }
    if (requiereDisciplinas && disciplinaIds.length === 0) {
      notify(tx('Selecciona al menos una disciplina'), 'error');
      return;
    }
    if (adicional > 0 && !corteAbierto) {
      notify(tx('Para cobrar en mostrador necesitas un corte de caja abierto'), 'error');
      return;
    }
    const errorCobro = aCredito ? errorCredito(credito, saldoTrasAnticipo, !!corteAbierto) : cobro.error;
    if (errorCobro) {
      notify(errorCobro, 'error');
      return;
    }
    if (porTransferencia && !comprobanteMostrado) {
      notify(tx('Pide el comprobante de la transferencia y marca la casilla'), 'error');
      return;
    }
    const nombreAlumno = modo === 'existente' ? alumnoSel.nombre : nuevo.nombre.trim();
    const ok = await confirmDialog(
      tx('¿Dar de alta "{0}" para {1}?', plan.nombre, nombreAlumno + (modo === 'nuevo' ? ' (' + tx('alumno nuevo') + ')' : '')) + ' ' +
      tx('El anticipo de {0} queda como primer pago', fmt(anticipo)) +
      (adicional > 0 ? ' ' + tx('y se cobran {0} ahora', fmt(adicional)) : '') +
      (aCredito ? '; ' + tx('{0} quedan a crédito', fmt(saldoTrasAnticipo - deja)) : '') +
      (cambio > 0 ? '; ' + tx('cambio a entregar: {0}', fmt(cambio)) : '') + '.',
    );
    if (!ok) return;

    setEnviando(true);
    try {
      const { data } = await apartadosPlanApi.convertirApartadoPlan(apartado.id, {
        alumnoId: modo === 'existente' ? alumnoSel.id : null,
        nuevoAlumno: modo === 'nuevo' ? {
          nombre: nuevo.nombre.trim(),
          telefono: nuevo.telefono || null,
          email: nuevo.email.trim() || null,
          fechaNacimiento: nuevo.fechaNacimiento || null,
          menorDeEdad: nuevo.menorDeEdad,
          tutorNombre: nuevo.menorDeEdad ? nuevo.tutorNombre.trim() : null,
          telefonoCompartido: nuevo.telefonoCompartido,
        } : null,
        disciplinaIds,
        // null = automatico (plan por clases: regla de clase disponible hoy).
        // 'hoy' / 'proximo' / 'fecha' mandan una fecha concreta (plan libre o fecha futura).
        fechaInicio: inicio.modo === 'auto' ? null : (inicio.fecha || null),
        sucursalPreferidaId: inicio.sucursalId || null,
        descuento: Number(descuento || 0),
        // Se manda lo RECIBIDO: en efectivo el backend abona hasta el saldo y guarda el cambio.
        montoPagoAdicional: aCredito
          ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) : null)
          : recibido > 0 ? recibido : null,
        metodoPago,
        comprobanteMostrado: porTransferencia ? comprobanteMostrado : null,
        creditoQr: aCredito && credito.qr ? credito.qr : null,
        creditoIdentificacionValidada: aCredito && !credito.qr ? true : null,
        creditoAbono: aCredito ? deja : null,
        creditoMetodoAbono: deja > 0 ? credito.metodoAbono : null,
        aceptaAvisoCruce: vigentes.requiereAviso ? aceptaAvisoCruce : null,
      });
      notify(tx('Membresía dada de alta para {0}', nombreAlumno), 'success');
      // Alumno nuevo: se recarga para tener su codigo QR e imprimirlo.
      let alumnoNuevo = null;
      if (modo === 'nuevo' && data.data.alumnoId) {
        try {
          alumnoNuevo = (await alumnosApi.getAlumno(data.data.alumnoId)).data.data;
        } catch {
          alumnoNuevo = null;
        }
      }
      setResultado({ apartado: data.data, alumnoNuevo, cambio });
    } catch (err) {
      const datos = err.response?.data?.data;
      const primerError = datos && typeof datos === 'object' && !Array.isArray(datos) ? Object.values(datos)[0] : null;
      notify(primerError || err.response?.data?.message || tx('No se pudo dar de alta la membresía'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) {
    const terminar = () => onConvertido(resultado.apartado);
    return (
      <Modal title={tx('Apartado #{0} — listo', apartado.id)} onClose={terminar}>
        <MembresiaRegistradaPanel
          membresiaId={resultado.apartado.membresiaId}
          alumnoNuevo={resultado.alumnoNuevo}
          cambio={resultado.cambio}
          onListo={terminar}
        />
      </Modal>
    );
  }

  return (
    <Modal title={tx('Dar de alta membresía — apartado #{0}', apartado.id)} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm">
          <p className="font-medium text-gray-800">{apartado.clienteNombre}</p>
          <p className="text-xs text-gray-500">{apartado.clienteTelefono} · {apartado.clienteEmail}</p>
          {apartado.avisoCruceAceptadoEn && (
            <p className="text-xs text-amber-700 mt-1">⚠️ {tx('Al apartar en línea aceptó el aviso: ya tenía otra membresía, debe validar que los horarios no se crucen.')}</p>
          )}
          <p className="text-xs text-gray-500 mt-1">
            {tx('Plan')} <strong>{apartado.planNombre}</strong> · {porTransferencia ? tx('anticipo pagado por transferencia') : tx('anticipo pagado con tarjeta')}: <strong>{fmt(anticipo)}</strong>
          </p>
          {plan && <p className="text-xs text-gray-400 mt-1">{describirPlan(plan)}</p>}
          {plan === null && coincidencias !== null && (
            <p className="text-xs text-red-600 mt-1">⚠️ {tx('Este plan ya no está activo: no se puede dar de alta la membresía. Cancela el apartado o reactiva el plan.')}</p>
          )}
        </div>

        {/* 1. Alumno */}
        <div>
          <div className="flex gap-4 border-b border-gray-200 mb-3 text-sm">
            <button type="button" onClick={() => setModo('existente')}
              className={'pb-2 ' + (modo === 'existente' ? 'border-b-2 border-brand-600 text-brand-700 font-medium' : 'text-gray-500')}>
              {tx('Alumno existente')}
            </button>
            <button type="button" onClick={() => setModo('nuevo')}
              className={'pb-2 ' + (modo === 'nuevo' ? 'border-b-2 border-brand-600 text-brand-700 font-medium' : 'text-gray-500')}>
              + {tx('Alumno nuevo')}
            </button>
          </div>

          {modo === 'existente' ? (
            <div className="space-y-2">
              {alumnoSel ? (
                <div className="flex items-center justify-between bg-brand-50 border border-brand-200 rounded-lg px-3 py-2 text-sm">
                  <span>
                    <span className="font-medium text-brand-800">{alumnoSel.nombre}</span>
                    <span className="text-xs text-brand-600 block">{[alumnoSel.telefono, alumnoSel.email].filter(Boolean).join(' · ')}</span>
                  </span>
                  <button type="button" className="btn-chip" onClick={() => setAlumnoSel(null)}>{tx('Cambiar')}</button>
                </div>
              ) : null}
              {alumnoSel ? (
                <AvisoMembresiasVigentes estado={vigentes} alumnoNombre={alumnoSel.nombre}
                  acepta={aceptaAvisoCruce} onAcepta={setAceptaAvisoCruce} />
              ) : (
                <>
                  {coincidencias === null ? (
                    <p className="text-xs text-gray-400">{tx('Buscando alumnos que coincidan...')}</p>
                  ) : coincidencias.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-gray-600 mb-1">{tx('Posibles coincidencias (mismo correo, teléfono o nombre):')}</p>
                      <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
                        {coincidencias.map((a) => (
                          <button type="button" key={a.id} onClick={() => elegirAlumno(a)}
                            className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50">
                            <span className="font-medium text-gray-800">{a.nombre}</span>
                            <span className="text-xs text-gray-500 block">{[a.telefono, a.email].filter(Boolean).join(' · ') || tx('Sin contacto')}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">{tx('Buscar otro alumno por nombre')}</label>
                    <input className="input" placeholder={'🔍 ' + tx('Nombre del alumno...')} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                    {resultados.length > 0 && (
                      <div className="border border-gray-200 rounded-lg mt-1 max-h-40 overflow-y-auto">
                        {resultados.map((a) => (
                          <button type="button" key={a.id} onClick={() => elegirAlumno(a)}
                            className="block w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50">
                            {a.nombre}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">{tx('Nombre completo')} *</label>
                <input maxLength={150} className="input" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <CamposTelefonoAlumno valor={nuevo} onChange={(c) => setNuevo((n) => ({ ...n, ...c }))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{tx('Correo')}</label>
                <input maxLength={150} className="input" type="email" value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{tx('Fecha de nacimiento')}</label>
                <input className="input" type="date" value={nuevo.fechaNacimiento} onChange={(e) => setNuevo({ ...nuevo, fechaNacimiento: e.target.value, ...(e.target.value ? { menorDeEdad: esMenor(e.target.value), ...(esMenor(e.target.value) ? {} : { tutorNombre: '', telefonoCompartido: false }) } : {}) })} />
              </div>
              <p className="sm:col-span-2 text-xs text-gray-400">{tx('Se precargaron los datos que dejó el cliente al apartar; corrígelos si hace falta. Al registrarlo se le envía su QR por correo.')}</p>
            </div>
          )}
        </div>

        {/* 2. Membresia */}
        {requiereDisciplinas && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">{tx('Disciplinas (máx. {0})', maxDisciplinas)}</label>
            <div className="flex flex-wrap gap-2">
              {disciplinas.filter((d) => plan.disciplinaIds.includes(d.id)).map((d) => (
                <button type="button" key={d.id} onClick={() => toggleDisciplina(d.id)}
                  className={'px-3 py-1 rounded-full text-xs border ' + (disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                  {d.icono} {d.nombre}
                </button>
              ))}
            </div>
          </div>
        )}

        <InicioMembresiaSelector
          planId={plan?.id}
          alumno={modo === 'existente' ? alumnoSel : null}
          disciplinaIds={disciplinaIds}
          value={inicio}
          onChange={setInicio}
        />
        <CampoDescuentoPlan plan={plan} value={descuento} onChange={setDescuento} />

        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          <div className="flex justify-between"><span>{tx('Total de la membresía')}</span><span>{fmt(total)}</span></div>
          <div className="flex justify-between text-emerald-700"><span>{tx('Anticipo ya pagado')} ({porTransferencia ? tx('transferencia') : tx('tarjeta')})</span><span>− {fmt(anticipo)}</span></div>
          {adicional > 0 && <div className="flex justify-between text-emerald-700"><span>{tx('Pago en mostrador')}</span><span>− {fmt(adicional)}</span></div>}
          {aCredito && <div className="flex justify-between text-amber-700"><span>{tx('A crédito (en su cuenta)')}</span><span>− {fmt(saldoTrasAnticipo - deja)}</span></div>}
          <div className="flex justify-between font-semibold border-t border-gray-200 pt-1"><span>{tx('Saldo pendiente')}</span><span>{fmt(saldoFinal)}</span></div>
        </div>

        <CamposCobro key={modo} total={saldoTrasAnticipo} monto={pagoAdicional} metodoPago={metodoPago} opcional conCredito={modo === 'existente'}
          creditoAlumnoAutorizado={modo === 'existente' && alumnoSel ? !!alumnoSel.creditoAutorizado : undefined}
          onChange={(v) => { if (v.metodoPago !== metodoPago) setCredito(CREDITO_VACIO); setPagoAdicional(v.monto); setMetodoPago(v.metodoPago); }}>
          {alumnoSel
            ? <PanelCreditoPos total={saldoTrasAnticipo} valor={credito} onChange={setCredito} corteAbierto={!!corteAbierto}
                alumnoFijo={{ id: alumnoSel.id, nombre: alumnoSel.nombre }} concepto={tx('membresía')} />
            : <p className="text-sm text-amber-700">{tx('Primero elige al alumno.')}</p>}
        </CamposCobro>
        {porTransferencia && (
          <label className="flex items-start gap-2 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 cursor-pointer">
            <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={comprobanteMostrado} onChange={(e) => setComprobanteMostrado(e.target.checked)} />
            <span>{tx('El cliente me mostró el comprobante de la transferencia de {0}', fmt(anticipo))}</span>
          </label>
        )}
        {adicional > 0 && !aCredito && !corteAbierto && (
          <AvisoSinCorte accion={tx('cobrar en mostrador')} nota={tx('Sin cobro adicional no hace falta.')} />
        )}
        {plan && !plan.permiteAbonos && saldoFinal > 0 && (
          <p className="text-xs text-amber-700">{tx('Este plan no permite abonos: el resto ({0}) tendrá que liquidarse en un solo pago.', fmt(saldoTrasAnticipo))}</p>
        )}

        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onClose}>{tx('Cancelar')}</button>
          <button className="btn-primary flex-1" disabled={enviando || !plan || vigentes.bloqueado || (porTransferencia && !comprobanteMostrado) || (aCredito && (!credito.cuenta || !!credito.cuenta.bloqueo)) || !!errorDescuentoPlan(plan, descuento) || (vigentes.requiereAviso && !aceptaAvisoCruce)}>
            {enviando ? tx('Dando de alta...') : tx('Dar de alta membresía')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
