import { handleMercadoPagoWebhook } from '../server/shop/checkout.mjs'

export default {
  fetch(request) {
    return handleMercadoPagoWebhook(request)
  },
}
