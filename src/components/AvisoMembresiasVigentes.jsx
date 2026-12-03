import { useEffect, useState } from 'react';
import * as membresiasApi from '../api/membresias';

const ESTADO = { ACTIVA: 'activa', PENDIENTE: 'por iniciar', SUSPENDIDA: 'suspendida' };

/**
 * Membresias vigentes (activa, por iniciar o suspendida) del alumno frente al plan que se va a
 * dar de alta. Misma regla que el backend (ReglaMembresiasDelAlumno):
 *  - mismoPlan: ya tiene ese plan vigente -> no se puede (para extenderlo esta Renovar).
 *  - otras: tiene otro plan vigente -> recepcion se lo menciona y marca la casilla.
 */
export function useMembresiasVigentes(alumnoId, planId) {
  const [vigentes, setVigentes] = useState([]);
  useEffect(() => {
    if (!alumnoId) { setVigentes([]); return; }
    membresiasApi.listMembresiasVigentesPorAlumno(alumnoId)
      .then(({ data }) => setVigentes(data.data || []))
      .catch(() => setVigentes([]));
  }, [alumnoId]);
  const mismoPlan = planId ? vigentes.find((m) => String(m.planId) === String(planId)) : null;
  const otras = vigentes.filter((m) => String(m.planId) !== String(planId));
  return { mismoPlan, otras, requiereAviso: !mismoPlan && otras.length > 0, bloqueado: !!mismoPlan };
}

/** Aviso para recepcion: bloqueo si es el mismo plan, o aviso de horarios con casilla obligatoria. */
export default function AvisoMembresiasVigentes({ estado, alumnoNombre, acepta, onAcepta, onRenovar }) {
  const { mismoPlan, otras } = estado;
  if (mismoPlan) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-800">
        {alumnoNombre || 'El alumno'} ya tiene una membresía {ESTADO[mismoPlan.estado] || 'vigente'} de este plan
        («{mismoPlan.planNombre}»). No se puede registrar dos veces; para extenderla usa <strong>Renovar</strong>.
        {onRenovar && mismoPlan.motivoNoRenovable && <p className="mt-2 font-medium">{mismoPlan.motivoNoRenovable}.</p>}
        {onRenovar && (
          <button type="button" className="btn-primary w-full mt-2" disabled={!!mismoPlan.motivoNoRenovable} onClick={() => onRenovar(mismoPlan)}>Renovar y cobrar</button>
        )}
      </div>
    );
  }
  if (otras.length === 0) return null;
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-2">
      <p className="text-sm text-amber-900">
        ⚠️ {alumnoNombre || 'El alumno'} ya tiene {otras.length === 1 ? 'la membresía' : 'las membresías'}{' '}
        {otras.map((m) => `«${m.planNombre}» (${ESTADO[m.estado] || m.estado})`).join(', ')}.
        Coméntale que valide que los horarios de las clases de ambas no se crucen, o que considere tomarlas en otra instalación.
      </p>
      <label className="flex items-start gap-2 text-sm text-amber-900 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={acepta} onChange={(e) => onAcepta(e.target.checked)} />
        Ya se lo expliqué al alumno y está de acuerdo
      </label>
    </div>
  );
}
