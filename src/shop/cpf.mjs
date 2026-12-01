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
