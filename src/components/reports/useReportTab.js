import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'

// 工作区负责保存滚动位置。普通切换保留报表和进行中的读取，权限变化立即清除旧数据。
export function useReportTab(load, clear) {
  let active = false
  let pending = true
  function refresh() {
    pending = !active
    if (active) load()
  }
  function activate() {
    active = true
    if (pending) refresh()
  }
  function authChanged() {
    clear()
    refresh()
  }
  onMounted(() => {
    window.addEventListener('erp-auth-change', authChanged)
    activate()
  })
  onActivated(activate)
  onDeactivated(() => { active = false })
  onBeforeUnmount(() => {
    active = false
    window.removeEventListener('erp-auth-change', authChanged)
  })
  return { refresh, isActive: () => active }
}
