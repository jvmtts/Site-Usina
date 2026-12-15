// Which checkout step is open, done or waiting, and what the single button at the bottom asks for next.
export type StepState = 'locked' | 'upcoming' | 'current' | 'done'
export type NextAction = 'cep' | 'quoting' | 'shipping-error' | 'address' | 'dados' | 'coupon' | 'pay'

export type ProgressInput = {
  hasAddress: boolean
  postalCode: string
  quoting: boolean
  shippingError: boolean
  hasShipping: boolean
  // Digits only once valid (cleanCpf/cleanPhone); "typed" tells an empty field from a wrong one.
  cpfDigits: string
  cpfTyped: boolean
  phoneDigits: string
  phoneTyped: boolean
  couponCode: string | null
  couponSettled: boolean
  couponApplied: boolean
}

export type Progress = {
  entrega: StepState
  dados: StepState
  cupom: StepState
  pagar: StepState
  // Delivery and personal data complete: coupon and payment are revealed.
  ready: boolean
  // Buoy where the jet stops: 0 delivery, 1 personal data, 3 payment.
  jetStop: 0 | 1 | 2 | 3
  next: NextAction
  missing: string
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatMoney(cents: number) {
  return money.format(cents / 100).replace(/\s/g, ' ')
}

export function checkoutProgress(input: ProgressInput): Progress {
  const delivered = input.hasAddress && input.hasShipping
  const personal = Boolean(input.cpfDigits && input.phoneDigits)
  const ready = delivered && personal
  const missingData = [!input.cpfDigits && 'CPF', !input.phoneDigits && 'celular'].filter(Boolean).join(' e ')

  let next: NextAction
  let missing = ''
  if (!input.hasAddress && input.postalCode.length !== 8) {
    next = 'cep'
    missing = 'CEP de entrega'
  } else if (input.quoting) {
    next = 'quoting'
  } else if (input.shippingError) {
    next = 'shipping-error'
    missing = 'frete'
  } else if (!input.hasAddress) {
    next = 'address'
    missing = 'cadastrar o endereço'
  } else if (!input.hasShipping) {
    next = 'quoting'
  } else if (!personal) {
    next = 'dados'
    missing = missingData
  } else if (input.couponCode && !input.couponSettled) {
    next = 'coupon'
  } else {
    next = 'pay'
  }

  return {
    entrega: delivered ? 'done' : 'current',
    dados: !input.hasAddress ? 'locked' : personal ? 'done' : 'current',
    cupom: input.couponApplied ? 'done' : 'upcoming',
    pagar: ready ? 'current' : 'upcoming',
    ready,
    jetStop: !delivered ? 0 : !personal ? 1 : 3,
    next,
    missing,
  }
}

const labels: Record<Exclude<NextAction, 'pay'>, string> = {
  cep: 'Informar CEP',
  quoting: 'Calculando o frete',
  'shipping-error': 'Consultar o frete de novo',
  address: 'Cadastrar endereço',
  dados: 'Preencher seus dados',
  coupon: 'Conferindo o cupom',
}

export function actionLabel(next: NextAction, { totalCents, needsReview, free }: { totalCents: number; needsReview: boolean; free: boolean }) {
  if (next !== 'pay') return labels[next]
  if (needsReview) return 'Enviar pedido para análise'
  if (free) return 'Confirmar pedido'
  return 'Pagar ' + formatMoney(totalCents)
}

// The address the account gained with the last save: the one whose id was not there before.
export function newAddressId(before: string[], after: { id: string }[]) {
  return after.find(address => !before.includes(address.id))?.id
}
