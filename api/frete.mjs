import { handleShipping } from '../server/shop/shipping.mjs'

export default {
  fetch(request) {
    return handleShipping(request)
  },
}
