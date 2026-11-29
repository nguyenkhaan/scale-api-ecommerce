import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { useAuthForm } from '../auth-form.hook'
import { safeNextPath, useAuth } from '../auth.hook'
import { AuthFormView, type AuthFormViewProps } from '../components/AuthFormView'

type RegisterFormViewProps = Omit<AuthFormViewProps, 'mode' | 'footer' | 'loginHref'> & { search: string }

export function RegisterFormView({ search, ...props }: RegisterFormViewProps) {
  return (
    <AuthFormView
      {...props}
      mode="register"
      search={search}
      loginHref={`/login${search}`}
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link to={`/login${search}`}>
            Đăng nhập
          </Link>
        </>
      }
    />
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const form = useAuthForm({
    mode: 'register',
    submit: register,
    onSuccess: () => navigate(safeNextPath(next), { replace: true }),
  })
  const search = next === null ? '' : `?next=${encodeURIComponent(next)}`

  return <RegisterFormView {...form} search={search} />
}
