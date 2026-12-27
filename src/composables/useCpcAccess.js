import { readonly, ref, watch } from 'vue'
import { hasPermission } from '@/composables/usePermission'

const granted = () => !!localStorage.getItem('auth_token') &&
  hasPermission('amazon_listings:page') && hasPermission('cpc:manage')
const writable = ref(granted())
export const canManageCpc = readonly(writable)

// 同一窗口的权限刷新及其他窗口的登录状态变更都要更新已缓存的广告页面。
const refresh = () => { writable.value = granted() }
window.addEventListener('erp-auth-change', refresh)
window.addEventListener('storage', event => {
  if (!event.key || ['auth_token', 'user_permissions'].includes(event.key)) refresh()
})

// 只识别 ERP 的权限拒绝，避免 Amazon 端的账号错误禁用整个模块。
export function handleCpcDenial(error) {
  const { response, config } = error
  if (response?.status !== 403 || config?.headers?.Authorization !== 'Bearer ' + localStorage.getItem('auth_token')) return
  if (['没有 CPC 页面访问权限', '当前仅可查看广告，修改与同步需要 CPC 广告管理权限'].includes(response.data?.message)) {
    writable.value = false
  }
}

export function cpcWriteError(error, fallback) {
  if (error?.code === 'CPC_READ_ONLY') return error.message
  if (error?.response?.status === 403) return error.response.data?.message || '当前账号没有此广告操作权限'
  return fallback
}

export function useCpcTableAccess(rows, selectAll, editingKeys = []) {
  watch(canManageCpc, allowed => {
    if (allowed) return
    selectAll.value = false
    rows.value.forEach(row => {
      row._selected = false
      editingKeys.forEach(key => { row[key] = false })
    })
  })
}
