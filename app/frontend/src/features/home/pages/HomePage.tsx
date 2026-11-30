import { useState } from 'react'

import { useCategoriesQuery } from '@/features/catalog/catalog.hook'
import { CategorySidebar } from '@/features/catalog/components/CategorySidebar'
import { ProductFeed } from '@/features/catalog/components/ProductFeed'
import { FlashDealStrip } from '@/features/flashsale/components/FlashDealStrip'
import { TodaySchedule } from '@/features/flashsale/components/TodaySchedule'
import { usePublicFlashSalesQuery } from '@/features/flashsale/flashsale.hook'
import { activeCampaigns } from '@/features/flashsale/flashsale.view'

import { PromoHero } from '../components/PromoHero'
import { PromoSide } from '../components/PromoSide'

export function HomePage() {
  const [categoryId, setCategoryId] = useState('')
  const categories = useCategoriesQuery()
  const active = usePublicFlashSalesQuery('active').data?.items ?? []
  const scheduled = usePublicFlashSalesQuery('scheduled').data?.items ?? []
  const campaigns = [...active, ...scheduled]
  const live = activeCampaigns(active).find((campaign) => campaign.items.length > 0)
  const upcoming = [...scheduled].sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]

  return (
    <div className="home">
      <aside className="side" aria-label="Danh mục và lịch flash sale">
        <CategorySidebar categories={categories.data?.items ?? []} selectedId={categoryId} onSelect={setCategoryId} />
        <TodaySchedule campaigns={campaigns} />
      </aside>
      <div className="home-main">
        <h1 className="sr-only">SaleScale – flash sale và sản phẩm</h1>
        <section className="promo-row" aria-label="Chương trình nổi bật">
          <PromoHero live={live} upcoming={upcoming} />
          <PromoSide upcoming={upcoming} categories={categories.data?.items ?? []} />
        </section>
        {live && <FlashDealStrip campaign={live} />}
        <ProductFeed title="Gợi ý cho bạn" categoryId={categoryId} onCategoryChange={setCategoryId} />
      </div>
    </div>
  )
}
