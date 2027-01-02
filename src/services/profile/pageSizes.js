import { ref } from 'vue'
import { loadPreferences, preferences, status } from './preferences'

const periodSizes = [10, 20, 50]
const productSizes = [10, 20, 50, 100]

// 个人中心与各页面共用同一组分页选项。只配置主表，展开明细仍由各报表控制。
export const pagination = {
  businessPageSize: { label:'经营报表', permission:'reports:page', sizes:periodSizes, initial:10 },
  advertisingPageSize: { label:'广告报表', permission:'reports_advertising:page', sizes:periodSizes, initial:10 },
  skuSalesPageSize: { label:'SKU 销售报表', permission:'reports:page', sizes:productSizes, initial:20 },
  turnoverPageSize: { label:'库存周转', permission:'reports:page', sizes:productSizes, initial:20 },
  orderPageSize: { label:'订单列表', permission:'amazon_orders:page', sizes:[20, 50, 100], initial:20 }
}

export function preferredSize(key) {
  const { sizes, initial } = pagination[key]
  const saved = preferences.value[key]
  return sizes.includes(saved) ? saved : initial
}

// 每个页面实例只取一次。翻页、切换 ERP 页签和个人中心修改默认值均不打断当前浏览。
export function usePageSize(key) {
  const { sizes } = pagination[key]
  const size = ref(preferredSize(key))
  async function initialize() {
    if (status.value === 'ready') return
    let timer
    const fallback = new Promise(resolve => { timer = setTimeout(resolve, 550) })
    try {
      await Promise.race([loadPreferences(), fallback])
      if (size.value === pagination[key].initial) size.value = preferredSize(key)
    } finally { clearTimeout(timer) }
  }
  return { size, sizes, ready:initialize() }
}
