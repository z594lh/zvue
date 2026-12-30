import { marketLabel } from '@/services/amazon/marketplaces'
export const regions = { na: '北美', eu: '欧洲及中东等', fe: '远东' }

export function marketName (id) {
  const label = marketLabel(id)
  return label === '未知站点' ? id : label
}

function connection (shop, api) {
  if (!shop.status) return { title: '已停用', state: 'off' }
  if (!shop.siteValid) return { title: '请核对区域', state: 'warn' }
  if (!shop.group_active) return { title: '应用组不可用', state: 'warn' }
  if (!shop[api + '_app']) return { title: '应用未配置', state: 'warn' }
  if (!shop[api + '_authorized']) return { title: '待授权', state: 'warn' }
  if (api === 'ads' && !shop.ads_profile_id) return { title: '待绑定账户', state: 'warn' }
  return { title: '已配置', state: 'ok' }
}

export function withStatus (shop, markets) {
  const site = markets.find(m => m.id === shop.marketplace_id)
  const row = { ...shop, siteValid: !!site && site.region === shop.region, site }
  row.sp = connection(row, 'sp')
  row.ads = connection(row, 'ads')
  row.attention = !!row.status && (!site?.accounting_ready || row.sp.state === 'warn' || row.ads.state === 'warn')
  return row
}

export function failure (error) {
  return error.response?.data?.message || '未收到确认，请刷新店铺状态后再操作'
}
