import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { useAuthForm } from '../auth-form.hook'
import { safeNextPath, useAuth } from '../auth.hook'
import { AuthFormView, type AuthFormViewProps } from '../components/AuthFormView'

type LoginFormViewProps = Omit<AuthFormViewProps, 'mode' | 'footer' | 'loginHref'> & { search: string }

export function LoginFormView({ search, ...props }: LoginFormViewProps) {
  return (
    <AuthFormView
      {...props}
      mode="login"
      search={search}
      loginHref={`/login${search}`}
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to={`/register${search}`}>
            Đăng ký
          </Link>
        </>
      }
    />
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const form = useAuthForm({
    mode: 'login',
    submit: login,
    onSuccess: () => navigate(safeNextPath(next), { replace: true }),
  })
  const search = next === null ? '' : `?next=${encodeURIComponent(next)}`

  return <LoginFormView {...form} search={search} />
}
