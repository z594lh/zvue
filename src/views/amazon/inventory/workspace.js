import { api, getAmazonInventory } from '@/services/api'

export const read = async params => (await getAmazonInventory(params)).data.data
export const writePolicy = data => api.post('/amazon/inventory/policy', data)
export const message = e => e.response?.data?.message || '请求失败，请稍后重试'
export const tabs = { overview:'库存明细', history:'库存历史' }
export const status = { all:'当前商品', missing:'待核对', exception:'异常库存', history:'历史商品' }
export const risks = { all:'全部',out_of_stock:'已断货',warning:'低库存',slow:'积压',normal:'正常',exception:'异常库存' }
export const reportViews = { turnover:'周转明细',replenishment:'补货建议',age:'库龄与积压' }
export const analysis = async params => (await api.get('/reports/inventory-turnover/analysis',{params})).data.data
export const historyGroups = { all:status.all, exception:status.exception, history:status.history }
const issues = { unmatched:'未匹配到本店 Listing', deleted:'Listing 已删除', parent:'父体商品', asin_mismatch:'ASIN 与 Listing 不符', fnsku_mismatch:'FNSKU 与 Listing 不符' }
export function classification(row){
  if(!row?.listing_issue)return ''
  const msg = issues[row.listing_issue] || 'Listing 待核实'
  return msg + (row.catalog_state==='history' ? '，库存为零，已归入历史商品。' : '，请核对仓内和在途数量。')
}
export const parts = { stock:'库存分布', shipments:'关联货件', age:'库龄与费用', history:'历史趋势' }
export const labels = {
  unit_cost:'单件成本',last_sale_date:'最近销售',days_without_sale:'未售天数',total_available:'含入库计划',current_stock:'可售', inbound_qty:'入库中', reserved_total:'预留', unfulfillable_total:'不可售',
  sales_7d:'7天销量', sales_14d:'14天销量', sales_30d:'30天销量', avg_daily_sales:'日均销量',
  cover:'可售天数', inventory_value:'货值 USD', total_quantity:'平台总量', committed:'已发未收',
  forecast_date:'预计断货', suggested_replenish:'建议补货', target:'目标天数', gap:'供应缺口', arrival:'预计上架',
  inbound_working_quantity:'计划中',inbound_shipped_quantity:'已发货',inbound_receiving_quantity:'接收中',
  researching_total:'调查中', age_date:'库龄日期', excess:'预计冗余', aged_fee:'预计超龄费',
  '0-to-90':'0–90天','91-to-180':'91–180天','181-to-270':'181–270天','271-to-365':'271–365天','366-plus':'366天以上',
  owner:'负责人',sync_time:'同步时间',fn_sku:'FNSKU'
}
export const bands = ['0-to-90','91-to-180','181-to-270','271-to-365','366-plus']
export const defaults = {
  overview:['current_stock','inbound_qty','reserved_total','unfulfillable_total','researching_total','total_quantity','sync_time'],
  turnover:['current_stock','inbound_qty','sales_7d','sales_30d','avg_daily_sales','cover','suggested_replenish','unit_cost','inventory_value'],
  replenishment:['current_stock','committed','avg_daily_sales','cover','forecast_date','arrival','gap','target','suggested_replenish'],
  age:['current_stock',...bands,'excess','aged_fee','age_date'],
  history:[]
}
export const tips = {
  current_stock:'亚马逊最近一次返回的可拣货、打包及发货数量',
  inbound_qty:'计划中、已发货及接收中合计。点击查看明细',
  reserved_total:'订单预留、调仓预留和仓内处理中，点击查看各项件数',
  unfulfillable_total:'不可售商品，点击查看损坏、缺陷和过期等原因',
  researching_total:'亚马逊正在调查的数量，单独核对，不累加到平台总量',
  total_quantity:'亚马逊返回的总数量，不与调查中或其他列相加',
  total_available:'可售加全部入库中数量，包含尚未发货的计划',
  unit_cost:'最近成功核算的采购和头程单位成本，美元',
  days_without_sale:'自最近一笔销售至统计截止日。统计窗口内无销量时留空',
  avg_daily_sales:'按站点已结束日，按购买日期统计已发货件数。默认近 7、14、30 天日均分别加权 50%、30%、20%',
  committed:'已发货及接收中数量，不包含计划中',
  cover:'现货可售量 ÷ 策略日均销量，不包含在途。销量为零时不预测',
  forecast_date:'以当前现货和策略销量估计，未计未来到货',
  arrival:'按预约窗口结束日加接收周期推算。多批货件展示首次预计上架日',
  gap:'按各批预计上架前累计需求与供给计算的最大缺口。数量无法核对或缺少预约时不预测',
  suggested_replenish:'目标天数 × 日均销量向上取整，扣除可售和已发未收。计划中尚未抵扣，下单前核对已有采购和补货计划',
  inventory_value:'按最近周转报表的已核实采购和头程单位成本 × 当前可售量估算',
  aged_fee:'库存健康报告的预计超龄附加费。空白表示未提供有效金额'
}
export const fmt = (v, digits=0) => v == null ? '—' : Number(v).toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits})
export function display(r,k) {
  if (k==='arrival' && !r.arrival) return r.eta_state
  if (k==='sync_time') return r[k]?.replace('T',' ') || '—'
  if (k==='aged_fee' && r[k]!=null) return fmt(r[k],2)+' '+r.currency
  if (k==='avg_daily_sales' && r[k]>0 && r[k]<0.01) return '<0.01'
  if (k==='unit_cost' && r[k]!=null) return fmt(r[k],4)
  if (typeof r[k]==='number') return fmt(r[k],['avg_daily_sales','inventory_value'].includes(k)?2:k==='cover'?1:0)
  return r[k] ?? '—'
}
export const domains = { ATVPDKIKX0DER:'com',A2EUQ1WTGCTBG2:'ca',A1AM78C64UM0Y8:'com.mx',A2Q3Y263D00KWC:'com.br',
  A1F83G8C2ARO7P:'co.uk',A1PA6795UKMFR9:'de',A13V1IB3VIYZZH:'fr',A1RKKUPIHCS9HS:'es',APJ6JRA9NG5V4:'it',
  A1VC38T7YXB528:'co.jp',A39IBJ37TRP1C6:'com.au' }
