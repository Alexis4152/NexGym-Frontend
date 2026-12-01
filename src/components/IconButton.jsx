const VARIANTS = {
  default: 'border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-700',
  primary: 'border-brand-200 text-brand-600 hover:bg-brand-50',
  success: 'border-emerald-200 text-emerald-600 hover:bg-emerald-50',
  danger: 'border-red-200 text-red-500 hover:bg-red-50',
  warning: 'border-amber-200 text-amber-600 hover:bg-amber-50',
};

/**
 * Boton de accion de fila -- solo icono, sin texto -- para las columnas de "Acciones" de las
 * tablas (homologado con DemoPV#IconButton). Reemplaza a los links de texto ("Editar",
 * "Desactivar", "Ver"...) para que las acciones se vean igual en todo el sistema.
 *
 * Sin texto visible, el nombre de la accion SOLO vive en `label` -- por eso es obligatorio:
 * alimenta el tooltip (title) y aria-label (lector de pantalla).
 */
export default function IconButton({ icon: Icon, label, onClick, variant = 'default', disabled = false, type = 'button' }) {
  return (
    <button
      type={type}
      className={`w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border transition-colors disabled:opacity-40 disabled:pointer-events-none ${VARIANTS[variant]}`}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}
