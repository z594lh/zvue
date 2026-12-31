<template>
  <section class="ac-card ac-main">
    <div class="ac-filter">
      <strong>{{ isMenu ? '菜单结构' : '权限目录' }} <span class="ac-count">{{ count }}</span></strong>
      <span v-if="readonly">仅管理员可修改</span>
      <GroupControls v-model:module-id="moduleId" v-model:folded="folded" :groups="groups" :options="modules" />
      <el-input v-model="keyword" :prefix-icon="Search" clearable :placeholder="isMenu ? '搜索菜单或路径' : '搜索模块、名称或权限码'" />
    </div>
    <div ref="scroll" v-loading="busy" class="ac-scroll">
      <div class="directory">
        <div class="row ac-thead">
          <span>{{ isMenu ? '菜单名称 / 路径' : '权限名称 / 权限码' }}</span>
          <span>{{ isMenu ? '访问权限' : '说明' }}</span>
          <span>{{ isMenu ? '排序' : '类型' }}</span>
          <span v-if="isMenu">状态</span><span v-if="!readonly" class="actions">操作</span>
        </div>
        <section v-for="g in groups" :key="g.id">
          <div class="ac-group">
            <button :aria-expanded="!folded.includes(g.id)" @click="folded = setItem(folded,g.id,!folded.includes(g.id))">
              <el-icon><ArrowRight v-if="folded.includes(g.id)" /><ArrowDown v-else /></el-icon>
              {{ g.label }} <small>{{ g.items.length }}</small>
            </button>
            <span v-if="isMenu && g.parent" class="parent">{{ g.parent.status ? '启用' : '停用' }} · 排序 {{ g.parent.sort_order }} · {{ g.parent.permission_name || '未绑定权限' }}</span>
            <div v-if="g.parent && !readonly" class="actions">
              <el-button link type="primary" @click="$emit('edit',g.parent)">编辑</el-button>
              <el-button link type="danger" @click="$emit('remove',g.parent)">删除</el-button>
            </div>
          </div>
          <template v-if="!folded.includes(g.id)">
            <div v-for="row in g.items" :key="row.id" class="row item">
              <div class="ac-item">{{ row.name || row.label }}<small>{{ row.code || row.path }}</small></div>
              <span>{{ isMenu ? row.permission_name || '未绑定权限' : row.description || '—' }}</span>
              <span>{{ isMenu ? row.sort_order : row.type === 'page' ? '页面' : '操作' }}</span>
              <span v-if="isMenu">{{ row.status ? '启用' : '停用' }}</span>
              <div v-if="!readonly" class="actions">
                <el-button link type="primary" @click="$emit('edit',row)">编辑</el-button>
                <el-button link type="danger" @click="$emit('remove',row)">删除</el-button>
              </div>
            </div>
          </template>
        </section>
      </div>
      <el-empty v-if="!groups.length" description="暂无匹配结果" />
    </div>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { Search, ArrowRight, ArrowDown } from '@element-plus/icons-vue'
import { useGroupFolding } from './useGroupFolding'
import GroupControls from './GroupControls.vue'
import { filterPermission, grouped, setItem } from './policy'
const props = defineProps({ kind: String, catalog: Array, menus: Array, busy: Boolean, readonly: Boolean })
defineEmits(['edit', 'remove'])
const isMenu = computed(() => props.kind === 'menus')
const keyword = ref('')
const moduleId = ref(null)
const scroll = ref(null)
const menuGroups = computed(() => {
  const parents = new Map(props.menus.filter(r => !r.parent_id).map(parent => [
    parent.id, { parent, label: parent.label, id: parent.id, items: [] }
  ]))
  const other = { id: -1, label: '未匹配上级', items: [] }
  for (const item of props.menus) {
    if (item.parent_id) (parents.get(item.parent_id) || other).items.push(item)
  }
  return other.items.length ? [...parents.values(), other] : [...parents.values()]
})
const modules = computed(() => isMenu.value ? menuGroups.value : grouped(props.catalog))
const groups = computed(() => {
  if (!isMenu.value) return grouped(props.catalog.filter(r => filterPermission(r, keyword.value, moduleId.value)))
  const match = r => [r.label, r.path, r.permission_name, r.permission_code].join(' ').toLowerCase().includes(keyword.value.trim().toLowerCase())
  return menuGroups.value
    .filter(g => moduleId.value === null || g.id === moduleId.value)
    .map(g => (g.parent && match(g.parent)) ? g : { ...g, items: g.items.filter(match) })
    .filter(g => g.items.length || (g.parent && match(g.parent)))
})
const folded = useGroupFolding(groups, keyword, moduleId, scroll)
const count = computed(() => groups.value.reduce((n, g) => n + g.items.length + (g.parent ? 1 : 0), 0))
const columns = computed(() => 'minmax(220px,1fr) 1.6fr 68px' + (isMenu.value ? ' 68px' : '') + (props.readonly ? '' : ' auto'))
</script>
<style scoped>
.directory{min-width:680px}
.row{display:grid;grid-template-columns:v-bind(columns);align-items:center;padding:0 22px;gap:16px}
.item{padding-block:12px;border-bottom:1px solid #edf0f6;color:#67748a;overflow-wrap:anywhere;font-size:13px}
.item:hover{background:#f9fbff}
.actions{display:flex;align-items:center;justify-content:center;flex:none;width:100px;gap:12px;white-space:nowrap}
.actions .el-button+.el-button{margin-left:0}
.ac-group .actions{margin-left:auto}
.parent{min-width:0;overflow-wrap:anywhere;font-size:12px;color:#718198}
</style>
