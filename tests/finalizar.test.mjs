import assert from 'node:assert/strict'
import test from 'node:test'
import { actionLabel, checkoutProgress, newAddressId } from '../src/shop/finalizar/progress.ts'
import { cheapestOption } from '../src/shop/checkout.ts'
import { arrivalLabel, payDeadline } from '../src/shop/finalizar/dates.ts'
import { wakePath, wakeX } from '../src/shop/finalizar/wake.ts'
import { checkoutFromReview, isCheckoutReturn, returnPlace, safeDestination } from '../src/shop/destinations.ts'

const base = {
  hasAddress: true, postalCode: '02636000', quoting: false, shippingError: false, hasShipping: true,
  cpfDigits: '52998224725', cpfTyped: true, phoneDigits: '11964467000', phoneTyped: true,
  couponCode: null, couponSettled: true, couponApplied: false,
}

test('sem endereço, Dados fica travado e o próximo passo é o CEP', () => {
  const progress = checkoutProgress({ ...base, hasAddress: false, hasShipping: false, postalCode: '' })
  assert.equal(progress.dados, 'locked')
  assert.equal(progress.next, 'cep')
  assert.equal(progress.jetStop, 0)
  assert.equal(progress.ready, false)
})

test('CEP cotado sem endereço pede o cadastro', () => {
  const progress = checkoutProgress({ ...base, hasAddress: false })
  assert.equal(progress.next, 'address')
  assert.equal(progress.missing, 'cadastrar o endereço')
  assert.equal(progress.dados, 'locked')
  assert.equal(progress.entrega, 'current')
})

test('frete sendo calculado segura o botão em calculando', () => {
  assert.equal(checkoutProgress({ ...base, hasAddress: false, hasShipping: false, quoting: true }).next, 'quoting')
})

test('erro dos Correios não prende o botão em calculando', () => {
  const progress = checkoutProgress({ ...base, hasShipping: false, shippingError: true })
  assert.equal(progress.next, 'shipping-error')
  assert.equal(progress.entrega, 'current')
})

test('com endereço e frete, Dados vira atual e lista o que falta', () => {
  const progress = checkoutProgress({ ...base, cpfDigits: '', cpfTyped: false })
  assert.equal(progress.entrega, 'done')
  assert.equal(progress.dados, 'current')
  assert.equal(progress.next, 'dados')
  assert.equal(progress.missing, 'CPF')
  assert.equal(progress.jetStop, 1)
  assert.equal(checkoutProgress({ ...base, cpfDigits: '', phoneDigits: '' }).missing, 'CPF e celular')
})

test('tudo pronto revela cupom e pagamento e leva o jet ao pagamento', () => {
  const progress = checkoutProgress(base)
  assert.equal(progress.ready, true)
  assert.equal(progress.cupom, 'upcoming')
  assert.equal(progress.pagar, 'current')
  assert.equal(progress.jetStop, 3)
  assert.equal(progress.next, 'pay')
  assert.equal(progress.missing, '')
})

test('cupom salvo ainda em conferência segura o pagamento', () => {
  assert.equal(checkoutProgress({ ...base, couponCode: 'USINA10', couponSettled: false }).next, 'coupon')
  const applied = checkoutProgress({ ...base, couponCode: 'USINA10', couponApplied: true })
  assert.equal(applied.cupom, 'done')
  assert.equal(applied.next, 'pay')
})

test('rótulo da ação diz o próximo passo', () => {
  const plain = { totalCents: 80390, needsReview: false, free: false }
  assert.equal(actionLabel('pay', plain), 'Pagar R$ 803,90')
  assert.equal(actionLabel('pay', { ...plain, needsReview: true }), 'Enviar pedido para análise')
  assert.equal(actionLabel('pay', { ...plain, free: true }), 'Confirmar pedido')
  assert.equal(actionLabel('address', plain), 'Cadastrar endereço')
  assert.equal(actionLabel('cep', plain), 'Informar CEP')
  assert.equal(actionLabel('dados', plain), 'Preencher seus dados')
  assert.equal(actionLabel('quoting', plain), 'Calculando o frete')
  assert.equal(actionLabel('shipping-error', plain), 'Consultar o frete de novo')
  assert.equal(actionLabel('coupon', plain), 'Conferindo o cupom')
})

test('frete mais barato', () => {
  assert.equal(cheapestOption([
    { service: 'SEDEX', amountCents: 6090, businessDays: 2 },
    { service: 'PAC', amountCents: 5490, businessDays: 6 },
  ]).service, 'PAC')
  assert.equal(cheapestOption([]), undefined)
})

test('data de chegada conta os dias úteis a partir do despacho', () => {
  assert.equal(arrivalLabel(6, new Date('2026-12-15T13:00:00Z')), 'qua, 23/12')
  assert.equal(arrivalLabel(0, new Date('2026-12-15T13:00:00Z')), 'ter, 15/12')
})

test('pedido aprovado tem 2 dias para ser pago, no horário de Brasília', () => {
  assert.equal(payDeadline('2026-12-16T17:00:00Z'), 'sex, 18/12, às 14h')
  assert.equal(payDeadline('2026-12-16T17:30:00Z'), 'sex, 18/12, às 14h30')
})

test('volta do login e de Meus endereços aceita o fechamento, com ou sem item', () => {
  assert.equal(safeDestination('/finalizar'), '/finalizar')
  assert.equal(safeDestination('/finalizar?item=ca-1%2Fca-2'), '/finalizar?item=ca-1%2Fca-2')
  assert.equal(safeDestination('/finalizar?item=..%2Fx'), null)
  assert.equal(safeDestination('https://x.com'), null)
  assert.equal(safeDestination('/carrinho?etapa=revisao'), '/carrinho?etapa=revisao')
  assert.equal(safeDestination('/catalogo/produto/ca-1'), '/catalogo/produto/ca-1')
  assert.equal(safeDestination('/conta/enderecos'), '/conta/enderecos')
  assert.equal(isCheckoutReturn('/finalizar?item=a%2Fb'), true)
  assert.equal(isCheckoutReturn('/conta/pedidos'), false)
})

test('a revisão antiga leva ao fechamento com o mesmo item', () => {
  assert.equal(checkoutFromReview('?etapa=revisao'), '/finalizar')
  assert.equal(checkoutFromReview('?etapa=revisao&item=a%2Fb'), '/finalizar?item=a%2Fb')
  assert.equal(checkoutFromReview('?item=a%2Fb'), null)
})

test('endereço recém-salvo é o que não existia antes', () => {
  assert.equal(newAddressId(['a'], [{ id: 'a' }, { id: 'b' }]), 'b')
  assert.equal(newAddressId(['a'], [{ id: 'a' }]), undefined)
})

test('a linha do jet faz meia onda entre as boias, alternando o lado', () => {
  assert.equal(wakeX(0, [0, 100, 200], 20, 15), 20)
  assert.equal(wakeX(50, [0, 100, 200], 20, 15), 35)
  assert.equal(wakeX(150, [0, 100, 200], 20, 15), 5)
  const path = wakePath([0, 100, 200], 20, 15, -60)
  assert.match(path, /^M/)
  assert.match(path, / 200\.0$/)
})

test('o Voltar do fechamento leva à última página de compra e diz qual é', () => {
  assert.deepEqual(returnPlace('/catalogo/produto/ca-1?cor=Ice'), { to: '/catalogo/produto/ca-1?cor=Ice', label: 'Voltar ao produto' })
  assert.deepEqual(returnPlace('/catalogo'), { to: '/catalogo', label: 'Voltar ao catálogo' })
  assert.deepEqual(returnPlace('/expedicoes'), { to: '/expedicoes', label: 'Voltar ao site' })
  // Nothing saved, an outside address or a login page: the catalog.
  assert.deepEqual(returnPlace(null), { to: '/catalogo', label: 'Voltar ao catálogo' })
  assert.deepEqual(returnPlace('//exemplo.com'), { to: '/catalogo', label: 'Voltar ao catálogo' })
  assert.deepEqual(returnPlace('/conta/entrar?voltar=%2Ffinalizar'), { to: '/catalogo', label: 'Voltar ao catálogo' })
})
