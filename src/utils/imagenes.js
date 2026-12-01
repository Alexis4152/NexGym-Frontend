// Reduce una foto antes de subirla. Las fotos de celular (sobre todo iPhone) pesan 2–5 MB
// y miden ~4000 px, mucho más de lo que se muestra en el inventario o la tienda pública —
// y un cuerpo así de grande puede rebotar en el proxy antes de llegar al backend. Aquí se
// redimensiona a MAX_SIDE px por el lado largo y se recomprime: JPEG/WEBP/HEIC salen como
// JPEG, PNG se queda PNG para no perder la transparencia. De paso se descartan los
// metadatos EXIF (ubicación GPS, modelo del teléfono), que el canvas no conserva.

export const MAX_SIDE = 1600
const JPEG_QUALITY = 0.8

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')) }
    img.src = url
  })
}

/**
 * Redimensiona y recomprime una imagen en el navegador.
 *
 * @param {File} file Imagen elegida por el usuario.
 * @returns {Promise<File>} La imagen reducida, o la original si no se pudo procesar (formato
 *          que el navegador no decodifica) o si la versión reducida no pesa menos — en ese
 *          caso el backend sigue validando tipo y tamaño como siempre.
 */
export async function resizeImage(file) {
  let img
  try {
    img = await loadImage(file)
  } catch {
    return file
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.round(img.naturalWidth * scale)
  const height = Math.round(img.naturalHeight * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(img, 0, 0, width, height)

  const isPng = file.type === 'image/png'
  const type = isPng ? 'image/png' : 'image/jpeg'
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, isPng ? undefined : JPEG_QUALITY))
  if (!blob || (scale === 1 && blob.size >= file.size)) return file

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'foto'
  return new File([blob], `${baseName}.${isPng ? 'png' : 'jpg'}`, { type, lastModified: Date.now() })
}

// ---- NexGym: limites y mensajes comunes para subir fotos (homologado con DemoPV#Inventory)

/** Mismo tope que el backend (FileStorageService / ImagenArticuloService): 5 MB. */
export const MAX_IMAGE_MB = 5;
export const TIPOS_IMAGEN = 'image/png,image/jpeg,image/webp';

/**
 * Reduce la foto y valida que no pase del tope. Devuelve el archivo listo para subir, o
 * lanza Error con un mensaje para el usuario.
 */
export async function prepararImagen(original) {
  const file = await resizeImage(original);
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    throw new Error(`La imagen pesa demasiado — el máximo permitido es ${MAX_IMAGE_MB} MB`);
  }
  return file;
}

/** Mensaje de error al subir. Un 413 lo contesta el proxy (no el backend) cuando el archivo es enorme. */
export function errorSubirImagen(err, porDefecto = 'No se pudo subir la imagen') {
  if (err?.response?.status === 413) return 'La imagen es demasiado pesada para el servidor';
  return err?.response?.data?.message || err?.message || porDefecto;
}
