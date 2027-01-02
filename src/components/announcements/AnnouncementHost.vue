<template>
  <button type="button" class="bulletin" :class="{unread}" @click="showHistory" title="更新公告"
    :aria-label="unread ? '更新公告，有未读更新' : '更新公告'">
    <el-icon :size="19"><Bell /></el-icon>
  </button>
  <AnnouncementDialog v-if="panel" :initial="panel.item" :menus="menus"
    @close="panel=null" @ack="onReceipt" @refresh="refresh(false)" />
</template>
<script setup>
import { ref, shallowRef, onMounted, onBeforeUnmount, defineAsyncComponent, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Bell } from '@element-plus/icons-vue'
import { latest } from '@/services/announcements'

defineProps({ menus:Array })
const loadDialog = () => import('./AnnouncementDialog.vue')
const AnnouncementDialog = defineAsyncComponent(loadDialog)
const panel = shallowRef(null)
const unread = ref(false)
const route = useRoute()
let revision = 0, activeId, interacted = false
const started = Date.now()
const interacting = () => { interacted = true }
function showHistory() {
  interacted = true
  panel.value = { item:null }
  refresh(false)
}
function onReceipt(id, read) {
  if (id === activeId) unread.value = !read
  else refresh(false)
}
async function refresh(auto) {
  const seq = ++revision
  try {
    const item = await latest()
    if (seq !== revision) return
    activeId = item?.id
    unread.value = !!item && !item.read_at
    // 迟到的通知只显示红点，避免打断已经开始的操作。
    if (!auto || !item?.summary || interacted || document.hidden) return
    await loadDialog()
    if (seq===revision && !interacted && !document.hidden && Date.now() - started < 5000 &&
        ![...document.querySelectorAll('.el-overlay')].some(el=>el.getClientRects().length)) {
      panel.value = { item }
    }
  } catch {
    // 检查失败不能影响进入 ERP，手动打开历史可重新加载。HTTP 5xx 已由异常中心收集。
  }
}
function changed() { refresh(false) }
function reset() {
  revision++
  panel.value = null
  unread.value = false
  interacted = true
}
function storage(e) { if (e.key === 'auth_token' || !e.key) reset() }
watch(() => route.fullPath, () => { interacted = true; panel.value = null })
onMounted(() => {
  window.addEventListener('pointerdown', interacting, {once:true})
  window.addEventListener('keydown', interacting, {once:true})
  window.addEventListener('storage', storage)
  window.addEventListener('announcements-changed', changed)
  refresh(true)
})
onBeforeUnmount(() => {
  reset()
  window.removeEventListener('pointerdown', interacting)
  window.removeEventListener('keydown', interacting)
  window.removeEventListener('storage', storage)
  window.removeEventListener('announcements-changed', changed)
})
</script>
<style scoped>
.bulletin{position:relative;display:grid;place-items:center;color:#526683;background:none;border:0;width:34px;height:34px;border-radius:10px;cursor:pointer;margin-right:6px}
.bulletin:hover,.bulletin:focus-visible{background:#eff4ff;color:#315ad9}
.unread:after{content:'';width:7px;height:7px;position:absolute;right:5px;top:5px;border-radius:50%;background:#ef5454;box-shadow:0 0 0 2px white}
</style>
