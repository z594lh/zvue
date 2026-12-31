const decimals = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2})
export const display = (n, type) => {
  if(n == null) return '—'
  if(type==='percent') return decimals.format(n*100)+'%'
  if(type==='count') return Number(n).toLocaleString('zh-CN')
  return decimals.format(n)+(type==='multiple'?'×':'')
}
export function currencyFormatter(currency) {
  const amount = new Intl.NumberFormat('zh-CN', {
    style:'currency', currency, currencyDisplay:currency === 'USD' ? 'narrowSymbol' : 'symbol', minimumFractionDigits:2, maximumFractionDigits:2
  })
  return value => value == null ? '—' : amount.format(value)
}
export const business = [
  ['total_sales','销售额'],['gross_profit','经营利润'],['gross_profit_rate','利润率','percent'],['order_count','订单量','count'],
  ['ad_cost','广告费'],['ad_rate','广告费率','percent'],['fba_fees','FBA 配送费'],['platform_fees','佣金'],
  ['product_cost','采购成本'],['headway_cost','头程'],['refund_amount','退款'],['sku_count','动销 SKU','count']
]
// 经营明细使用原表列序，独立于顶部指标卡和趋势选项。
export const businessColumns = [
  ['total_sales','销售额'],['total_cost','总成本'],['gross_profit','毛利'],['gross_profit_rate','毛利率','percent'],
  ['ad_cost','广告费'],['fba_fees','FBA费'],['platform_fees','平台佣金'],['product_cost','产品成本'],
  ['headway_cost','头程'],['refund_amount','退款'],['refund_rate','退款率','percent'],['order_count','订单','count'],['sku_count','SKU','count']
]
export const costItems = [
  ['fba_fees','FBA费','#3978eb'],['product_cost','产品成本','#10aa87'],['platform_fees','平台佣金','#8860df'],
  ['ad_cost','广告费','#f19a26'],['refund_amount','退款','#ea6264'],['headway_cost','头程','#12aac4']
]
export const advertising = [
  ['ad_spend','广告花费'],['sales_7d','广告销售额'],['acos_7d','ACOS','percent'],['roas_7d','ROAS','multiple'],
  ['orders_7d','广告订单','count'],['clicks','点击','count'],['impressions','曝光','count'],['ctr','CTR','percent'],['cpc','CPC'],['cvr','CVR','percent']
]
export const periodLabel = r => r.start===r.end ? r.start : r.start+' 至 '+r.end
export const apiPath = ads => '/reports/'+(ads?'advertising':'business')+'/workspace'
export function closedRange(days){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date())
  return [days,1].map(n=>new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10))
}
