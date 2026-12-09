import { Truck } from 'lucide-react'
import { dispatchMessage } from './dispatchCutoff'
import './shop.css'

export default function DispatchNotice() {
  return (
    <p className="shop-dispatch">
      <Truck size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{dispatchMessage()}</span>
    </p>
  )
}
