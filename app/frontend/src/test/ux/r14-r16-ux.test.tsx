import { describe, expect, it } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { Logo } from '@/components/layout/Logo'
import { NotFoundPage } from '@/features/home/pages/NotFoundPage'

describe('R14: header Logo uses configured store identity with SaleScale fallback', () => {
  it('renders the configured store name and logo image when present', () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['store'], {
      name: 'Cloudian Shop',
      description: 'Store desc',
      logo_url: 'https://cdn.example.com/logo.png',
      contact: '',
      timezone: 'Asia/Ho_Chi_Minh',
    })
    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Logo />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(html).toContain('Cloudian Shop')
    expect(html).toContain('https://cdn.example.com/logo.png')
    expect(html).toContain('aria-label="Cloudian Shop – Trang chủ"')
  })

  it('falls back to SaleScale when store config is empty', () => {
    const queryClient = new QueryClient()
    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Logo />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(html).toContain('SaleScale')
    expect(html).toContain('<svg')
  })
})

describe('R16: NotFoundPage renders 404 guidance and navigation links', () => {
  it('renders 404 title and links back to home and products', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(html).toContain('404')
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/products"')
    expect(html).toContain('href="/flash-sales"')
  })
})
