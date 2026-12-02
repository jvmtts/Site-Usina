export async function saveErpThumbnail(image: string | undefined) {
  if (!image?.startsWith('/api/catalogo-imagem?id=')) return image
  try {
    const response = await fetch(image, { signal: AbortSignal.timeout(2200) })
    if (!response.ok) return image
    const bitmap = await createImageBitmap(await response.blob(), { resizeWidth: 48, resizeQuality: 'medium' })
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 48 / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) return image
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const thumbnail = canvas.toDataURL('image/webp', 0.46)
      return thumbnail.startsWith('data:image/webp;base64,UklGR') && thumbnail.length <= 1200 ? thumbnail : image
    } finally {
      bitmap.close()
    }
  } catch {
    return image
  }
}
