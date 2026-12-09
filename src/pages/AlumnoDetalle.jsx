import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as alumnosApi from '../api/alumnos';
import * as membresiasApi from '../api/membresias';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import HorariosFijosAlumno from '../components/HorariosFijosAlumno.jsx';
import IconButton from '../components/IconButton.jsx';
import { PrinterIcon, RefreshIcon } from '../components/icons.jsx';
import { generarQrDataUrl, descargarQrPdf } from '../utils/qr.js';
import { tx } from '../i18n';

const ESTADO_COLOR = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  ACTIVA: 'bg-emerald-100 text-emerald-700',
  SUSPENDIDA: 'bg-orange-100 text-orange-700',
  VENCIDA: 'bg-red-100 text-red-700',
  CANCELADA: 'bg-gray-100 text-gray-600',
};

export default function AlumnoDetalle() {
  const { id } = useParams();
  const [alumno, setAlumno] = useState(null);
  const [membresia, setMembresia] = useState(null); // la actual (o la ultima que tuvo)
  const [qrImagen, setQrImagen] = useState(null);
  const [regenerandoQr, setRegenerandoQr] = useState(false);
  const { notify, confirmDialog } = useNotify();
  const { user, hasPermiso, hasSection } = useAuth();
  // Un instructor solo consulta los datos del alumno: sin editar ni gestionar membresias.
  const esInstructor = !!user?.esInstructor;
  const puedeEditar = !esInstructor && hasPermiso('ALUMNOS_EDITAR');
  const veMembresias = !esInstructor && hasSection('MEMBRESIAS');

  useEffect(() => {
    cargarAlumno();
    if (veMembresias) cargarMembresias();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (alumno?.codigoQr) generarQrDataUrl(alumno.codigoQr).then(setQrImagen).catch(() => setQrImagen(null));
    else setQrImagen(null);
  }, [alumno?.codigoQr]);

  function cargarAlumno() {
    alumnosApi.getAlumno(id).then(({ data }) => setAlumno(data.data));
  }

  function cargarMembresias() {
    // Llega ordenado: la primera es la que tiene actualmente.
    membresiasApi.listMembresiasPorAlumno(id, 0, 1).then(({ data }) => setMembresia(data.data.content[0] || null)).catch(() => setMembresia(null));
  }

  async function handleRegenerarQr() {
    const ok = await confirmDialog(tx('¿Regenerar el código QR? El anterior dejará de funcionar de inmediato.'), { danger: true });
    if (!ok) return;
    setRegenerandoQr(true);
    try {
      const { data } = await alumnosApi.regenerarQrAlumno(id);
      setAlumno(data.data);
      notify(tx('QR regenerado'), 'success');
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo regenerar el QR'), 'error');
    } finally {
      setRegenerandoQr(false);
    }
  }

  async function handleImprimirQr() {
    try {
      // Si el data URL todavia no esta listo (o el QR se acaba de regenerar), lo generamos al vuelo.
      const img = qrImagen || (alumno?.codigoQr ? await generarQrDataUrl(alumno.codigoQr) : null);
      if (!img) {
        notify(tx('Este alumno no tiene un código QR. Regenéralo primero.'), 'error');
        return;
      }
      await descargarQrPdf(img, alumno.nombre);
    } catch (err) {
      console.error('Error al generar el PDF del QR:', err);
      notify(err?.message ? `${tx('No se pudo generar el PDF')}: ${err.message}` : tx('No se pudo generar el PDF'), 'error');
    }
  }

  if (!alumno) return <p className="text-gray-400">{tx('Cargando...')}</p>;

  return (
    <div>
      <Link to="/alumnos" className="btn-chip-neutro">
        ← {tx('Volver a alumnos')}
      </Link>

      <div className="card mt-4 mb-6 flex flex-col sm:flex-row gap-4 sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">{alumno.nombre}</h1>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-1 text-sm text-gray-600 mt-3">
            <p>{alumno.menorDeEdad ? tx('Teléfono del padre o tutor') : tx('Teléfono')}: {alumno.telefono || '-'}</p>
            {alumno.menorDeEdad && <p>{tx('Menor de edad')} · {tx('Padre o tutor')}: {alumno.tutorNombre || '-'}</p>}
            <p>{tx('Correo')}: {alumno.email || '-'}</p>
            <p>{tx('Contacto de emergencia')}: {alumno.contactoEmergenciaNombre || '-'} {alumno.contactoEmergenciaTelefono ? `(${alumno.contactoEmergenciaTelefono})` : ''}</p>
            <p>{tx('Ingreso')}: {alumno.fechaIngreso}</p>
            <p>{tx('Disciplinas de interés')}: {alumno.disciplinaNombres?.join(', ') || '-'}</p>
          </div>
          {alumno.observaciones && <p className="text-sm text-gray-500 mt-3 italic">{alumno.observaciones}</p>}
        </div>

        {qrImagen && (
          <div className="text-center shrink-0 self-center sm:self-start">
            <img src={qrImagen} alt={tx('QR del alumno')} className="w-32 h-32 mx-auto border border-gray-200 rounded-lg" />
            <p className="text-xs text-gray-400 mt-1">{tx('QR de asistencia')}</p>
            <div className="flex gap-2 mt-2 justify-center">
              <IconButton icon={PrinterIcon} label={tx('Descargar PDF')} onClick={handleImprimirQr} />
              {puedeEditar && (
                <IconButton icon={RefreshIcon} label={tx('Regenerar')} variant="warning" disabled={regenerandoQr} onClick={handleRegenerarQr} />
              )}
            </div>
          </div>
        )}
      </div>

      {veMembresias && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm min-w-0">
            <h2 className="font-semibold text-gray-800 mb-1">{tx('Membresía')}</h2>
            {membresia ? (
              <p className="text-gray-600">
                <span className="font-medium text-gray-800">{membresia.planNombre}</span> · {membresia.fechaInicio} — {membresia.fechaFin || tx('sin fecha')}
                <span className={'ml-2 px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[membresia.estado]}>{tx(membresia.estado)}</span>
                {Number(membresia.saldo) > 0 && membresia.estado !== 'CANCELADA' && <span className="ml-2 text-red-700">{tx('Debe')} ${Number(membresia.saldo).toFixed(2)}</span>}
              </p>
            ) : <p className="text-gray-400">{tx('Aún no tiene membresías registradas.')}</p>}
          </div>
          {membresia && <Link to={`/membresias/alumno/${id}`} className="btn-primary text-sm">🎫 {tx('Historial de membresías')}</Link>}
        </div>
      )}

      <HorariosFijosAlumno alumnoId={id} alumnoNombre={alumno?.nombre} telefono={alumno?.telefono} puedeEditar={puedeEditar} />

    </div>
  );
}
