import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { Logo } from '@/components/layout/Logo'

import type { AuthMode, FormErrors } from '../auth-form-errors'
import { GeneralErrorAlert } from './GeneralErrorAlert'

export type AuthFormViewProps = {
  mode: AuthMode
  email: string
  password: string
  showPassword: boolean
  submitting: boolean
  errors: FormErrors
  loginHref: string
  /** Query string (with `?`) carried between the sign-in and register tabs, e.g. the `next` path. */
  search?: string
  footer: ReactNode
  onEmailChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onToggleShowPassword: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

const copy = {
  login: { title: 'Đăng nhập', lead: 'Dùng email và mật khẩu SaleScale của bạn.', submit: 'Đăng nhập', submitting: 'Đang đăng nhập...', autocomplete: 'current-password' },
  register: { title: 'Đăng ký', lead: 'Chỉ cần email và mật khẩu để bắt đầu mua flash sale.', submit: 'Tạo tài khoản', submitting: 'Đang đăng ký...', autocomplete: 'new-password' },
} as const

export function AuthFormView(props: AuthFormViewProps) {
  const { mode, errors, submitting, showPassword, search = '' } = props
  const text = copy[mode]
  const emailError = errors.fields.email
  const passwordError = errors.fields.password
  const hint = mode === 'register' ? 'passwordHint' : undefined
  const passwordDescribedBy = [hint, passwordError ? 'passwordError' : undefined].filter(Boolean).join(' ') || undefined

  return (
    <div className="auth-split">
      <section className="auth-form-side" aria-labelledby="auth-title">
        <div className="auth-topbar"><Logo /><Link className="auth-back" to="/"><span aria-hidden="true">←</span> Về trang chủ</Link></div>
        <div className="auth-form-col">
          <nav className="auth-tabs" aria-label="Chọn đăng nhập hoặc đăng ký">
            <Link to={`/login${search}`} aria-current={mode === 'login' ? 'page' : undefined}>Đăng nhập</Link>
            <Link to={`/register${search}`} aria-current={mode === 'register' ? 'page' : undefined}>Đăng ký</Link>
          </nav>
          <div className="auth-head">
            <h1 id="auth-title">{text.title}</h1>
            <p>{text.lead}</p>
          </div>
          {errors.general !== undefined && <GeneralErrorAlert error={errors.general} loginHref={props.loginHref} />}
          <form noValidate onSubmit={props.onSubmit} className="auth-form">
            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input
                id="email" name="email" type="email" autoComplete="email" placeholder="ten@email.com" className="input"
                value={props.email}
                onChange={(event) => props.onEmailChange(event.target.value)}
                aria-invalid={emailError !== undefined}
                aria-describedby={emailError ? 'emailError' : undefined}
              />
              {emailError && <p id="emailError" className="auth-err"><Icon name="info" />{emailError}</p>}
            </div>
            <div className="auth-field">
              <label htmlFor="password">Mật khẩu</label>
              <div className={`auth-pass${passwordError ? ' is-invalid' : ''}`}>
                <input
                  id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={text.autocomplete}
                  value={props.password}
                  onChange={(event) => props.onPasswordChange(event.target.value)}
                  aria-invalid={passwordError !== undefined}
                  aria-describedby={passwordDescribedBy}
                />
                <button type="button" onClick={props.onToggleShowPassword} aria-pressed={showPassword}>
                  {showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                </button>
              </div>
              {mode === 'register' && <p id={hint} className="auth-hint"><Icon name="info" />Ít nhất 8 ký tự, tối đa 72 byte (chữ có dấu chiếm 2–3 byte).</p>}
              {passwordError && <p id="passwordError" className="auth-err"><Icon name="info" />{passwordError}</p>}
            </div>
            <button type="submit" disabled={submitting} aria-busy={submitting} className="btn btn-primary btn-lg btn-block">
              {submitting && <span className="spinner" aria-hidden="true" />}
              {submitting ? text.submitting : text.submit}
            </button>
          </form>
          <p className="auth-switch">{props.footer}</p>
        </div>
        <p className="auth-legal">© 2026 SaleScale · Đồ án mô phỏng hệ thống flash sale</p>
      </section>
      <aside className="auth-aside" aria-label="Vì sao nên có tài khoản">
        <div className="auth-aside-inner">
          <img src="/img/auth-hero.svg" alt="" />
          <h2>Săn flash sale mỗi ngày cùng SaleScale</h2>
          <ul>
            <li><Icon name="bolt" /><span>Flash sale hằng ngày với số suất giới hạn</span></li>
            <li><Icon name="shield" /><span>Giá và suất do hệ thống xác nhận khi đặt đơn</span></li>
            <li><Icon name="clock" /><span>Thanh toán trong 5 phút sau khi đặt; đơn quá hạn tự hủy và trả suất</span></li>
          </ul>
          <span className="clock-note"><Icon name="info" />Thời gian hiển thị theo giờ hệ thống</span>
        </div>
      </aside>
    </div>
  )
}
