// Photos copied from Conta Azul by SKU. The Conta Azul API sends no link for photos of products registered
// "Com variação", so these are kept in public/images/produtos/conta-azul and used only while the API gives none.
// shortcut: a photo changed in Conta Azul is not picked up here; copy it again when the team asks.
const folder = '/images/produtos/conta-azul/'
const counts = {
  LYCRA1: 3, JOHBRBLUSN1: 1, CAUSAO1: 2, CALASNEO1: 4, CAMIS1: 2, COLET32: 2, OCULOS4: 1, OCULOS2: 2,
}

export const ownPhotos = Object.fromEntries(Object.entries(counts).map(([sku, total]) =>
  [sku, Array.from({ length: total }, (_, index) => folder + sku.toLowerCase() + '-' + (index + 1) + '.webp')]))
