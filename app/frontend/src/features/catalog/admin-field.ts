/** id, invalid state and description wiring for a control that may carry help text and an error. */
export function controlProps(id: string, error: string | undefined, className: string, helpId?: string) {
  const describedBy = [helpId, error ? `${id}-err` : undefined].filter(Boolean).join(' ')
  return {
    id,
    className: error ? `${className} adm-invalid` : className,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }
}
