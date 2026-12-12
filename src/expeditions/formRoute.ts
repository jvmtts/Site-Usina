/** Assinatura visual de cada destino, a mesma de theme.signature. */
export type Signature = 'mar' | 'canion' | 'nautica' | 'serra' | 'trilha' | 'poeira'

/**
 * Rota das etapas do formulário, numa faixa de 1000 × 60 com as etapas em x = 0, 500 e 1000.
 * Cada destino desenha o caminho do seu jeito: onda, curva de nível, bordejo, trilha.
 */
export function routeY(sig: Signature, x: number): number {
  switch (sig) {
    case 'mar': return 30 + 9 * Math.sin(x / 62)
    case 'canion': return 30 + 6 * Math.sin(x / 90) + 3 * Math.sin(x / 27)
    // Bordejo: retas que mudam de bordo no meio entre duas etapas.
    case 'nautica': { const t = (x % 500) / 500; return 30 + (x < 500 ? -1 : 1) * 16 * (1 - Math.abs(2 * t - 1)) }
    case 'trilha': return 30 + 5 * Math.sin(x / 70) + 1.6 * Math.sin(x / 6)
    default: return 30 + 4 * Math.sin(x / 80) + 2 * Math.sin(x / 31)
  }
}

export function routePath(sig: Signature, dy = 0): string {
  let d = ''
  for (let x = 0; x <= 1000; x += 10) d += `${d ? 'L' : 'M'}${x} ${(routeY(sig, x) + dy).toFixed(1)}`
  return d
}
