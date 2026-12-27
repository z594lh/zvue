<template>
  <div v-if="isAdmin" class="ac-note">管理员在权限管理中拥有全部管理权。下表显示业务权限码配置。</div>
  <div class="ac-filter">
    <div class="ac-tabs">
      <button v-for="(label,i) in filters" :key="label" :aria-pressed="i === mode" @click="mode = i">{{ label }} <b>{{ totals[i] }}</b></button>
    </div>
    <GroupControls v-model:module-id="moduleId" v-model:folded="collapsed" :groups="groups" :options="modules" />
    <el-input v-model="keyword" :prefix-icon="Search" clearable placeholder="搜索权限名称或权限码" />
  </div>
  <div ref="scroll" class="ac-scroll">
    <div class="matrix" :class="{personal:isUser}">
      <div class="line ac-thead">
        <span>权限名称</span><span>{{ isUser ? '角色来源' : '权限类型' }}</span><span>授权结果</span>
        <span>{{ isUser ? '个人设置' : '授予角色' }}</span>
      </div>
      <section v-for="g in groups" :key="g.id">
        <div class="ac-group">
          <button :aria-expanded="!collapsed.includes(g.id)" @click="fold(g.id)">
            <el-icon><ArrowRight v-if="collapsed.includes(g.id)" /><ArrowDown v-else /></el-icon>
            {{ g.label }} <small>{{ g.items.filter(r => r.enabled).length }} / {{ g.items.length }}</small>
          </button>
          <button v-if="!isUser && g.items.some(editable)" class="batch" @click="batch(g.items)">
            {{ g.items.filter(editable).every(r => r.enabled) ? '取消本组可选项' : '全选本组可选项' }}
          </button>
        </div>
        <template v-if="!collapsed.includes(g.id)">
          <div v-for="r in g.items" :key="r.id" class="line entry" :class="{changed:changed(r)}">
            <div class="ac-item" :title="r.description || r.name">{{ r.name }}<small>{{ r.code }}</small></div>
            <span class="source">{{ isUser ? source(r) : r.type === 'page' ? '页面' : '操作' }}</span>
            <span class="result" :class="{on:r.enabled,denied:r.mode === 'deny'}">
              <el-icon><CircleCheckFilled v-if="r.enabled"/><RemoveFilled v-else /></el-icon>
              {{ r.enabled ? '已授权' : r.mode === 'deny' ? '已拒绝' : '未授权' }}
            </span>
            <div class="control" :title="!disabled && !editable(r) ? '你未拥有此权限，无法修改' : ''">
              <div v-if="isUser" class="segment">
                <button v-for="(label,key) in modes" :key="key" :class="key" :aria-pressed="r.mode === key"
                        :disabled="!editable(r)" @click="emit('update:modelValue', overrides(modelValue,r.id,key))">{{ label }}</button>
              </div>
              <el-switch v-else :aria-label="r.name" :disabled="!editable(r)" :model-value="r.enabled" @change="batch([r])" />
            </div>
          </div>
        </template>
      </section>
    </div>
    <el-empty v-if="!groups.length" :image-size="72" description="没有符合条件的权限" />
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowRight, Search, CircleCheckFilled, RemoveFilled } from '@element-plus/icons-vue'
import GroupControls from './GroupControls.vue'
import { describe, filterPermission, grouped, overrides, setItem } from './policy'
const props = defineProps({ modelValue: Object, original: Object, scope: Object, catalog: Array, roles: Array,
  isUser: Boolean, disabled: Boolean, isAdmin: Boolean })
const emit = defineEmits(['update:modelValue'])
const modes = { inherit: '跟随角色', allow: '允许', deny: '拒绝' }
const filters = computed(() => {
  const tabs = ['全部', '已授权', props.isUser ? '个人设置' : '未授权']
  if (!props.scope.admin && !props.disabled) tabs.push('可分配')
  return tabs
})
const keyword = ref('')
const moduleId = ref(null)
const mode = ref(0)
const collapsed = ref([])
const scroll = ref(null)
const modules = computed(() => grouped(props.catalog))
const allowed = computed(() => new Set(props.scope.allowed))
const editable = r => !props.disabled && (props.scope.admin || allowed.value.has(r.id))
const source = r => r.source.join('、') || '—'
const changed = r => props.modelValue.grant_ids.includes(r.id) !== props.original.grant_ids.includes(r.id) ||
  props.modelValue.deny_ids?.includes(r.id) !== props.original.deny_ids?.includes(r.id)
const rows = computed(() => describe(props.catalog, props.roles, props.modelValue)
  .filter(r => filterPermission(r, keyword.value, moduleId.value ?? null)))
const match = (r, i) => {
  if (i === 1) return r.enabled
  if (i === 2) return props.isUser ? r.mode !== 'inherit' : !r.enabled
  if (i === 3) return allowed.value.has(r.id)
  return true
}
const totals = computed(() => filters.value.map((_, i) => rows.value.filter(r => match(r, i)).length))
const groups = computed(() => grouped(rows.value.filter(r => match(r, mode.value))))
watch(filters, list => { if (mode.value >= list.length) mode.value = 0 })
watch([mode, moduleId, keyword], () => { collapsed.value = []; scroll.value.scrollTop = 0 })
function fold (id) { collapsed.value = setItem(collapsed.value, id, !collapsed.value.includes(id)) }
function batch (items) {
  const list = items.filter(editable)
  const enable = !list.every(r => r.enabled)
  const ids = new Set(props.modelValue.grant_ids)
  for (const r of list) {
    if (enable) ids.add(r.id)
    else ids.delete(r.id)
  }
  emit('update:modelValue', { grant_ids: [...ids] })
}
</script>
<style scoped>
.matrix{min-width:615px}
.line{display:grid;grid-template-columns:minmax(208px,1.4fr) 1fr 110px 112px;align-items:center;gap:12px;padding:0 22px}
.personal .line{grid-template-columns:minmax(190px,1.5fr) minmax(92px,1fr) 90px 186px}
.line>:last-child{text-align:center}
.entry{min-height:59px;border-bottom:1px solid #eff2f7;padding-block:8px}
.entry:hover{background:#f9fbff}
.entry.changed{background:#f2f7ff;box-shadow:inset 3px 0 #426af1}
.source{font-size:13px;color:#64718a;overflow-wrap:anywhere}
.result{display:flex;align-items:center;gap:6px;font-size:13px;color:#8792a7}
.on{color:#008564}.denied{color:#cc4545}
.segment{display:inline-flex;padding:3px;border-radius:8px;background:#f1f4f9}
.segment button{border-radius:6px;padding:6px 11px;font-size:12px;line-height:16px;color:#636f83}
.segment button[aria-pressed=true]{color:#264ebd;background:white;font-weight:600;box-shadow:0 1px 4px #192f5624}
.segment .allow[aria-pressed=true]{color:#00765c}
.segment .deny[aria-pressed=true]{color:#c44141}
.segment button:not(:disabled):hover{color:#295cca}
.segment button:disabled{opacity:.68}
.ac-group .batch{font-size:12px;color:var(--ac-blue);margin-left:auto}
</style>
