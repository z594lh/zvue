import { ref, computed, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getUserPermissions, isAuthenticated } from '@/services/api'
import { access, errorText } from '@/services/system/access'
import { changes } from './policy'

const confirm = async (message, title, confirmButtonText) => {
  try {
    await ElMessageBox.confirm(message, title, { confirmButtonText, cancelButtonText: '取消', type: 'warning' })
    return true
  } catch { return false }
}
const notify = () => window.dispatchEvent(new Event('refresh-menus'))

export function useAccess () {
  const sections = ref([])
  const scope = shallowRef({})
  const actor = ref(null)
  const tab = ref('users')
  const catalog = shallowRef([])
  const roles = shallowRef([])
  const menus = shallowRef([])
  const people = shallowRef({ list: [], total: 0 })
  const query = ref('')
  const page = ref(1)
  const selected = shallowRef(null)
  const original = shallowRef(null)
  const draft = shallowRef(null)
  const loading = ref(false)
  const loadingDetail = ref(false)
  const saving = ref(false)
  const error = ref('')
  const detailError = ref('')
  const editor = shallowRef(null)
  const reviewing = ref(false)
  const isUser = computed(() => tab.value === 'users')
  const diff = computed(() => draft.value ? changes(catalog.value, roles.value, original.value, draft.value, scope.value.shops) : [])
  const dirty = computed(() => diff.value.length > 0)
  const can = name => sections.value.includes(name)
  let session = 0
  let lastRoleId = null
  const permissionKey = () => JSON.stringify([...getUserPermissions()].sort())
  let permissions = permissionKey()
  let generation = 0
  let detail = 0
  let timer
  const leave = () => !dirty.value || confirm('当前修改尚未保存，继续将放弃本次修改。', '放弃修改？', '放弃修改')
  function reset (row = null) {
    detail++
    loadingDetail.value = false
    detailError.value = ''
    selected.value = row
    original.value = draft.value = null
  }
  async function select (row) {
    const active = session
    if (saving.value || !(await leave()) || active !== session) return
    reset(row)
    if (tab.value === 'roles') lastRoleId = row?.id ?? null
    if (!row || row.account_type === 'ai') return
    const token = detail
    loadingDetail.value = true
    try {
      const state = isUser.value ? await access.user(row.id) : { grant_ids: row.permission_ids, shop_ids: row.shop_ids }
      if (token === detail) original.value = draft.value = state
    } catch (e) {
      if (token === detail) detailError.value = errorText(e)
    } finally {
      if (token === detail) loadingDetail.value = false
    }
  }
  async function load (target = tab.value, id = selected.value?.id, listOnly = false) {
    clearTimeout(timer)
    const token = ++generation
    const current = () => token === generation
    loading.value = true
    error.value = ''
    reset()
    try {
      if (!listOnly) {
        const info = await access.workspace()
        if (!current()) return
        scope.value = info
        sections.value = info.sections
        const lastActor = actor.value
        actor.value = info.actor_id
        if (lastActor !== actor.value) id = lastRoleId = null
        if (!can(target)) target = info.sections[0]
        if (target !== tab.value) {
          id = target === 'roles' ? lastRoleId : null
          query.value = ''
          page.value = 1
        }
        tab.value = target
      }
      const [perms, groups, entries, users] = await Promise.all([
        listOnly ? catalog.value : scope.value.catalog || (can('permissions') ? access.catalog() : []),
        listOnly ? roles.value : scope.value.roles || [],
        target === 'menus' ? access.menus() : [],
        target === 'users' ? access.people({ page: page.value, page_size: 20, keyword: query.value.trim() }) : null
      ])
      if (!current()) return
      catalog.value = perms
      roles.value = groups
      menus.value = entries
      if (users) people.value = users
      if (users) {
        const rows = users.list
        await select(rows.find(r => r.id === id) || rows.find(r => r.account_type !== 'ai' && r.id !== actor.value &&
          (scope.value.admin || r.roles.every(item => item.purpose === 'shop' || groups.find(g => g.id === item.id)?.authority_level > scope.value.level))) ||
          rows.find(r => r.account_type !== 'ai') || rows[0])
      } else if (target === 'roles') {
        // 只在本次登录可见的目录内恢复选择。没有可管理项时由用户主动选择只读角色。
        const available = groups.filter(r => r.status && !scope.value.protected_roles.includes(r.id))
        await select(groups.find(r => r.id === id) ||
          available.find(r => r.purpose === 'function') || available.find(r => r.purpose === 'shop') || null)
      }
    } catch (e) {
      if (current()) error.value = errorText(e)
    } finally {
      if (current()) loading.value = false
    }
  }
  async function navigate (target) {
    const active = session
    if (saving.value || !(await leave()) || active !== session) return
    await load(target)
  }
  function search (keyword, next = 1) {
    if (saving.value || dirty.value) return
    query.value = keyword
    page.value = next
    clearTimeout(timer)
    generation++
    reset()
    loading.value = true
    timer = setTimeout(() => load('users', null, true), 200)
  }
  async function save () {
    if (!dirty.value || saving.value || !selected.value) return
    const row = selected.value
    const active = session
    saving.value = true
    try {
      if (isUser.value) {
        const values = Object.fromEntries(Object.entries(draft.value).filter(([k, ids]) =>
          ids !== original.value[k]))
        await access.saveUser(row.id, original.value, values, roles.value)
      } else if (row.purpose === 'shop') {
        await access.saveShops(row.id, original.value.shop_ids, draft.value.shop_ids)
      } else {
        await access.saveRole(row.id, original.value.grant_ids, draft.value.grant_ids)
      }
      if (active !== session) return
      reviewing.value = false
      original.value = draft.value
      ElMessage.success('权限已保存')
      notify()
    } catch (e) {
      ElMessage.error(errorText(e))
      return
    } finally { if (active === session) saving.value = false }
    await load(tab.value, row.id)
  }
  async function openEditor (row = null, purpose = 'function') {
    const active = session
    if (saving.value || !(await leave()) || active !== session) return
    draft.value = original.value
    editor.value = { kind: tab.value, row, purpose }
  }
  async function edited (result) {
    if (!editor.value) return
    const before = editor.value.row
    editor.value = null
    if (isUser.value) { query.value = ''; page.value = 1 }
    notify()
    await load(tab.value, before?.id || result?.id)
  }
  async function act (row) {
    const active = session
    if (saving.value || !(await leave()) || active !== session) return
    const label = row.name || row.label || row.nickname || row.username
    const kind = tab.value
    const verb = isUser.value ? (row.status ? '停用' : '启用') : '删除'
    const note = {
      users: row.account_type === 'ai' ? '此账号用于 AI 托管。停用会中断托管执行。' : (row.status ? '账号的角色和个人权限将保留。相关自动托管将暂停，请核对当前及预约的 SKU 交接。' : '账号的角色和个人权限将恢复，托管需单独启用。'),
      menus: '下级菜单也会一起删除。',
      roles: `关联的 ${row.member_count} 位成员将失去对应的继承权限。失去店铺权限时会暂停相关托管，SKU 归属仍需手动交接。`,
      permissions: '删除后，关联的角色和个人授权也会移除。仍有菜单使用该权限时，请先调整菜单绑定。'
    }[kind]
    if (!await confirm(note, verb + '「' + label + '」？', '确认' + verb) || active !== session) return
    saving.value = true
    try {
      if (kind === 'users') await access.status(row)
      else await access.remove(kind, row.id)
      if (active !== session) return
      ElMessage.success('已' + verb)
      notify()
    } catch (e) {
      ElMessage.error(errorText(e))
      return
    } finally { if (active === session) saving.value = false }
    await load(kind)
  }
  function unload (event) {
    if (dirty.value) { event.preventDefault(); event.returnValue = '' }
  }
  // 退出登录或权限变更后清空旧名单、弹窗和草稿，拒绝上一账号的延迟响应。
  function authChanged () {
    const next = permissionKey()
    if (isAuthenticated() && next === permissions) return
    permissions = next
    session++
    generation++
    clearTimeout(timer)
    reset()
    reviewing.value = saving.value = loading.value = false
    lastRoleId = null
    editor.value = actor.value = null
    scope.value = {}
    sections.value = roles.value = catalog.value = menus.value = []
    people.value = { list: [], total: 0 }
    query.value = error.value = ''
    page.value = 1
    if (isAuthenticated()) load()
  }
  onMounted(() => {
    load()
    window.addEventListener('erp-auth-change', authChanged)
    window.addEventListener('beforeunload', unload)
  })
  onBeforeUnmount(() => {
    session++
    window.removeEventListener('erp-auth-change', authChanged)
    clearTimeout(timer)
    detail++
    generation++
    window.removeEventListener('beforeunload', unload)
  })
  return { scope, sections, actor, tab, catalog, roles, menus, people, query, page, selected, original, draft,
    loading, loadingDetail, saving, error, detailError, editor, reviewing, isUser, diff, dirty,
    can, select, navigate, search, save, openEditor, edited, act }
}
