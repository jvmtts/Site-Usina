import type { Produto } from '../data/produtos'
export type SavedCartItem = { name: string; variant?: string; image?: string }
export function validCartSnapshot(value: unknown): SavedCartItem | undefined
export function resolveCartItem(products: Produto[], productId: string, optionId: string | null): {
  product?: Produto; option?: NonNullable<Produto['opcoesEstoque']>[number];
  inStock: boolean; cents: number | null; availableQuantity?: number;
}
