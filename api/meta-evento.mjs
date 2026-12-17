import { handleBrowserEvent } from '../server/meta.mjs'

export default {
  fetch(request) {
    return handleBrowserEvent(request)
  },
}
