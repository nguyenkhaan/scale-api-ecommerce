import { Link } from 'react-router-dom'

export function AuthLoadingView() {
  return (
    <div aria-busy="true" role="status" className="feedback panel mx-auto my-10 max-w-md">
      <span className="spinner text-[var(--brand)]" aria-hidden="true" />
      <p className="feedback-title">Đang kiểm tra phiên đăng nhập</p>
      <p className="feedback-text">Vui lòng chờ trong giây lát.</p>
    </div>
  )
}

export function ForbiddenView() {
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--bg)] p-4">
      <section aria-labelledby="forbidden-title" className="feedback panel w-full max-w-md">
        <span className="feedback-dot" aria-hidden="true">!</span>
        <h1 id="forbidden-title" className="m-0 text-xl font-bold text-[var(--danger)]">403</h1>
        <p className="feedback-text">Bạn không có quyền truy cập trang này</p>
        <Link to="/" className="btn btn-primary">Về trang chủ</Link>
      </section>
    </div>
  )
}
