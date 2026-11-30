export type QuantityStepperProps = {
  value: number
  min: number
  max: number
  busy: boolean
  label: string
  onChange: (value: number) => void
}

export function QuantityStepper({ value, min, max, busy, label, onChange }: QuantityStepperProps) {
  return (
    <div role="group" aria-label={label} className="qty">
      <button type="button" aria-label={`Giảm ${label}`} disabled={busy || value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`Tăng ${label}`} disabled={busy || value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}
