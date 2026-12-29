import { api } from '@/services/api'

export const promotionTypeLabels = {
  PRICE_DISCOUNT: '价格折扣',
  COUPON: '优惠券',
  BASKET_BUILDING: '买 X 赠 Y / 满购优惠',
  DEAL: '促销交易'
}

export function getListingPromotions(shopId, sku, signal) {
  return api.get('/amazon/listing-promotions', {
    params: { shop_id: shopId, sku: sku || undefined },
    timeout: 15000,
    signal
  })
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

export function promotionTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date)
}
