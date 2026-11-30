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
