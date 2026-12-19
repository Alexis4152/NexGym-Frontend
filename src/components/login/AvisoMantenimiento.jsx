import { piezasAvisoMantenimiento } from '../../utils/mensajesMantenimiento';

const RELOJ = 'M12 7v5l3 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z';

/**
 * Aviso de mantenimiento del Login en formato calendario (el mismo de DemoPV y RestoPOS), dentro
 * del pase de acceso.
 * - Programado: toma el color (`ink`) y el icono del tema del mes; con los temas apagados queda
 *   en el azul de NexoraSport, sin icono.
 * - En curso (solo lo ve el super admin con /login?admin): siempre en rojo, sin importar el mes.
 *
 * @param {{ ventana: { inicio: string, fin: string }, enCurso: boolean, theme: object }} props
 */
export default function AvisoMantenimiento({ ventana, enCurso, theme }) {
  const p = piezasAvisoMantenimiento(ventana.inicio, ventana.fin, enCurso);
  const color = enCurso ? '#b91c1c' : theme.ink;

  return (
    <div role="status" className="relative mb-5 flex w-full gap-3.5 overflow-hidden rounded-[14px] border border-gray-200 bg-white p-3 text-left shadow-sm">
      {!theme.plain && theme.icon && !enCurso && (
        <svg aria-hidden="true" width="92" height="92" viewBox="0 0 24 24" fill="none" stroke={theme.ink} strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute" style={{ right: -14, bottom: -18, opacity: 0.1 }}>
          <path d={theme.icon} />
        </svg>
      )}

      <div aria-hidden="true" className="flex w-[62px] flex-none flex-col overflow-hidden rounded-[10px] border border-slate-200 bg-slate-50 text-center">
        <div className="py-1 text-[10.5px] font-bold tracking-[.12em] text-white" style={{ background: enCurso ? '#dc2626' : color }}>{p.hojaArriba}</div>
        <div className="flex flex-1 flex-col justify-center py-1">
          <div className="text-[26px] font-bold leading-none text-slate-900">{p.diaNum}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold tracking-[.08em] text-slate-500">{p.diaSemana}</div>
        </div>
      </div>

      <div className="relative min-w-0 flex-1 px-0.5 py-px">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-[.14em]" style={{ color }}>
          {enCurso && <span className="login-live inline-block h-[7px] w-[7px] rounded-full bg-red-600" />}
          {p.antetitulo}
        </div>
        <div className="mt-0.5 text-[15px] font-bold text-slate-900">{p.titulo}</div>
        <div className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-700">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none"><path d={RELOJ} /></svg>
          <span>{p.horario}</span>
        </div>
        <p className="mt-1.5 text-xs leading-snug text-slate-500">{p.texto}</p>
      </div>
    </div>
  );
}
