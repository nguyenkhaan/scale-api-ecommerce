import { Icon } from '@/components/common/Icon'

/** Inline message under a control; its id is `<control id>-err` so the control can point to it. */
export function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null
  return <p className="adm-err" id={`${id}-err`}><Icon name="alert" /><span>{text}</span></p>
}
