// Orders placed on a weekday until noon (Brasília time) ship the same day; later ones ship the next weekday.
// shortcut: national holidays are not considered; add a holiday list if the team starts shipping around them.
const cutoffHour = 12
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function brasiliaClock(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(now)
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? ''
  return { day: weekdays.indexOf(part('weekday')), hour: Number(part('hour')) }
}

export function dispatchMessage(now = new Date()) {
  const { day, hour } = brasiliaClock(now)
  const weekday = day >= 1 && day <= 5
  if (weekday && hour < cutoffHour) return 'Compre até 12h e despachamos hoje.'
  if (day >= 1 && day <= 4) return 'Pedidos feitos agora são despachados amanhã. Até 12h, saem no mesmo dia.'
  return 'Pedidos feitos agora são despachados na segunda-feira. Até 12h em dias úteis, saem no mesmo dia.'
}
