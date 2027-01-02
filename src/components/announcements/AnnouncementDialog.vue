<template>
  <el-dialog :model-value="true" width="min(780px,94vw)" class="release-dialog" align-center append-to-body
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
    :title="history ? '更新日志' : item.title" @closed="emit('close')">
    <template #header>
      <div class="heading">
        <div class="symbol"><el-icon :size="23"><Bell /></el-icon></div>
        <div>
          <div class="kicker">{{ preview ? '发布预览' : history ? '网站公告' : '版本更新' }}
            <template v-if="!history"> · {{ item.version }} <span v-if="showDate"> · {{ publishedDay }} 发布</span></template>
          </div>
          <h2>{{ history ? '更新日志' : item.title }}</h2>
        </div>
      </div>
    </template>
    <section ref="body" class="reader" v-loading="busy">
      <el-alert v-if="error" :title="error" type="warning" :closable="false" show-icon />
      <template v-if="history">
        <div v-if="error" class="retry"><el-button @click="openHistory(page)">重试</el-button></div>
        <el-empty v-else-if="!busy && !list.length" description="暂无已发布的公告" />
        <button v-for="r in list" :key="r.id" class="entry" @click="openItem(r)">
          <div class="entry-date">{{ stamp(r.published_at).slice(0,10) }}</div>
          <div class="entry-info"><b>{{ r.title }}</b><small>{{ r.version }}</small></div>
          <span v-if="!r.read_at" class="dot">未读</span><span v-else>已读</span>
          <el-icon><ArrowRight /></el-icon>
        </button>
      </template>
      <template v-else>
        <AnnouncementContent :preview="preview" :brief="!expanded" :menus="menus" :text="expanded ? item.content : item.summary" @visit="visit" />
        <button class="switch" :disabled="busy || saving" @click="toggle">
          {{ expanded ? '返回更新摘要' : '查看完整更新内容' }}
          <el-icon><ArrowUp v-if="expanded"/><ArrowDown v-else /></el-icon>
        </button>
      </template>
    </section>
    <template #footer>
      <div class="bottom">
        <template v-if="history">
          <span>共 {{ total }} 篇</span>
          <el-pagination small background layout="prev,pager,next" :page-size="10" :total="total"
            :current-page="page" :pager-count="5" :disabled="busy" @current-change="openHistory" />
        </template>
        <template v-else-if="preview">
          <span>预览不会写入阅读记录，页面链接不跳转</span><el-button @click="emit('close')">关闭预览</el-button>
        </template>
        <template v-else>
          <button class="back" :disabled="busy || saving" @click="openHistory(page)">
            <el-icon><Clock /></el-icon> 历史更新
          </button>
          <div v-if="!item.read_at" class="actions">
            <el-button text :disabled="busy || saving" title="北京时间明天 0 点后，下次进入时再提醒" @click="respond('later')">稍后阅读</el-button>
            <el-button type="primary" :disabled="busy" :loading="saving" @click="respond('read')">我知道了</el-button>
          </div>
          <el-button v-else @click="emit('close')">关闭</el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>
<script setup>
import { computed, ref, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDown, ArrowUp, ArrowRight, Bell, Clock } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { detail, receipt, historyPage, failure, stamp } from '@/services/announcements'
import { announcementPaths } from './announcementMarkdown'
import AnnouncementContent from './AnnouncementContent.vue'

const props=defineProps({initial:Object, menus:Array, preview:Boolean})
const emit=defineEmits(['close','ack','refresh'])
const router=useRouter()
const item=ref(props.initial), history=ref(!props.initial), expanded=ref(false)
const body=ref(null), list=ref([]), total=ref(0), page=ref(1)
const error=ref(''), busy=ref(false), saving=ref(false)
const publishedDay=computed(()=>stamp(item.value?.published_at).slice(0,10))
const showDate=computed(()=>item.value?.published_at && item.value.version.replaceAll('.','-')!==publishedDay.value)
let revision=0
function top() { nextTick(()=>body.value?.scrollTo(0,0)) }
async function read(fetch, show) {
  const seq=++revision
  busy.value=true
  error.value=''
  try {
    const data=await fetch()
    if (seq===revision) { show(data); top() }
  } catch(e) {
    if(seq!==revision) return
    error.value=failure(e)
    if (e.response?.status===404) { history.value=true; list.value=[]; emit('refresh') }
    top()
  } finally { if(seq===revision) busy.value=false }
}
function openHistory(n) {
  history.value=true
  page.value=n
  list.value=[]
  read(()=>historyPage(n),data=>{ total.value=data.total; list.value=data.items })
}
function openItem(row) {
  read(()=>detail(row.id),data=>{ item.value=data; history.value=false; expanded.value=true })
}
function toggle() {
  if(!expanded.value && !item.value.content) return openItem(item.value)
  expanded.value=!expanded.value
  top()
}
async function respond(action) {
  if(saving.value || busy.value || props.preview) return
  const seq=++revision
  saving.value=true
  try {
    const data=await receipt(item.value,action)
    if(seq!==revision) return
    emit('ack',item.value.id,!!data.read_at)
    if(!data.read_at) ElMessage.success('今天不再自动提醒，可从右上角查看公告')
    emit('close')
  } catch(e) {
    if(seq!==revision) return
    error.value=failure(e)
    if([404,409].includes(e.response?.status)) {
      history.value=true
      list.value=[]
      emit('refresh')
    }
    top()
  } finally { saving.value=false }
}
function visit(path) {
  if(props.preview || saving.value || !announcementPaths(props.menus).has(path)) return
  router.push(path)
  emit('close')
}
if(history.value) openHistory(1)
onBeforeUnmount(()=>{revision++})
</script>
<style scoped>
:global(.el-dialog.release-dialog){padding:0;border-radius:18px;overflow:hidden;display:flex;flex-direction:column;max-height:86vh}
:global(.release-dialog>.el-dialog__header){padding:0}
:global(.release-dialog>.el-dialog__headerbtn){top:10px;right:10px}
:global(.release-dialog>.el-dialog__body){min-height:0;display:flex;flex-direction:column}
:global(.release-dialog>.el-dialog__footer){padding:0}
.heading{display:flex;align-items:center;gap:14px;padding:24px 50px 22px 28px;background:linear-gradient(110deg,#eef3ff,#f7faff 65%,#e9f8f7);border-bottom:1px solid #e2ebfa;overflow-wrap:anywhere}
.symbol{flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:14px;color:#fff;background:linear-gradient(135deg,#617fee,#3453cf);box-shadow:0 4px 12px #4668dd2b}
.kicker{color:#4862ae;font-size:12px;font-weight:600;margin-bottom:5px}
.kicker span{color:#687791;font-weight:400}
.heading h2{font-size:21px;line-height:1.4;color:#162f55;margin:0}
.reader{overflow:auto;overscroll-behavior:contain;padding:22px 28px;min-height:135px}
.reader .el-alert{margin-bottom:12px}
.bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid #e9eef6;padding:15px 28px;color:#697b94;font-size:13px}
.actions{display:flex;gap:8px}
.actions .el-button{border-radius:9px;margin:0;padding:0 16px;height:36px}
.actions .el-button--primary{background:#345bdb;border-color:#345bdb}
.actions .el-button--primary:hover{background:#294dc9}
.switch,.back,.entry{display:flex;align-items:center;gap:6px;cursor:pointer;font:inherit;border:none;background:none;color:#4263cf}
.switch{margin:18px auto 0;font-weight:600}
.back{color:#586b89}
.switch:hover,.back:hover{color:#173cb7}
.entry{padding:16px 8px;width:100%;gap:15px;border-bottom:1px solid #ecf0f6;text-align:left;font-size:13px;color:#72849a}
.entry:hover{background:#f6f9ff}
.entry-info{flex:1;overflow-wrap:anywhere;color:#233b61;font-size:15px}
.entry-info small{display:block;color:#718199;margin-top:5px}
.dot{color:#385bdb;background:#eef2ff;padding:3px 7px;border-radius:6px}
.retry{text-align:center}
@media(max-width:600px){.heading{padding:16px 38px 16px 15px}.heading h2{font-size:17px}.symbol{display:none}.reader{padding:14px}.bottom{padding:12px 14px}.actions .el-button{padding:0 9px}.entry{gap:7px}.entry-date{font-size:11px}}
</style>
