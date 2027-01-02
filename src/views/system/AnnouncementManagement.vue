<template>
  <main class="release-admin">
    <header>
      <div class="title"><el-icon><Bell /></el-icon><h1>更新公告</h1></div>
      <div>
        <el-button :icon="Refresh" :loading="busy" @click="load(page)">刷新</el-button>
        <el-button type="primary" :icon="Plus" :disabled="busy" @click="create">新建公告</el-button>
      </div>
    </header>
    <section class="panel">
      <div class="lead">
        <strong>公告列表 <small>{{ total }}</small></strong>
        <span>登录后只提醒最新一期 · 时间为北京时间</span>
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <el-table v-loading="busy" :data="rows" row-key="id" empty-text="暂无公告，点击右上角新建">
        <el-table-column label="公告标题 / 版本" min-width="255">
          <template #default="{row}">
            <button class="link" :disabled="busy" @click="open(row,'preview')">{{ row.title }}</button>
            <span class="version">{{ row.version }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="104"><template #default="{row}">
          <span class="badge" :class="row.state">{{ labels[row.state] }}</span>
        </template></el-table-column>
        <el-table-column label="首次发布" width="171"><template #default="{row}">{{ stamp(row.published_at) }}</template></el-table-column>
        <el-table-column label="最近编辑" width="171"><template #default="{row}">{{ stamp(row.updated_at) }}</template></el-table-column>
        <el-table-column label="操作" class-name="announcement-actions" width="262" :fixed="wide ? 'right' : false" align="right"><template #default="{row}">
          <el-button link type="primary" :disabled="busy" @click="open(row,'preview')">预览</el-button>
          <el-button link type="primary" :disabled="busy" @click="open(row,'edit')">编辑</el-button>
          <el-button v-if="row.published_at" link type="primary" :disabled="busy" @click="report=row">阅读统计</el-button>
          <el-button link :type="row.state==='published'?'danger':'primary'" :disabled="busy" @click="change(row)">
            {{ row.state==='published'?'撤回':row.state==='withdrawn'?'恢复发布':'发布' }}
          </el-button>
        </template></el-table-column>
      </el-table>
      <footer><el-pagination small background :current-page="page" :page-size="10" :total="total" layout="total,prev,pager,next"
        :disabled="busy" @current-change="load" /></footer>
    </section>
    <p class="info">新建公告先存为草稿，发布后所有登录人员可见。修订或恢复已发布的公告会保留阅读记录和首次发布时间。</p>
    <AnnouncementEditor v-if="edit" :row="edit" @close="edit=null" @saved="saved" @preview="preview=$event" />
    <AnnouncementDialog v-if="preview" :initial="preview" :menus="menus" preview @close="preview=null" />
    <AnnouncementReaders v-if="report" :row="report" @close="report=null" />
  </main>
</template>
<script setup>
import { ref, onDeactivated, onBeforeUnmount, onActivated } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { Bell, Plus, Refresh } from '@element-plus/icons-vue'
import {pageOptions as menus} from '@/services/profile/preferences'
import {adminPage, adminDetail, transition, failure, stamp} from '@/services/announcements'
import AnnouncementEditor from '@/components/announcements/AnnouncementEditor.vue'
import AnnouncementDialog from '@/components/announcements/AnnouncementDialog.vue'
import AnnouncementReaders from '@/components/announcements/AnnouncementReaders.vue'

const labels={draft:'草稿',published:'已发布',withdrawn:'已撤回'}
const rows=ref([]),total=ref(0),page=ref(1),error=ref(''),busy=ref(false)
const edit=ref(null),preview=ref(null),report=ref(null)
const layout=window.matchMedia('(min-width: 760px)')
const wide=ref(layout.matches)
const resize=()=>{ wide.value=layout.matches }
layout.addEventListener('change',resize)
onBeforeUnmount(()=>layout.removeEventListener('change',resize))
let revision=0, paused=false
async function load(n) {
  const seq=++revision
  busy.value=true
  error.value=''
  try {
    const data=await adminPage(n)
    if(seq!==revision) return
    page.value=n
    total.value=data.total
    rows.value=data.items
  } catch(e) {
    if(seq===revision){error.value=failure(e);rows.value=[];total.value=0}
  } finally { if(seq===revision) busy.value=false }
}
function create(){
  edit.value={state:'draft',version:'',title:'',summary:'',content:''}
}
async function open(row,action) {
  const seq=++revision
  busy.value=true
  try {
    const data=await adminDetail(row.id)
    if(seq!==revision)return
    if(action==='edit')edit.value=data
    else preview.value=data
  } catch(e) { if(seq===revision) ElMessage.error(failure(e)) }
  finally { if(seq===revision) busy.value=false }
}
function saved(row) {
  edit.value=null
  ElMessage.success(row.state==='draft'?'草稿已保存':'公告已更新')
  if(row.state==='published') window.dispatchEvent(new Event('announcements-changed'))
  load(1)
}
async function change(row) {
  const withdraw=row.state==='published'
  const action=withdraw?'撤回':row.state==='draft'?'发布':'恢复发布'
  const note=withdraw?'撤回后人员将无法继续查看。':row.state==='draft'?'发布后所有登录人员可见，下次进入 ERP 时提醒。':'保留原发布时间和阅读状态，不会重复提醒已读人员。'
  try { await ElMessageBox.confirm('确定'+action+'《'+row.title+'》？'+note,action+'公告',{confirmButtonText:'确认'+action,cancelButtonText:'取消',type:'warning'}) }
  catch {return}
  if(paused || busy.value)return
  busy.value=true
  try {
    await transition(row,withdraw?'withdraw':'publish')
    ElMessage.success('公告已'+action)
    window.dispatchEvent(new Event('announcements-changed'))
    if(!paused)await load(1)
  } catch(e){ ElMessage.error(failure(e)) }
  finally { busy.value=false }
}
function leave(){
  paused=true
  revision++
  busy.value=false
  edit.value=preview.value=report.value=null
}
onDeactivated(leave)
onBeforeUnmount(leave)
onActivated(()=>{if(paused){paused=false;load(page.value)}})
load(1)
</script>
<style scoped>
.release-admin{width:min(1440px,96%);margin:0 auto;padding:26px 10px;color:#192f51}
header,.lead,.title,footer{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
.title .el-icon{font-size:21px;background:#e4ecff;color:#345de3;border-radius:12px;padding:10px;box-sizing:content-box}
h1{font-size:23px}
.panel{background:white;margin-top:20px;border:1px solid #e0e8f4;border-radius:16px;padding:0 20px;box-shadow:0 6px 20px #23468705}
.lead{padding:20px 0}
.lead small,.badge{font-weight:500;font-size:12px;border-radius:6px;padding:4px 8px;white-space:nowrap;background:#eff3f9;color:#506281}
.lead small{margin-left:4px}
.lead span,.version,.info{font-size:13px;color:#6b7e97}
.badge.published{color:#087359;background:#e4f7ef}
.badge.draft{color:#956019;background:#fff3da}
.link{display:block;background:none;border:0;text-align:left;font-size:15px;font-weight:600;color:#213957;cursor:pointer;overflow-wrap:anywhere}
.link:hover{color:#3059da}
:deep(.announcement-actions .cell){display:flex;justify-content:flex-end;align-items:center;gap:14px}
:deep(.announcement-actions .el-button){margin:0}
.version{display:block;margin-top:4px}
:deep(.el-table){--el-table-header-bg-color:#f5f7fc;--el-table-border-color:#eef1f6;--el-table-header-text-color:#556983}
:deep(.el-table td.el-table__cell){padding:15px 0}
footer{padding:16px 0;justify-content:flex-end}
.info{margin:15px 6px;line-height:1.65}
@media(max-width:720px){.release-admin{width:100%;padding:15px 10px}.panel{padding:0 8px}}
</style>
