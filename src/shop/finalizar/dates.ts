import { addBusinessDays, dispatchDay } from '../dispatchCutoff.ts'

// Same window as shop_checkout_housekeeping: an approved order is cancelled 2 days later without payment.
const payWindow = 2 * 86_400_000

function weekdayDate(date: Date, timeZone: string) {
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone }).format(date).replace('.', '')
  const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone }).format(date)
  return weekday + ', ' + dayMonth
}

// "qua, 23/12": delivery estimate when paid now, counting business days from the dispatch day.
export function arrivalLabel(businessDays: number, now = new Date()) {
  return weekdayDate(new Date(addBusinessDays(dispatchDay(now), businessDays)), 'UTC')
}

// "sex, 18/12, às 14h", in Brasília time.
export function payDeadline(approvedAt: string) {
  const deadline = new Date(Date.parse(approvedAt) + payWindow)
  const parts = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' })
    .formatToParts(deadline)
  const hour = Number(parts.find(part => part.type === 'hour')?.value)
  const minute = parts.find(part => part.type === 'minute')?.value ?? '00'
  return weekdayDate(deadline, 'America/Sao_Paulo') + ', às ' + hour + 'h' + (minute === '00' ? '' : minute)
}
