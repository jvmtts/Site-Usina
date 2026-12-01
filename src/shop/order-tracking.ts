export const orderSteps = [
  { status: 'paid', label: 'Pagamento aprovado' },
  { status: 'preparing', label: 'Em separação' },
  { status: 'packed', label: 'Embalado' },
  { status: 'shipped', label: 'Postado' },
  { status: 'delivered', label: 'Entregue' },
] as const

export function correiosObjectCode(value: string | null | undefined) {
  const code = value?.replace(/[\s-]/g, '').toUpperCase()
  return code && /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code) ? code : null
}
