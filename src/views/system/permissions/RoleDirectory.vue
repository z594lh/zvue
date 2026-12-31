<template>
  <section v-for="group in groups" :key="group.key" :class="['directory',group.key]">
    <header class="ac-fold-row">
      <button type="button" :aria-expanded="group.open" :disabled="disabled" @click="fold(group)">
        <el-icon><ArrowDown v-if="group.open" /><ArrowRight v-else /></el-icon>
        {{ group.label }} <small>{{ group.count }}</small>
      </button>
      <el-button v-if="admin" text size="small" :disabled="disabled" :icon="Plus"
                 :aria-label="'新增' + group.label" @click="$emit('create',group.key)">新增</el-button>
    </header>
    <template v-if="group.open">
      <p v-if="group.pinned">当前查看 · 不在搜索结果中</p>
      <button v-for="row in group.items" :key="row.id" type="button" class="ac-person"
              :ref="el => trackSelection(el, row.id)" :aria-pressed="selected === row.id" :class="{active:selected === row.id}"
              :disabled="disabled" @click="selected !== row.id && $emit('select',row)">
        <IdentityIcon :row="row" />
        <span class="ac-meta">
          <b>{{ row.name }}</b>
          <span>{{ roleInfo(row) }} · {{ row.member_count }} 位{{ admin ? '' : '可见' }}成员</span>
        </span>
        <span v-if="!row.status" class="ac-inactive">停用</span>
        <el-icon v-else-if="selected === row.id" class="ac-arrow"><ArrowRight /></el-icon>
      </button>
      <p v-if="!group.items.length">{{ keyword.trim() ? '没有匹配结果' : '暂无' + group.label }}</p>
    </template>
  </section>
</template>
<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { ArrowDown, ArrowRight, Plus } from '@element-plus/icons-vue'
import IdentityIcon from './IdentityIcon.vue'
import { roleTypes, roleInfo, matchesRole, setItem } from './policy'
const props = defineProps({ roles: Array, selected: Number, keyword: String, admin: Boolean, disabled: Boolean })
const emit = defineEmits(['create', 'select'])
const collapsed = ref([])
const current = computed(() => props.roles.find(r => r.id === props.selected))
const groups = computed(() => roleTypes.map(type => {
  const active = current.value?.purpose === type.key
  const matches = props.roles.filter(r => r.purpose === type.key && matchesRole(r, props.keyword))
  const pinned = active && !matches.includes(current.value)
  return {
    ...type, active, pinned, count: matches.length,
    open: active || !collapsed.value.includes(type.key),
    items: pinned ? [current.value, ...matches] : matches
  }
}))
let activeButton
function trackSelection (el, id) {
  if (id === props.selected) activeButton = el
}
watch(() => props.keyword, value => {
  collapsed.value = value.trim() ? [] : roleTypes.map(type => type.key)
}, { immediate: true })
// 定位只滚动左侧目录，避免将整个页面或右侧明细拉回顶部。
watch([current, () => props.keyword], async ([row, keyword]) => {
  if (!row || keyword.trim()) return
  await nextTick()
  const list = activeButton?.closest('.ac-list')
  if (!list) return
  const bounds = list.getBoundingClientRect()
  const button = activeButton.getBoundingClientRect()
  if (button.top < bounds.top) list.scrollTop += button.top - bounds.top
  else if (button.bottom > bounds.bottom) list.scrollTop += button.bottom - bounds.bottom
}, { immediate: true })
function fold (group) {
  // 收起当前组也要经过原有的未保存修改确认，取消时保持选中项展开。
  collapsed.value = setItem(collapsed.value, group.key, group.open)
  if (group.active) emit('select', null)
}
</script>
<style scoped>
.directory + .directory{margin-top:10px;padding-top:10px;border-top:1px solid var(--ac-line)}
header,header>button:first-child{display:flex;align-items:center}
header{padding:3px 3px 3px 6px}
header>button:first-child{flex:1;min-width:0;white-space:nowrap;background:none;border:none;gap:7px;color:#526481;cursor:pointer;font-size:13px;font-weight:600;padding:7px 0}
small,p{font-size:12px;color:#74849e}
p{padding-left:24px}
.shop .ac-person.active{background:#ebfaf7;color:#086e68;border-color:#b9e9df}
.shop .ac-arrow,.shop .el-button{color:#087974}
</style>
