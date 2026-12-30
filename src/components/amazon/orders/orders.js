import { api, getAmazonOrders, getAmazonOrder, syncAmazonOrdersAll, syncAmazonOrderItems } from '@/services/api'

export const statuses = { Pending: '待付款', Unshipped: '待发货', PartiallyShipped: '部分发货', Shipped: '已发货', Canceled: '已取消', PendingAvailability: '待供货', Unfulfillable: '无法配送' }
export const modes = { recent: '增量同步', week: '7 天复核', month: '30 天复核', single: '单笔刷新', created: '按下单时间', updated: '按更新时间' }
export const results = { success: '成功', failed: '失败', running: '执行中', partial: '部分完成', unchanged: '无变化' }
export const channel = key => ({ AFN: 'FBA', MFN: 'FBM' }[key] || key || '—')
export const stamp = value => value ? value.slice(0, 19).replace('T', ' ') : '—'
export const amount = value => value == null ? '—' : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
export const keyOf = row => row.shop_id + '/' + row.amazon_order_id
export const list = getAmazonOrders
export const detail = row => getAmazonOrder(row.amazon_order_id, row.shop_id)
export const runs = () => api.get('/amazon/order-sync-runs')
export const refresh = row => syncAmazonOrderItems(row.amazon_order_id, { shop_id: row.shop_id })
export const syncWeek = shop => syncAmazonOrdersAll({ shop_id: shop, last_updated_after: new Date(Date.now() - 7 * 86400000).toISOString() })
