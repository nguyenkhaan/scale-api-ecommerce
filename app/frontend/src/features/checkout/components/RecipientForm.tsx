import { FormField } from '@/components/common'

import type { RecipientErrors, RecipientInput } from '../checkout.type'

type Props = {
  value: RecipientInput
  errors: RecipientErrors
  disabled: boolean
  onChange: (field: keyof RecipientInput, value: string) => void
}

const inputClass = 'input h-11 w-full aria-[invalid=true]:border-[var(--danger)] disabled:bg-[var(--surface-2)]'

export function RecipientForm({ value, errors, disabled, onChange }: Props) {
  return (
    <div className="space-y-4" aria-label="Thông tin người nhận">
      <FormField id="checkout-recipient-name" label="Họ tên" errorMessages={errors.name ? [errors.name] : []}>
        {(control) => <input {...control} disabled={disabled} value={value.name} onChange={(event) => onChange('name', event.target.value)} className={inputClass} />}
      </FormField>
      <FormField id="checkout-recipient-phone" label="Số điện thoại" errorMessages={errors.phone ? [errors.phone] : []}>
        {(control) => <input {...control} disabled={disabled} inputMode="tel" value={value.phone} onChange={(event) => onChange('phone', event.target.value)} className={inputClass} />}
      </FormField>
      <FormField id="checkout-recipient-address" label="Địa chỉ" errorMessages={errors.address ? [errors.address] : []}>
        {(control) => <textarea {...control} disabled={disabled} rows={3} value={value.address} onChange={(event) => onChange('address', event.target.value)} className={`${inputClass} h-auto resize-y py-2`} />}
      </FormField>
    </div>
  )
}
