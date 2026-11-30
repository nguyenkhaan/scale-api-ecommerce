import { useState } from 'react'

export const productPlaceholder = '/img/product-placeholder.svg'

type Props = {
  src?: string | null
  alt?: string
}

/** Product photo that falls back to a neutral placeholder when the URL is missing or fails to load. */
export function ProductImage({ src, alt = '' }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const usable = src && src !== failedSrc ? src : productPlaceholder
  return <img src={usable} alt={alt} loading="lazy" onError={() => src && setFailedSrc(src)} />
}
