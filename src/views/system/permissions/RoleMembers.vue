<template>
  <section class="members">
    <header>
      <el-input v-model="keyword" :prefix-icon="Search" placeholder="搜索昵称或用户名" maxlength="100" clearable />
      <span>只显示可见成员，含已停用账号。请到「人员授权」调整归属。</span>
    </header>
    <div v-loading="busy" class="ac-scroll">
      <el-alert v-if="error" type="error" :title="error" :closable="false">
        <el-button link @click="load()">重试</el-button>
      </el-alert>
      <article v-for="person in rows" :key="person.id">
        <IdentityIcon :row="person" />
        <div class="ac-meta">
          <b>{{ person.nickname || person.username }}</b><span>@{{ person.username }}</span>
        </div>
        <span class="ac-status" :class="{off: !person.status}">{{ person.status ? '已启用' : '已停用' }}</span>
      </article>
      <el-empty v-if="!busy && !error && !rows.length" :description="keyword.trim() ? '没有匹配的成员' : '暂无可见成员'" :image-size="68" />
    </div>
    <el-pagination v-if="total > size" small :disabled="busy" layout="total, prev, pager, next"
                   :total="total" :page-size="size" :current-page="page" :pager-count="5" @current-change="load" />
  </section>
</template>
<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { access, errorText } from '@/services/system/access'
import IdentityIcon from './IdentityIcon.vue'
const props = defineProps({ roleId: { type: Number, required: true } })
const keyword = ref('')
const page = ref(1)
const size = 10
const rows = ref([])
const total = ref(0)
const busy = ref(false)
const error = ref('')
let request
let timer
function cancel () {
  clearTimeout(timer)
  request?.abort()
}
async function load (next = 1) {
  cancel()
  request = new AbortController()
  const { signal } = request
  busy.value = true
  error.value = ''
  rows.value = []
  try {
    const data = await access.members(props.roleId, { page: next, page_size: size, keyword: keyword.value.trim() }, signal)
    if (signal.aborted) return
    if (next > 1 && !data.list.length) return load()
    rows.value = data.list
    total.value = data.total
    page.value = next
  } catch (e) {
    if (!signal.aborted) { error.value = errorText(e); total.value = 0 }
  } finally {
    if (!signal.aborted) busy.value = false
  }
}
watch(keyword, () => {
  cancel()
  busy.value = true
  rows.value = []
  total.value = 0
  timer = setTimeout(load, 220)
})
onMounted(load)
onBeforeUnmount(cancel)
</script>
<style scoped>
.members{display:flex;flex-direction:column;flex:1;min-height:0;padding:0 22px 12px}
header,article{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--ac-line)}
header{flex-wrap:wrap;color:#657694;font-size:12px}
.el-input{width:248px}
article{padding-inline:6px}
.el-pagination{justify-content:flex-end;margin-top:10px}
</style>
