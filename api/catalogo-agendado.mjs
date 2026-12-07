import { handleSchedule } from '@vercel/schedules'
import { catalogService } from '../server/catalog/service.mjs'
import { catalogSettings, storage } from '../server/catalog/settings.mjs'
import { produtos } from '../src/data/produtos-base.mjs'
import { reconcileAll } from '../server/shop/checkout.mjs'
import { sendQueuedEmails } from '../server/shop/email.mjs'

export const POST = handleSchedule(async () => {
  if (!['production', 'preview'].includes(process.env.VERCEL_ENV)) return
  // Payments first: short, and a failure here must not stop the stock sync.
  await reconcileAll().catch(error => console.error('Conferência de pagamentos falhou', String(error)))
  await sendQueuedEmails().catch(error => console.error('Envio de e-mails falhou', String(error)))
  const result = await catalogService(storage(), catalogSettings(), produtos).synchronize()
  if (result === 'disconnected' || result === 'wrong_company' || result === 'sync_failed') {
    throw new Error('Falha na coleta agendada do catálogo da Usina.')
  }
})
