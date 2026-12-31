<template>
  <main class="access-page">
    <header class="ac-header">
      <div class="ac-title">
        <span class="ac-emblem"><el-icon><Lock /></el-icon></span>
        <h1>权限管理</h1>
        <span v-if="scope.level" class="ac-level">{{ scope.admin ? '管理员 · 全部店铺' : scope.level + ' 级 · 仅可向下级分配已有权限' }}</span>
      </div>
      <div class="ac-tools">
        <el-button :icon="Refresh" :loading="loading" :disabled="saving" @click="navigate(tab)">刷新</el-button>
        <el-button v-if="tab !== 'roles' && can(tab) && !error && (scope.admin || (isUser && canAssignSystem))" type="primary" :icon="Plus" :disabled="loading || saving" @click="openEditor()">
          {{ pages[tab].create }}
        </el-button>
      </div>
    </header>
    <nav class="ac-nav" aria-label="权限管理">
      <button v-for="key in sections" :key="key" type="button" :aria-current="tab === key ? 'page' : null"
              :disabled="saving" @click="key !== tab && navigate(key)">
        <el-icon><component :is="pages[key].icon" /></el-icon>{{ pages[key].title }}
      </button>
    </nav>
    <div v-if="error" class="ac-card ac-blank">
      <el-empty :description="error"><el-button @click="navigate(tab)">重新加载</el-button></el-empty>
    </div>
    <div v-else-if="can(tab) && (isUser || tab === 'roles')" class="ac-layout">
      <aside class="ac-card ac-sidebar">
        <div class="ac-side-title">
          <strong>{{ isUser ? '人员列表' : '角色列表' }}</strong>
          <span class="ac-count">{{ isUser ? people.total : roles.length }}</span>
        </div>
        <div class="ac-side-search">
          <el-input v-if="isUser" :model-value="query" :prefix-icon="Search" clearable maxlength="100"
                    placeholder="搜索昵称或用户名" :disabled="dirty || saving" @input="search" />
          <el-input v-else v-model="roleSearch" :prefix-icon="Search" clearable placeholder="搜索系统角色、店铺组或标识" />
        </div>
        <div v-loading="loading" class="ac-list">
          <RoleDirectory v-if="!isUser" :roles="roles" :selected="selected?.id" :keyword="roleSearch"
                         :admin="scope.admin" :disabled="loading || saving" @select="select" @create="openEditor(null,$event)" />
          <template v-else>
          <button v-for="row in people.list" :key="row.id" class="ac-person" :class="{active: selected?.id === row.id}"
                  :disabled="saving || loading" @click="row.id !== selected?.id && select(row)">
            <IdentityIcon :row="row" />
            <span class="ac-meta">
              <b>{{ row.nickname || row.username || row.name }} <small v-if="isUser && row.id === actor">我</small></b>
              <span>{{ row.account_type === 'ai' ? '系统执行账号' : row.roles.map(r => r.name).join('、') || '未分配角色' }}</span>
            </span>
            <span v-if="!row.status" class="ac-inactive">停用</span>
            <el-icon v-else-if="selected?.id === row.id" class="ac-arrow"><ArrowRight /></el-icon>
          </button>
          <el-empty v-if="!loading && !people.list.length" :image-size="68" description="暂无匹配结果" />
          </template>
        </div>
        <el-pagination v-if="isUser && people.total > 20" small :current-page="page" :page-size="20"
                       :disabled="dirty || saving" :total="people.total" layout="prev, pager, next" :pager-count="5"
                       @current-change="search(query, $event)" />
      </aside>
      <section v-loading="loading || loadingDetail" class="ac-card ac-main">
        <template v-if="selected && !loading">
          <div class="ac-profile">
            <div class="ac-identity">
              <IdentityIcon :row="selected" large />
              <div>
                <div class="ac-name">
                  <h2>{{ selected.nickname || selected.username || selected.name }}</h2>
                  <span class="ac-status" :class="{off: !selected.status}">{{ selected.status ? '已启用' : '已停用' }}</span>
                </div>
                <div class="ac-sub">
                  <span>{{ isUser ? '@' + selected.username : selected.code }}</span>
                  <span v-if="isUser">{{ selected.account_type === 'ai' ? 'AI 运营 · 不可登录' : '普通账号' }}</span>
                  <span v-else>{{ roleLabel(selected.purpose) }} · {{ roleInfo(selected) }} · {{ selected.member_count }} 位{{ scope.admin ? '' : '可见' }}成员</span>
                </div>
              </div>
            </div>
            <div class="ac-tools">
              <el-button v-if="!isUser && scope.admin" :icon="Edit" @click="openEditor(selected)">编辑{{ roleLabel(selected.purpose) }}</el-button>
              <el-button v-if="!isUser && scope.admin && selected.code !== 'admin'" text type="danger" @click="act(selected)">删除{{ roleLabel(selected.purpose) }}</el-button>
              <el-button v-if="isUser && !reason && (scope.admin || hasSystem(original)) && (draft || selected.account_type === 'ai')" :icon="selected.status ? SwitchButton : Check"
                         :disabled="saving" @click="act(selected)">{{ selected.status ? '停用账号' : '启用账号' }}</el-button>
            </div>
          </div>
          <el-alert v-if="detailError" :title="detailError" type="error" :closable="false">
            <el-button link @click="select(selected)">重试</el-button>
          </el-alert>
          <el-empty v-else-if="selected.account_type === 'ai'" description="AI 运营账号仅用于托管执行和操作留痕，无需分配登录权限。" />
          <template v-else-if="draft">
            <RoleAssignments v-if="isUser" :key="selected.id" :roles="roles" :ids="draft.role_ids"
                             :hint="roleHint" :disabled="saving" :readonly="!!reason" :admin="hasAdmin" @toggle="toggleRole" />
            <p v-else-if="selected.description" class="ac-description">{{ selected.description }}</p>
            <div class="ac-tabs ac-panels">
              <button v-if="isUser || selected.purpose === 'function'" :aria-pressed="panel === 'function'" @click="panel = 'function'">
                功能权限 <b>{{ functions.filter(r => r.enabled).length }} / {{ functions.length }}</b>
              </button>
              <button v-if="isUser || selected.purpose === 'shop'" :aria-pressed="panel === 'shop'" @click="panel = 'shop'">
                店铺权限 <b>{{ shops.filter(r => r.enabled).length }} / {{ shops.length }}</b>
              </button>
              <button v-if="!isUser && can('users')" :aria-pressed="panel === 'members'" @click="panel = 'members'">
                关联成员 <b>{{ selected.member_count }}</b>
              </button>
              <small v-if="dirty">保存后生效</small>
              <small v-else-if="!isUser">{{ can('users') ? roleTypes.find(t => t.key === selected.purpose)?.hint : '查看成员需人员管理权限' }}</small>
            </div>
            <RoleMembers v-if="panel === 'members' && !isUser && can('users')" :key="selected.id" :role-id="selected.id" />
            <ShopGrid v-else-if="panel === 'shop'" :key="selected.id" v-model="draft"
                      :shops="shops" :admin="hasAdmin" :disabled="saving || !!reason || needsRole" />
            <PermissionGrid v-else :scope="scope" :key="tab + selected.id" v-model="draft" :is-user="isUser"
                            :catalog="functions" :original="original" :is-admin="hasAdmin" :disabled="saving || !!reason || needsRole" />
            <footer class="ac-save">
              <span v-if="reason" class="ac-readonly"><el-icon><Lock /></el-icon> {{ reason }}</span>
              <span v-else-if="needsRole">请先选择下级系统角色，再调整个人权限</span>
              <span v-else-if="dirty">有 <b>{{ diff.length }}</b> 项修改尚未保存</span>
              <span v-else>{{ !selected.status ? '当前已停用，启用后按配置生效' : isUser ? '个人设置优先于对应的继承权限' : '变更会影响关联成员的继承权限' }}</span>
              <div>
                <el-button :disabled="!dirty || saving" @click="draft = original">撤销修改</el-button>
                <el-button type="primary" :disabled="!dirty || saving || needsRole || !!reason" @click="reviewing = true">保存修改</el-button>
              </div>
            </footer>
          </template>
        </template>
        <el-empty v-else-if="!loading" :description="isUser ? '请选择左侧人员' : '展开左侧分组，选择系统角色或店铺组查看权限'" />
      </section>
    </div>
    <AccessCatalog v-else-if="can(tab)" :key="tab" :kind="tab" :catalog="catalog" :menus="menus"
                   :readonly="!scope.admin" :busy="loading || saving" @edit="openEditor" @remove="act" />
    <div v-else v-loading="loading" class="ac-blank" />
    <RecordEditor v-if="editor" :editor="editor" :has-ai="people.has_ai_account || !scope.admin" :menus="menus"
                  :catalog="catalog" :can-bind="can('permissions')" @cancel="editor = null" @saved="onEdited" />
    <el-dialog v-model="reviewing" title="确认权限变更" width="min(480px, 92vw)" :close-on-click-modal="false"
               :close-on-press-escape="!saving" :show-close="!saving" append-to-body>
      <p class="ac-review-name">{{ selected?.nickname || selected?.username || selected?.name }} · {{ diff.length }} 项变更
        <span v-if="!isUser"> · 涉及 {{ selected?.member_count }} 位成员</span>
      </p>
      <el-alert v-if="handover" type="warning" show-icon :closable="false" title="撤权后请核对交接" :description="handover" />
      <div class="ac-diffs">
        <div v-for="(item, i) in diff" :key="i">
          <span>{{ item.label }}<small>{{ item.code }}</small></span><b>{{ item.text }}</b>
        </div>
      </div>
      <template #footer>
        <el-button :disabled="saving" @click="reviewing = false">继续编辑</el-button>
        <el-button type="primary" :loading="saving" @click="save">确认保存</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowRight, Check, Edit, Key, Lock, Menu, Plus, Refresh, Search, SwitchButton, User, UserFilled } from '@element-plus/icons-vue'
import IdentityIcon from './system/permissions/IdentityIcon.vue'
import ShopGrid from './system/permissions/ShopGrid.vue'
import PermissionGrid from './system/permissions/PermissionGrid.vue'
import AccessCatalog from './system/permissions/AccessCatalog.vue'
import RecordEditor from './system/permissions/RecordEditor.vue'
import RoleDirectory from './system/permissions/RoleDirectory.vue'
import RoleMembers from './system/permissions/RoleMembers.vue'
import RoleAssignments from './system/permissions/RoleAssignments.vue'
import { roleLabel, roleTypes, roleInfo, describe, describeShops, setItem } from './system/permissions/policy'
import { useAccess } from './system/permissions/useAccess'
import './system/permissions/access.css'

const pages = {
  users: { title: '人员授权', create: '新增人员', icon: User },
  roles: { title: '角色管理', create: '新增角色', icon: UserFilled },
  permissions: { title: '权限目录', create: '新增权限', icon: Key },
  menus: { title: '菜单管理', create: '新增菜单', icon: Menu }
}
const { scope, sections, actor, tab, catalog, roles, menus, people, query, page, selected, original, draft,
  loading, loadingDetail, saving, error, detailError, editor, reviewing, isUser, diff, dirty,
  can, select, navigate, search, save, openEditor, edited, act } = useAccess()
const panel = ref('function')
const roleSearch = ref('')
watch(tab, () => { roleSearch.value = '' })
watch(selected, row => {
  if (!row) return
  if (!isUser.value) panel.value = row.purpose
  else if (panel.value === 'members') panel.value = 'function'
})
function onEdited (result) {
  if (tab.value === 'roles') roleSearch.value = ''
  edited(result)
}
const functions = computed(() => draft.value ? describe(catalog.value, roles.value, draft.value) : [])
const shopRows = state => describeShops(scope.value.shops || [], roles.value, state)
const shops = computed(() => draft.value ? shopRows(draft.value) : [])
const handover = computed(() => {
  if (!reviewing.value || !draft.value || !selected.value?.status) return ''
  const remaining = new Set(shops.value.filter(s => s.enabled).map(s => s.id))
  const messages = []
  for (const shop of shopRows(original.value)) {
    if (!shop.enabled || remaining.has(shop.id)) continue
    const rows = scope.value.handovers.filter(r => r.shop_id === shop.id &&
      (isUser.value ? r.user_id === selected.value.id : r.sole_role === selected.value.id))
    const sum = field => rows.reduce((n, r) => n + Number(r[field]), 0)
    if (rows.length) messages.push(shop.shop_name + ' · 当前或预约负责 ' + sum('skus') + ' 个 SKU，自动托管 ' + sum('managed') + ' 项')
  }
  return messages.length ? messages.join('。') + '。相关托管会暂停，SKU 归属不会自动变更，请到负责人分配页交接。' : ''
})
const hasAdmin = computed(() => isUser.value
  ? roles.value.some(r => r.code === 'admin' && r.status && draft.value?.role_ids.includes(r.id))
  : selected.value?.code === 'admin')
const canAssignSystem = computed(() => roles.value.some(r => r.purpose === 'function' && scope.value.assignable_roles?.includes(r.id)))
const hasSystem = state => roles.value.some(r => r.purpose === 'function' && state?.role_ids.includes(r.id))
const needsRole = computed(() => isUser.value && !scope.value.admin && !hasSystem(original.value) && !hasSystem(draft.value))
const reason = computed(() => {
  if (isUser.value && selected.value?.id === actor.value) return '自己的账号仅供查看'
  if (scope.value.admin) return ''
  if (!scope.value.level) return '未绑定有效角色，仅供查看'
  if (!isUser.value) return scope.value.protected_roles.includes(selected.value?.id)
    ? '存在同级、上级或超出管理范围的成员或角色，仅供查看' : ''
  if (selected.value?.account_type === 'ai') return '仅管理员可维护系统账号'
  if (needsRole.value && !canAssignSystem.value) return '没有可分配的下级角色，仅供查看'
  if (original.value?.role_ids.some(id => !roles.value.some(r => r.id === id && (r.purpose === 'shop' || r.authority_level > scope.value.level)))) {
    return '同级或上级人员仅供查看'
  }
  return ''
})
function roleHint (role) {
  if (reason.value) return reason.value
  if (!role.status && !original.value.role_ids.includes(role.id)) return '已停用，无法分配'
  if (scope.value.admin) return ''
  if (role.purpose !== 'shop' && role.authority_level <= scope.value.level) return '仅可分配下级角色'
  if (role.status && !scope.value.assignable_roles.includes(role.id)) return '此角色包含你没有的权限'
  if (role.permission_ids.some(id => !scope.value.allowed.includes(id))) return '此角色包含你没有的权限'
  return ''
}
function toggleRole (role) {
  if (saving.value || roleHint(role)) return
  const id = role.id
  const ids = draft.value.role_ids
  draft.value = { ...draft.value, role_ids: setItem(ids, id, !ids.includes(id)) }
}
</script>
