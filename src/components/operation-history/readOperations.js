import { getSkuOperations } from '@/services/api'

export async function readOperations(item, start, end, options) {
  const {data}=await getSkuOperations({
    shop_id:item.shopId, marketplace_id:item.market, sku:item.sku,
    start_date:start, end_date:end, ...options
  })
  const result=data.data
  if (data.status!=='success' || !result || Number(result.shop_id)!==item.shopId ||
      result.marketplace_id!==item.market || result.sku!==item.sku ||
      (item.zone && result.zone!==item.zone)) throw new Error('商品信息不匹配')
  return result
}
