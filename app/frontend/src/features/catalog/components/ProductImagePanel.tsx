import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'

import { controlProps } from '../admin-field'
import { FieldError } from './AdminField'

type Props = { imageUrl: string; error?: string; onChange: (imageUrl: string) => void }

/** The product's main image: a preview tile and its URL (the catalog stores one image and no uploads). */
export function ProductImagePanel({ imageUrl, error, onChange }: Props) {
  const url = imageUrl.trim()
  return (
    <section className="panel" aria-labelledby="pf-img-title">
      <div className="panel-head adm-ph"><h2 className="panel-title" id="pf-img-title">Hình ảnh <span className="adm-count">{url ? 1 : 0}</span></h2></div>
      <div className="adm-pad">
        {url ? (
          <ul className="adm-gallery" aria-label="Ảnh sản phẩm">
            <li className="adm-gimg main">
              <ProductImage key={url} src={url} alt="Ảnh chính" />
              <span className="adm-gtag">Ảnh chính</span>
              <button className="adm-gdel" type="button" aria-label="Bỏ ảnh chính" onClick={() => onChange('')}><Icon name="close" /></button>
            </li>
          </ul>
        ) : (
          <div className="adm-gempty">
            <span aria-hidden="true"><Icon name="image" /></span>
            <p><b>Chưa có ảnh</b>Ảnh không bắt buộc; thẻ sản phẩm sẽ hiện ô xám.</p>
          </div>
        )}
        <div className="adm-field">
          <label htmlFor="pf-img">Đường dẫn ảnh</label>
          <input {...controlProps('pf-img', error, 'input', 'pf-img-help')} type="text" inputMode="url" placeholder="https://… hoặc /img/products/…" value={imageUrl} onChange={(event) => onChange(event.target.value)} />
          <p className="adm-help" id="pf-img-help">Ảnh chính hiển thị trên thẻ sản phẩm và trang chi tiết.</p>
          <FieldError id="pf-img" text={error} />
        </div>
      </div>
    </section>
  )
}
