import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'

import type { GeneralError } from '../auth-form-errors'

type Props = {
  error: GeneralError
  loginHref: string
}

export function GeneralErrorAlert({ error, loginHref }: Props) {
  return (
    <div role="alert" className="notice notice-danger">
      <Icon name="info" />
      <div className="grid min-w-0 gap-1"><GeneralErrorBody error={error} loginHref={loginHref} /></div>
    </div>
  )
}

function GeneralErrorBody({ error, loginHref }: Props) {
  switch (error.kind) {
    case 'invalid-credentials':
      return <p className="m-0 font-semibold">Email hoặc mật khẩu không đúng</p>
    case 'rate-limited':
      return (
        <p className="m-0">
          {error.retryAfterSeconds === undefined
            ? 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.'
            : `Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ${error.retryAfterSeconds} giây.`}
        </p>
      )
    case 'email-taken':
      return (
        <p className="m-0">
          Email này đã được đăng ký. <Link to={loginHref} className="font-semibold underline underline-offset-2">Đăng nhập</Link>
        </p>
      )
    case 'unexpected':
      return (
        <>
          <p className="m-0">Đã có lỗi xảy ra. Vui lòng thử lại.</p>
          {error.requestID !== undefined && (
            <p className="m-0 break-all font-mono text-xs">Mã yêu cầu: <span className="select-all">{error.requestID}</span></p>
          )}
        </>
      )
  }
}
