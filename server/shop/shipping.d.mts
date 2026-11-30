import type { Produto } from '../../src/data/produtos.ts'

export function handleShipping(
  request: Request,
  env?: NodeJS.ProcessEnv,
  quote?: (postalCode: string, parcel: NonNullable<Produto['embalagem']>) =>
    Promise<{ service: string; amountCents: number; businessDays: number }[]>,
  loadCatalog?: () => Promise<{ products: Produto[] } | null>,
): Promise<Response>
