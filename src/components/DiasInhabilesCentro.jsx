import { useEffect, useState } from 'react';
import * as centrosApi from '../api/centros';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

/**
 * Dias festivos o de cierre del centro. En esos dias no arranca una membresia, no se cuentan
 * faltas de horario fijo ni se mandan sus recordatorios. Se guardan al momento (no con el
 * formulario de configuracion).
 */
export default function DiasInhabilesCentro({ centroId }) {
  const [dias, setDias] = useState([]);
  const [nuevo, setNuevo] = useState({ fecha: '', descripcion: '' });
  const [guardando, setGuardando] = useState(false);
  const { notify, confirmDialog } = useNotify();

  useEffect(() => { if (centroId) cargar(); }, [centroId]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargar() {
    centrosApi.listDiasInhabiles(centroId).then(({ data }) => setDias(data.data));
  }

  async function agregar(e) {
    e.preventDefault();
    setGuardando(true);
    try {
      await centrosApi.agregarDiaInhabil(centroId, nuevo);
      notify('Día inhábil registrado', 'success');
      setNuevo({ fecha: '', descripcion: '' });
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar el día', 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(d) {
    if (!(await confirmarAccion(confirmDialog, `¿Quitar el ${d.fecha}${d.descripcion ? ` (${d.descripcion})` : ''} de los días inhábiles?`,
      { title: 'Quitar día inhábil', confirmLabel: 'Sí, quitar', danger: true }))) return;
    try {
      await centrosApi.eliminarDiaInhabil(centroId, d.id);
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo quitar el día', 'error');
    }
  }

  return (
    <div className="card max-w-xl mt-6">
      <h2 className="font-semibold text-gray-800 mb-1">Días inhábiles</h2>
      <p className="text-xs text-gray-400 mb-3">
        Festivos o días en que el centro no abre. No cuentan como día hábil para el inicio de una membresía, y en esos días
        no se registran faltas de horario fijo ni se mandan sus recordatorios.
      </p>
      <form onSubmit={agregar} className="flex flex-wrap gap-2 mb-3">
        <input type="date" className="input w-44" required value={nuevo.fecha}
          onChange={(e) => setNuevo((p) => ({ ...p, fecha: e.target.value }))} />
        <input className="input flex-1 min-w-[10rem]" maxLength={120} placeholder="Descripción (ej. Navidad)" value={nuevo.descripcion}
          onChange={(e) => setNuevo((p) => ({ ...p, descripcion: e.target.value }))} />
        <button type="submit" className="btn-primary" disabled={guardando || !nuevo.fecha}>Agregar</button>
      </form>
      {dias.length === 0 ? (
        <p className="text-sm text-gray-400">No hay días inhábiles registrados.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {dias.map((d) => (
            <li key={d.id} className="py-2 flex items-center justify-between text-sm">
              <span className="text-gray-700">{d.fecha}{d.descripcion && <span className="text-gray-500"> · {d.descripcion}</span>}</span>
              <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => eliminar(d)}>Quitar</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
