import { useQuery } from '@tanstack/react-query'

import { usePagedList } from '@/lib/use-paged-list'

import { flashSaleClient } from './flashsale.service'

const listPublicFlashSales = (cursor?: string) => flashSaleClient.listPublicFlashSales({ cursor })

export function useFlashSales() {
  return usePagedList(listPublicFlashSales, 'chương trình flash sale')
}

/** One public campaign; quota counters refresh while the page is open. */
export function usePublicFlashSaleQuery(campaignId: string) {
  return useQuery({
    queryKey: ['flash-sales', 'public', 'detail', campaignId],
    queryFn: () => flashSaleClient.getPublicFlashSale(campaignId),
    enabled: campaignId !== '',
    retry: false,
    refetchInterval: 30_000,
  })
}

/** Public campaigns in one status, evaluated on the server clock; the home page reads "active" and "scheduled". */
export function usePublicFlashSalesQuery(status: 'active' | 'scheduled') {
  return useQuery({
    queryKey: ['flash-sales', 'public', status],
    queryFn: () => flashSaleClient.listPublicFlashSales({ status, limit: 10 }),
    retry: false,
    refetchInterval: 30_000,
  })
}
