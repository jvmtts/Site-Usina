// Orders placed on a business day until noon (Brasília time) ship the same day; later ones ship the next business day.
// Weekends and national holidays (plus Carnaval and Corpus Christi) are not business days.
// shortcut: state and city holidays are not listed; add them to fixedHolidays if the team stops shipping on them.
const cutoffHour = 12
const weekdayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
const fixedHolidays = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']
const day = 86_400_000

function brasiliaToday(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(now)
  const part = (type: string) => Number(parts.find(item => item.type === type)?.value)
  return { date: Date.UTC(part('year'), part('month') - 1, part('day')), hour: part('hour') }
}

// Easter Sunday (Gregorian computus): Carnaval, Good Friday and Corpus Christi move with it.
function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1)
}

function isBusinessDay(date: number) {
  const weekday = new Date(date).getUTCDay()
  if (weekday === 0 || weekday === 6) return false
  if (fixedHolidays.includes(new Date(date).toISOString().slice(5, 10))) return false
  const sunday = easter(new Date(date).getUTCFullYear())
  return ![-48, -47, -2, 60].some(offset => sunday + offset * day === date)
}

export function dispatchMessage(now = new Date()) {
  const { date, hour } = brasiliaToday(now)
  if (isBusinessDay(date) && hour < cutoffHour) return 'Compre até 12h e despachamos hoje.'
  let next = date + day
  while (!isBusinessDay(next)) next += day
  const when = next === date + day ? 'amanhã' : 'na ' + weekdayNames[new Date(next).getUTCDay()]
  return `Pedidos feitos agora são despachados ${when}. Até 12h em dias úteis, saem no mesmo dia.`
}
