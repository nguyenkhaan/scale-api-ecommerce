import { orderTabs, type OrderTabKey } from '../bill.logic'

type Props = {
  active: OrderTabKey
  onChange: (tab: OrderTabKey) => void
}

export function OrderStatusTabs({ active, onChange }: Props) {
  return (
    <nav aria-label="Lọc đơn hàng theo trạng thái" className="tabs ord-tabs">
      {orderTabs.map((tab) => (
        <button key={tab.key} type="button" className="tab" aria-pressed={tab.key === active} onClick={() => onChange(tab.key)}>
          {tab.label}
        </button>
      ))}
    </nav>
  )
}
