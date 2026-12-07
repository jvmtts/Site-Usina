// Returns the 11 CPF digits when the check digits are right, or null.
export function cleanCpf(value) {
  if (typeof value !== 'string') return null
  const digits = value.replace(/[\s.-]/g, '')
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return null
  for (const length of [9, 10]) {
    let sum = 0
    for (let index = 0; index < length; index++) sum += Number(digits[index]) * (length + 1 - index)
    if ((sum * 10) % 11 % 10 !== Number(digits[length])) return null
  }
  return digits
}

export function formatCpf(value) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 11)
  return digits.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2')
}

// Brazilian phone with area code: 10 digits (landline) or 11 starting with 9 after the area code (mobile).
export function cleanPhone(value) {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (!/^[1-9][1-9]\d{8}$/.test(digits) && !/^[1-9][1-9]9\d{8}$/.test(digits)) return null
  return digits
}

export function formatPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits.length ? '(' + digits : ''
  const local = digits.slice(2)
  const split = digits.length === 11 ? 5 : 4
  return '(' + digits.slice(0, 2) + ') ' + local.slice(0, split) + (local.length > split ? '-' + local.slice(split) : '')
}
