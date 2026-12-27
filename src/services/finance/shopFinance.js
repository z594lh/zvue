import { api } from '@/services/api'

export async function finance (view, params, signal) {
  const { data } = await api.get('/shop-finance/' + view, { params, signal, timeout: 45000 })
  if (data.status !== 'success') throw new Error(data.message || '读取失败')
  return data.data
}

export async function exportFinance (params) {
  const { data } = await api.get('/shop-finance/export', { params, responseType: 'blob', timeout: 120000 })
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = ['店铺财务', params.shop_id, params.basis, params.currency, params.start, params.end].join('_') + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export const money = n => n == null ? '—' : Number(n).toLocaleString('zh-CN', {
  minimumFractionDigits: 2, maximumFractionDigits: 6
})
export const stamp = v => v ? v.slice(0, 19).replace('T', ' ') : '—'
export const accountTypes = { 'Standard Orders': '标准订单', 'Invoiced Orders': '发票订单' }
export const buckets = { booked: '计入净收入', pending: '待释放', linked: '关联记录（不计入）', cash: '资金往来', unknown: '待核对' }
