import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getShopOptions } from '@/services/api.js'

// 只合并同一身份在途请求。切换账号后不复用结果。
const shopList = ref([])
let pending = null
let identity = null
function invalidate () {
  pending = null
  shopList.value = []
}

if (typeof window !== 'undefined') {
  window.addEventListener('shop-changed', invalidate)
  window.addEventListener('erp-auth-change', invalidate)
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'auth_token') invalidate()
  })
}

export function useShopCache() {
  const token = () => localStorage.getItem('auth_token')
  if (identity !== token()) {
    invalidate()
    identity = token()
  }
  const fetchShopList = async (force = false) => {
    if (!force && pending) return pending
    const actor = token()
    const request = getShopOptions().then(({ data }) => {
      if (pending !== request || actor !== token()) return
      if (data.status !== 'success') throw new Error(data.message || '获取店铺列表失败')
      shopList.value = data.data || []
    }).catch(error => {
      if (pending !== request || actor !== token()) return
      shopList.value = []
      ElMessage.error(error.response?.data?.message || error.message || '获取店铺列表失败')
    }).finally(() => {
      if (pending === request) pending = null
    })
    pending = request
    return request
  }

  const refreshShopList = () => fetchShopList(true)

  const getShopName = (shopId) => {
    if (!shopId) return '-'
    const shop = shopList.value.find(s => s.id === shopId)
    return shop ? shop.shop_name : '-'
  }

  const defaultShopId = () => {
    if (shopList.value.length === 0) return null
    const def = shopList.value.find(s => s.is_default === 1)
    return def ? def.id : shopList.value[0].id
  }

  // 通知店铺数据已变更（供 ShopView 调用的便捷方法）
  const notifyShopChanged = () => {
    invalidate()
  }

  return { shopList, fetchShopList, refreshShopList, getShopName, defaultShopId, notifyShopChanged }
}
