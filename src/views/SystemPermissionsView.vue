<template>
  <main class="access-page">
    <header class="ac-header">
      <div class="ac-title">
        <span class="ac-emblem"><el-icon><Lock /></el-icon></span>
        <h1>权限管理</h1>
        <span v-if="scope.level" class="ac-level">{{ scope.admin ? '管理员 · 全部权限' : scope.level + ' 级 · 仅可向下级分配已有权限' }}</span>
      </div>
      <div class="ac-tools">
        <el-button :icon="Refresh" :loading="loading" :disabled="saving" @click="navigate(tab)">刷新</el-button>
        <el-button v-if="can(tab) && !error && (scope.admin || (isUser && scope.assignable_roles.length))" type="primary" :icon="Plus" :disabled="loading || saving" @click="openEditor()">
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
          <el-input v-else v-model="roleSearch" :prefix-icon="Search" clearable placeholder="搜索角色或标识" />
        </div>
        <div v-loading="loading" class="ac-list">
          <button v-for="row in sideRows" :key="row.id" class="ac-person" :class="{active: selected?.id === row.id}"
                  :disabled="saving || loading" @click="row.id !== selected?.id && select(row)">
            <IdentityIcon :row="row" />
            <span class="ac-meta">
              <b>{{ row.nickname || row.username || row.name }} <small v-if="isUser && row.id === actor">我</small></b>
              <span>{{ isUser ? (row.account_type === 'ai' ? '系统执行账号' : row.roles.map(r => r.name).join('、') || '未分配角色') : (row.purpose === 'shop' ? '店铺角色 · ' : row.authority_level + ' 级 · ') + row.member_count + ' 位成员' }}</span>
            </span>
            <span v-if="!row.status" class="ac-inactive">停用</span>
            <el-icon v-else-if="selected?.id === row.id" class="ac-arrow"><ArrowRight /></el-icon>
          </button>
          <el-empty v-if="!loading && !sideRows.length" :image-size="68" description="暂无匹配结果" />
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
                  <span v-else>{{ selected.purpose === 'shop' ? '店铺角色' : selected.authority_level + ' 级' }} · {{ selected.member_count }} 位成员</span>
                </div>
              </div>
            </div>
            <div class="ac-tools">
              <el-button v-if="!isUser && scope.admin" :icon="Edit" @click="openEditor(selected)">编辑角色</el-button>
              <el-button v-if="!isUser && scope.admin && selected.code !== 'admin'" text type="danger" @click="act(selected)">删除角色</el-button>
              <el-button v-if="isUser && !reason && (scope.admin || original?.role_ids.length) && (draft || selected.account_type === 'ai')" :icon="selected.status ? SwitchButton : Check"
                         :disabled="saving" @click="act(selected)">{{ selected.status ? '停用账号' : '启用账号' }}</el-button>
            </div>
          </div>
          <el-alert v-if="detailError" :title="detailError" type="error" :closable="false">
            <el-button link @click="select(selected)">重试</el-button>
          </el-alert>
          <el-empty v-else-if="selected.account_type === 'ai'" description="AI 运营账号仅用于托管执行和操作留痕，无需分配登录权限。" />
          <template v-else-if="draft">
            <div v-if="isUser" class="ac-roles">
              <el-radio-group v-model="accessTab" size="small">
                <el-radio-button value="shop">店铺权限</el-radio-button>
                <el-radio-button value="function">功能权限</el-radio-button>
              </el-radio-group>
              <strong>分配角色</strong>
              <template v-if="roles.length">
                <button v-for="r in roles.filter(item => item.purpose === accessTab)" :key="r.id" type="button" :aria-pressed="draft.role_ids.includes(r.id)"
                        :title="roleHint(r)" :disabled="!!roleHint(r) || (!r.status && !draft.role_ids.includes(r.id) && !original.role_ids.includes(r.id)) || saving"
                        @click="toggleRole(r.id)">
                  <el-icon v-if="draft.role_ids.includes(r.id)"><Check /></el-icon>{{ r.name }}{{ r.purpose === 'shop' ? '' : ' · ' + r.authority_level + ' 级' }}{{ r.status ? '' : ' · 已停用' }}
                </button>
              </template>
              <span v-else>尚无角色</span>
            </div>
            <p v-else-if="selected.description" class="ac-description">{{ selected.description }}</p>
            <ShopGrid v-if="isUser ? accessTab === 'shop' : selected.purpose === 'shop'" v-model="draft"
              :shops="scope.shops" :roles="roles" :admin="hasAdmin" :disabled="saving || !!reason || needsRole" />
            <PermissionGrid v-else :scope="scope" :key="tab + selected.id"
                            v-model="draft" :is-user="isUser" :roles="roles" :catalog="catalog" :original="original"
                            :is-admin="hasAdmin" :disabled="saving || !!reason || needsRole" />
            <footer class="ac-save">
              <span v-if="reason" class="ac-readonly"><el-icon><Lock /></el-icon> {{ reason }}</span>
              <span v-else-if="needsRole">请先选择下级角色，再调整个人权限</span>
              <span v-else-if="dirty">有 <b>{{ diff.length }}</b> 项修改尚未保存</span>
              <span v-else>{{ !selected.status ? '当前已停用，启用后按配置生效' : isUser ? '个人设置优先于角色授权' : '角色权限适用于所有关联成员' }}</span>
              <div>
                <el-button :disabled="!dirty || saving" @click="draft = original">撤销修改</el-button>
                <el-button type="primary" :disabled="!dirty || saving || needsRole" @click="reviewing = true">保存修改</el-button>
              </div>
            </footer>
          </template>
        </template>
        <el-empty v-else-if="!loading" description="请选择左侧条目" />
      </section>
    </div>
    <AccessCatalog v-else-if="can(tab)" :key="tab" :kind="tab" :catalog="catalog" :menus="menus"
                   :readonly="!scope.admin" :busy="loading || saving" @edit="openEditor" @remove="act" />
    <div v-else v-loading="loading" class="ac-blank" />
    <RecordEditor v-if="editor" :editor="editor" :has-ai="people.has_ai_account || !scope.admin" :menus="menus"
                  :catalog="catalog" :can-bind="can('permissions')" @cancel="editor = null" @saved="edited" />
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
import { setItem } from './system/permissions/policy'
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
const accessTab = ref('shop')
const roleSearch = ref('')
watch(tab, () => { roleSearch.value = '' })
const sideRows = computed(() => isUser.value ? people.value.list :
  roles.value.filter(r => (r.name + r.code).toLowerCase().includes(roleSearch.value.trim().toLowerCase())))
const handover = computed(() => {
  if (!reviewing.value || !draft.value || !selected.value?.status) return ''
  function allowed (v, id) {
    if (!isUser.value) return v.shop_ids.includes(id)
    const active = roles.value.filter(r => r.status && v.role_ids.includes(r.id))
    return active.some(r => r.code === 'admin') || (!v.deny_shop_ids.includes(id) &&
      (v.shop_ids.includes(id) || active.some(r => r.shop_ids.includes(id))))
  }
  const messages = []
  for (const shop of scope.value.shops || []) {
    if (!allowed(original.value, shop.id) || allowed(draft.value, shop.id)) continue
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
const needsRole = computed(() => isUser.value && !scope.value.admin && !original.value?.role_ids.length && !draft.value?.role_ids.length)
const reason = computed(() => {
  if (isUser.value && selected.value?.id === actor.value) return '自己的账号仅供查看'
  if (scope.value.admin) return ''
  if (!scope.value.level) return '未绑定有效角色，仅供查看'
  if (!isUser.value) return scope.value.protected_roles.includes(selected.value?.id)
    ? '角色或其成员包含同级、上级，无法修改' : ''
  if (selected.value?.account_type === 'ai') return '仅管理员可维护系统账号'
  if (needsRole.value && !scope.value.assignable_roles.length) return '没有可分配的下级角色，仅供查看'
  if (original.value?.role_ids.some(id => !roles.value.some(r => r.id === id && (r.purpose === 'shop' || r.authority_level > scope.value.level)))) {
    return '同级或上级人员仅供查看'
  }
  return ''
})
function roleHint (role) {
  if (reason.value) return reason.value
  if (scope.value.admin) return ''
  if (role.purpose !== 'shop' && role.authority_level <= scope.value.level) return '仅可分配下级角色'
  if (role.status && !scope.value.assignable_roles.includes(role.id)) return '此角色包含你没有的权限'
  if (role.permission_ids.some(id => !scope.value.allowed.includes(id))) return '此角色包含你没有的权限'
  return ''
}
function toggleRole (id) {
  const ids = draft.value.role_ids
  draft.value = { ...draft.value, role_ids: setItem(ids, id, !ids.includes(id)) }
}
</script>
