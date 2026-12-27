import { computed, onBeforeUnmount, ref } from 'vue'
import { getUserPermissions } from '@/services/api'

// 跟随 ERP 已登录身份的权限刷新，跨页签缓存恢复时也不保留已撤回的面板。
export function usePlatformAccess () {
  const permissions = ref(getUserPermissions())
  const sync = () => { permissions.value = getUserPermissions() }
  window.addEventListener('erp-auth-change', sync)
  onBeforeUnmount(() => window.removeEventListener('erp-auth-change', sync))
  const has = code => permissions.value.includes(code)
  const platform = computed(() => has('ai_platform:view'))
  const tools = computed(() => has('ai_tools:manage'))
  const settings = computed(() => platform.value && has('ai_models:view'))
  const usage = computed(() => platform.value && has('ai_usage:view'))
  const tasks = computed(() => platform.value && has('ai_tasks:view'))
  const modelKey = computed(() => 'models-' + has('ai_models:edit'))
  const usageKey = computed(() => 'usage-' + has('ai_usage:edit') + '-' + has('ai_usage:export'))
  return { platform, tools, settings, usage, tasks, modelKey, usageKey }
}
