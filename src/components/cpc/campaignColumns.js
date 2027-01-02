import { computed, ref, watch } from 'vue'
import { exportToCSV } from '@/utils/export'

export const typeLabel = value => ({ AUTO: '自动', MANUAL: '手动' }[value] || value || '—')
export const columns = [
  { key:'state', label:'状态' },
  { key:'targeting_type', label:'类型' },
  { key:'bidding_strategy_label', label:'竞价策略' },
  { key:'created', label:'创建时间', sort:true },
  { key:'start_date', label:'开始日期', sort:true },
  { key:'end_date', label:'结束日期' },
  ...[
    ['daily_budget','日预算'], ['impressions','曝光量'], ['clicks','点击次数'],
    ['ctr','点击率','点击次数 / 曝光量'], ['cost','花费'], ['purchases_7d','订单'],
    ['sales_7d','销售额'], ['cpc','CPC','花费 / 点击次数'], ['cvr','CVR','订单 / 点击次数'],
    ['cpa','CPA','花费 / 订单'], ['acos','ACOS','花费 / 销售额']
  ].map(([key,label,tip]) => ({
    key, label, tip, metric:true, sort:true,
    integer:['impressions','clicks','purchases_7d'].includes(key),
    percent:['ctr','cvr','acos'].includes(key)
  }))
]
export const ranges = columns.filter(c => c.metric)
export const sorts = columns.filter(c => c.sort)
export const cards = ['cost','sales_7d','purchases_7d','acos','cpc','impressions','clicks'].map(key => columns.find(c => c.key === key))
export function format(value, col) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  const precision = col.integer ? 0 : 2
  return Number(value).toLocaleString('en-US', { minimumFractionDigits:precision, maximumFractionDigits:precision }) + (col.percent ? '%' : '')
}
export function useCampaignColumns() {
  const defaults = columns.map(c => c.key).filter(k => k !== 'created')
  const visible = ref(defaults.slice())
  let key
  function loadColumns(id) {
    if (!id || key === 'cpc:columns:' + id) return
    key = 'cpc:columns:' + id
    visible.value = defaults.slice()
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (Array.isArray(saved)) visible.value = saved.filter(k => columns.some(c => c.key === k))
    } catch { /* 浏览器禁用存储时使用默认列 */ }
  }
  watch(visible, value => {
    try { if (key) localStorage.setItem(key, JSON.stringify(value)) } catch { /* 本次仍可使用 */ }
  }, { deep:true })
  return { loadColumns, visible, shown:computed(() => columns.filter(c => visible.value.includes(c.key))), resetColumns:() => { visible.value = defaults.slice() } }
}

export function exportCampaigns(rows, scope) {
  const fields = [{ key:'name', label:'广告活动' }, ...columns.filter(c => c.key !== 'created')]
  return exportToCSV('广告活动列表-' + scope, fields, rows, (val,col) => {
    if (col.key === 'state') return ({ ENABLED:'启用', PAUSED:'暂停', ARCHIVED:'归档' }[String(val).toUpperCase()] || val)
    if (col.key === 'targeting_type') return typeLabel(val)
    if (col.metric) return col.integer ? format(val,col) : val == null ? '--' : Number(val).toFixed(2) + (col.percent ? '%' : '')
    return typeof val === 'string' && /^[\s]*[=+@-]/.test(val) ? "'" + val : val
  })
}
