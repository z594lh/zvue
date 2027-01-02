import { computed, shallowRef, ref } from 'vue'
import { api, getUserPermissions } from '@/services/api'

// 只保存菜单编号，入口始终取本次登录返回的可用菜单。
export const workspaceMenus = shallowRef([])
export const permissions = shallowRef([])
export const pageOptions = computed(() => workspaceMenus.value.filter(m =>
  Number.isInteger(m.id) && /^\/[\w/-]+$/.test(m.path) && !m.path.startsWith('//') &&
  (!m.permission_code || permissions.value.includes(m.permission_code))))
export const skuWindows = ['1d', '3d', '7d', '14d', '30d']
export const skuWindowLabel = value => value.replace('d','天')
export const defaults = {
  shortcuts:{assistant:'Alt+J'}, favorites:[], skuWindows:['1d','7d','30d']
}
export const preferences = shallowRef(defaults)
export const status = ref('idle')
export const favorites = computed(() => preferences.value.favorites
  .map(id => pageOptions.value.find(m => m.id === id)).filter(Boolean))

let session, reading, writing = Promise.resolve()
const token = () => localStorage.getItem('auth_token')
const current = context => context === session && context?.token === token()
export function syncIdentity() {
  const auth = token()
  permissions.value = auth ? getUserPermissions() : []
  if (session?.token === auth) return
  session = {token:auth}
  reading = null
  writing = Promise.resolve()
  workspaceMenus.value = []
  preferences.value = defaults
  status.value = 'idle'
}
export function loadPreferences() {
  syncIdentity()
  if (!session.token || status.value === 'ready') return Promise.resolve()
  if (reading) return reading
  const context = session
  status.value = 'loading'
  reading = api.get('/user/preferences',{timeout:4000}).then(({data}) => {
    if (!current(context)) return
    if (data.status !== 'success' || !data.data || Array.isArray(data.data)) throw new Error()
    preferences.value = {...defaults,...data.data}
    status.value = 'ready'
  }).catch(() => {
    if (current(context)) status.value = 'error'
  }).finally(() => {
    if (current(context)) reading = null
  })
  return reading
}

// 同一窗口串行提交，避免快速点选时慢请求最后覆盖较新的列选择。
export function savePreferences(patch) {
  const context = session
  const body = JSON.parse(JSON.stringify(patch))
  const request = writing.then(async () => {
    if (!current(context) || !context.token || status.value !== 'ready') throw new Error()
    const {data} = await api.patch('/user/preferences',body,{timeout:6000})
    if (!current(context) || data.status !== 'success') throw new Error()
    preferences.value = {...preferences.value,...data.data}
  })
  writing = request.catch(() => {})
  return request
}
