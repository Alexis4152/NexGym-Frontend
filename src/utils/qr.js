import QRCode from 'qrcode';

/** Genera el QR de un alumno (su codigoQr) como data URL (PNG), lista para <img src>,
 * descargar o imprimir. Se genera en el cliente -- el backend solo guarda el token. */
export const generarQrDataUrl = (texto) => QRCode.toDataURL(texto, { width: 240, margin: 1 });

/**
 * Descarga el QR como PDF directo (sin abrir el dialogo de impresion del navegador).
 * Hoja A4 con el nombre arriba y el QR centrado; el archivo se llama "QR - <nombre>.pdf".
 */
export async function descargarQrPdf(qrDataUrl, nombre) {
  if (!qrDataUrl || typeof qrDataUrl !== 'string' || !qrDataUrl.startsWith('data:image')) {
    throw new Error('El código QR aún no está listo');
  }
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const ancho = doc.internal.pageSize.getWidth();
  doc.setFontSize(16);
  doc.text(String(nombre || ''), ancho / 2, 30, { align: 'center' });
  const lado = 90;
  doc.addImage(qrDataUrl, 'PNG', (ancho - lado) / 2, 45, lado, lado);
  doc.save(`QR - ${nombre || 'alumno'}.pdf`);
}
