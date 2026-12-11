/**
 * Reduce una foto (p. ej. 12 MP del iPhone) a JPEG de máx. `max` px por lado antes de subirla.
 * Safari decodifica HEIC de forma nativa y respeta la orientación EXIF al dibujar en el canvas.
 */
export async function comprimirImagen(archivo: File, max = 1600, calidad = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(archivo)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se pudo leer la imagen. Prueba con una foto JPG o PNG.'))
      i.src = url
    })
    const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const ancho = Math.max(1, Math.round(img.naturalWidth * escala))
    const alto = Math.max(1, Math.round(img.naturalHeight * escala))
    const canvas = document.createElement('canvas')
    canvas.width = ancho
    canvas.height = alto
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Tu navegador no pudo procesar la imagen.')
    ctx.drawImage(img, 0, 0, ancho, alto)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la imagen.'))), 'image/jpeg', calidad),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
