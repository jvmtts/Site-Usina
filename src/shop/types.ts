import type { SavedCartItem } from './cart-availability.mjs'

export type Customer = { id: string; email: string }

export type CartLine = {
  productId: string
  optionId: string | null
  quantity: number
  snapshot?: SavedCartItem
}

export type AddressDraft = {
  id?: string
  label: string
  recipient: string
  postalCode: string
  street: string
  number: string
  complement: string
  district: string
  city: string
  state: string
  isDefault: boolean
}

export type Address = AddressDraft & { id: string }

export type Order = {
  id: string
  reference: string
  status: 'review' | 'pending' | 'paid' | 'preparing' | 'packed' | 'shipped' | 'delivered' | 'cancelled'
  createdAt: string
  total: number
  trackingCode?: string | null
  // Set when the team approved an order that was in review: the customer can pay it.
  approvedAt?: string | null
  couponCode?: string | null
  // Whole coupon discount (products and freight), in cents.
  discount?: number
}

export type ShopAccount = {
  enabled: boolean
  googleEnabled?: boolean
  canPay?: boolean
  cpf?: string | null
  phone?: string | null
  // Coupon kept with the account's cart (shop_cart_coupon).
  couponCode?: string | null
  user: Customer | null
  cart: CartLine[]
  favorites: string[]
  addresses: Address[]
  orders: Order[]
}
