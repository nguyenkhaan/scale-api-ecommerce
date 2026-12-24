import { useRef, useState, type ChangeEvent } from 'react'

import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'

import { controlProps } from '../admin-field'
import { describeUploadError, uploadAdminImage, validateLocalImageFile } from '../media.service'
import { FieldError } from './AdminField'

type Props = { imageUrl: string; error?: string; onChange: (imageUrl: string) => void }

/** The product's main image: supports device upload (JPEG/PNG/WebP <= 5 MiB) or direct URL input. */
export function ProductImagePanel({ imageUrl, error, onChange }: Props) {
  const url = imageUrl.trim()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [tempPreview, setTempPreview] = useState<string | null>(null)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const localError = validateLocalImageFile(file)
    if (localError) {
      setUploadError(localError)
      setUploadStatus(null)
      return
    }

    const previewUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
    setTempPreview(previewUrl)
    setUploadError(null)
    setUploadStatus('Đang tải ảnh lên kho lưu trữ…')
    setUploading(true)
    try {
      const uploaded = await uploadAdminImage(file)
      onChange(uploaded.url)
      setUploadStatus('Đã tải ảnh lên thành công. Bấm Lưu sản phẩm để áp dụng.')
    } catch (err) {
      setUploadError(describeUploadError(err))
      setUploadStatus(null)
    } finally {
      setUploading(false)
      setTempPreview(null)
      if (previewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }

  const displayUrl = tempPreview ?? url

  return (
    <section className="panel" aria-labelledby="pf-img-title">
      <div className="panel-head adm-ph"><h2 className="panel-title" id="pf-img-title">Hình ảnh <span className="adm-count">{url ? 1 : 0}</span></h2></div>
      <div className="adm-pad">
        {displayUrl ? (
          <ul className="adm-gallery" aria-label="Ảnh sản phẩm">
            <li className="adm-gimg main">
              <ProductImage key={displayUrl} src={displayUrl} alt="Ảnh chính" />
              <span className="adm-gtag">{tempPreview ? 'Đang tải lên…' : 'Ảnh chính'}</span>
              {!uploading && (
                <button className="adm-gdel" type="button" aria-label="Bỏ ảnh chính" onClick={() => { setUploadStatus(null); setUploadError(null); onChange('') }}>
                  <Icon name="close" />
                </button>
              )}
            </li>
          </ul>
        ) : (
          <div className="adm-gempty">
            <span aria-hidden="true"><Icon name="image" /></span>
            <p><b>Chưa có ảnh</b>Ảnh không bắt buộc; thẻ sản phẩm sẽ hiện ô xám.</p>
          </div>
        )}

        <div className="adm-field">
          <label htmlFor="pf-img-file">Tải ảnh từ thiết bị (JPEG, PNG, WebP · tối đa 5 MiB)</label>
          <input
            ref={fileInputRef}
            id="pf-img-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="input"
            disabled={uploading}
            onChange={(event) => void handleFileChange(event)}
          />
          {uploadStatus && <p className="adm-help" role="status">{uploadStatus}</p>}
          {uploadError && <p className="p1-error" role="alert">{uploadError}</p>}
        </div>

        <div className="adm-field">
          <label htmlFor="pf-img">Đường dẫn ảnh</label>
          <input {...controlProps('pf-img', error, 'input', 'pf-img-help')} type="text" inputMode="url" placeholder="https://… hoặc /media/…" value={imageUrl} onChange={(event) => onChange(event.target.value)} />
          <p className="adm-help" id="pf-img-help">Ảnh chính hiển thị trên thẻ sản phẩm và trang chi tiết.</p>
          <FieldError id="pf-img" text={error} />
        </div>
      </div>
    </section>
  )
}
