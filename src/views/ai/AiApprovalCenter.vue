<template>
  <main class="approvals">
    <header>
      <div><h1>AI 行动审批</h1><span>个人助手与每日托管 · 北京时间</span></div>
      <div><span v-if="report.now">更新于 {{ time(report.now) }}</span> <el-button :icon="Refresh" :loading="loading" @click="load()">刷新</el-button></div>
    </header>
    <section class="numbers">
      <button v-for="card in cards" :key="card.key" :class="[card.key,{active:activeCard===card.key}]" @click="chooseCard(card)">
        <el-icon><component :is="card.icon"/></el-icon>
        <div>{{ card.title }}<strong>{{ report.stats?.[card.key] ?? '—' }}</strong></div>
      </button>
    </section>
    <section class="sheet">
      <div class="tabs">
        <button v-for="(label,key) in labels" :key="key" :class="{selected:q.status===key}" @click="changeStatus(key)">{{ label }}</button>
      </div>
      <div class="filters">
        <el-input v-model="q.q" clearable placeholder="商品名、ASIN、SKU 或方案编号" :prefix-icon="Search" @keyup.enter="search" @clear="search"/>
        <el-select v-model="q.shop_id" clearable placeholder="全部店铺" @change="search"><el-option v-for="(name,id) in report.shops" :key="id" :value="id" :label="name"/></el-select>
        <el-select v-model="q.source" clearable placeholder="全部来源" @change="search"><el-option value="daily" label="每日托管"/><el-option value="personal" label="个人助手"/></el-select>
        <el-select v-model="q.kind" clearable filterable placeholder="全部行动" @change="search"><el-option v-for="(name,key) in report.kinds" :key="key" :value="key" :label="name"/></el-select>
        <el-select v-model="q.risk" clearable placeholder="风险等级" @change="search"><el-option v-for="k in ['低','中','高']" :key="k" :label="k+'风险'" :value="k"/></el-select>
        <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" start-placeholder="近 7 天" end-placeholder="今天" range-separator="至" @change="q.today='';search()"/>
        <el-button type="primary" @click="search">查询</el-button><el-button @click="reset">重置</el-button>
      </div>
      <div class="toolbar">
        <div><strong>{{ report.total || 0 }} 个方案</strong> 
          <el-tag v-if="q.today" closable @close="q.today='';search()">今日回读一致</el-tag>
          <el-tag v-if="q.stale" closable type="warning" @close="q.stale='';search()">超过 2 小时</el-tag>
          <span v-if="q.status==='pending' && report.can_approve">勾选仅包含符合筛选条件的待办。超时或高风险项请进详情执行。</span>
        </div>
        <div v-if="q.status==='pending' && report.can_approve">
          <span>已选 {{ chosen.length }} 个方案 · {{ count }} 项</span>
          <el-button :disabled="!count || busy || loading" @click="prepare('reject')">批量拒绝</el-button>
          <el-button type="primary" :disabled="!safe || busy || loading" @click="prepare('execute')">批量执行</el-button>
        </div>
      </div>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <el-table ref="table" v-loading="loading || busy" :data="report.items || []" row-key="plan_id" @selection-change="value=>chosen=value"
        @sort-change="sort" :default-sort="{prop:'completed_at',order:'descending'}" empty-text="当前条件下没有审批方案">
        <el-table-column v-if="q.status==='pending' && report.can_approve" type="selection" width="44" :selectable="row=>eligible(row).length>0"/>
        <el-table-column label="商品 / 店铺" min-width="212" show-overflow-tooltip>
          <template #default="{row}"><b>{{ row.name }}</b><small>{{ row.shop_name }} · {{ row.asin }}</small><small>{{ row.sku }}</small></template>
        </el-table-column>
        <el-table-column label="来源" width="115"><template #default="{row}">{{ sourceName(row.source) }}<small>#{{ row.plan_id }}</small></template></el-table-column>
        <el-table-column label="建议行动" min-width="266">
          <template #default="{row}"><div v-for="a in matches(row).slice(0,2)" :key="a.action_id" class="line">
            <i :class="{high:a.risk==='高'}">{{ a.risk }}风险</i>{{ a.label }}
          </div><small v-if="matches(row).length>2">另有 {{ matches(row).length-2 }} 项</small></template>
        </el-table-column>
        <el-table-column label="生成时间" width="185" prop="completed_at" sortable="custom"><template #default="{row}">{{ time(row.completed_at) }}
          <small v-if="row.actions.some(a=>a.status==='pending')" :class="row.freshness">{{ age(row) }}</small></template></el-table-column>
        <el-table-column label="方案进度" min-width="178"><template #default="{row}">
          <span v-for="s in progress(row)" :key="s.key" :class="['status',s.key]">{{ s.label }} {{ s.n }}</span>
        </template></el-table-column>
        <el-table-column label="操作" width="95" fixed="right" align="center"><template #default="{row}">
          <el-button link type="primary" @click="open(row)">{{ eligible(row).length?'审核':'详情' }} ›</el-button>
        </template></el-table-column>
      </el-table>
      <footer><span>待确认与超时按当前可审批方案统计。执行以今日回读一致为准，异常按所选生成日期统计。</span>
        <el-pagination v-model:current-page="q.page" :total="report.total || 0" :page-size="20" layout="prev,pager,next" @current-change="load()"/>
      </footer>
    </section>

    <el-drawer v-model="visible" append-to-body destroy-on-close size="min(860px,95vw)" :close-on-click-modal="false" @closed="closeDetail">
      <template #header><strong>审批详情 · #{{ current?.plan_id }}</strong>
        <el-switch v-model="autoNext" active-text="处理后自动下一条"/>
        <el-button :disabled="at<=0" @click="move(-1)">上一条</el-button>
        <el-button :disabled="at<0 || at>=report.total-1" @click="move(1)">下一条</el-button>
      </template>
      <section class="detail" v-loading="reading">
        <el-alert v-if="detailError" type="error" :title="detailError" :closable="false"/>
        <template v-if="detail">
          <div class="heading"><b>{{ detail.product.product_name || detail.product.sku }} · {{ detail.product.asin }}</b>
            <el-button link type="primary" @click="chat">原对话 ↗</el-button>
            <el-button v-if="detail.can_recheck" plain type="primary" :loading="checking" @click="recheck">重新分析</el-button>
          </div>
          <small>{{ sourceName(detail.source) }} · {{ detail.product.shop_name }} · {{ detail.product.sku }} · 报告截至 {{ detail.report_date }} · {{ time(detail.completed_at) }} 生成</small>
          <div v-for="link in detail.related" :key="link.id" class="related">
            <el-button v-if="link.origin_plan_id!==detail.plan_id" link type="primary" @click="open({plan_id:link.origin_plan_id,source:link.origin_source})">原方案 #{{ link.origin_plan_id }}</el-button>
            <el-button v-else-if="link.plan_id && link.status==='completed'" link type="primary" @click="open({plan_id:link.plan_id,source:'personal'})">复查方案 #{{ link.plan_id }}</el-button>
            <el-button link @click="personal(link.conversation_id)">查看复查对话 · 任务 #{{ link.id }} {{ taskLabel(link.status) }} ↗</el-button>
          </div>
          <p>{{ detail.result.summary }}</p>
          <AiActionConfirmation :key="detail.plan_id" :daily="detail.source==='daily'" :current="report.can_approve" enabled
            :task="{plan_id:detail.plan_id,product:detail.product,result:{plan:detail.result}}" :worker-online="detail.worker_online" @updated="reviewed"/>
          <details v-if="other.length"><summary>托管自动处理与观察项（{{ other.length }}）</summary>
            <p v-for="a in other" :key="a.action_id">{{ a.label }} · {{ a.mode==='change'?executionLabel(a):'观察' }}<br>{{ a.reason }}</p>
          </details>
          <details><summary>分析依据与历史复盘</summary>
            <p v-for="a in detail.result.actions" :key="a.action_id">{{ a.label }} · {{ a.reason }}<br>{{ a.evidence_refs?.join('、') }}</p>
            <p v-for="(note,i) in detail.result.notes" :key="i">{{ note }}</p>
            <pre>{{ JSON.stringify({evidence:detail.evidence,reviews:detail.result.history_reviews},null,2) }}</pre>
          </details>
          <el-button v-if="detail.run_id" link type="primary" @click="run=detail.run_id">查看完整托管分析与回读 ↗</el-button>
        </template>
      </section>
    </el-drawer>
    <ApprovalDecision ref="decisionBox"/>
    <el-dialog v-model="results" title="批量审批结果" append-to-body width="min(640px,94vw)">
      <p v-for="r in outcomes" :key="r.plan_id">#{{ r.plan_id }} · {{ r.ok ? (r.decision.reused?'已有相同决策':r.decision.task_id?'已入队，等待执行':'已拒绝') : r.error }}</p>
    </el-dialog>
    <OperatorConversation ref="operator" @detail="item=>run=item.id"/>
    <el-dialog :model-value="!!run" title="托管优化详情" append-to-body destroy-on-close width="min(1380px,95vw)" @close="run=null">
      <AiOperationDetail v-if="run" :run-id="run" source="daily" @reviewed="load()" @open-chat="info=>openOperator({id:info.managed_id,asin:info.asin})"/>
    </el-dialog>
  </main>
</template>
<script setup>
import {ref,reactive,computed,onMounted,onActivated,onDeactivated,onBeforeUnmount} from 'vue'
import {Refresh,Search,Clock,Finished,Warning,DocumentChecked} from '@element-plus/icons-vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {listApprovals,approvalDetail,approvalBatch,recheckPlan,token,failure,notifyApproval} from '@/services/ai/approvals'
import {conversationTime as time} from '@/utils/aiOperationConversation'
import {openSession,minimize} from '@/components/ai/conversation/assistant'
import AiActionConfirmation from '@/components/AiActionConfirmation.vue'
import ApprovalDecision from '@/components/ai/approvals/ApprovalDecision.vue'
import AiOperationDetail from '@/components/AiOperationDetail.vue'
import OperatorConversation from '@/components/ai/conversation/OperatorConversation.vue'
const labels={pending:'待确认',running:'执行中',executed:'已执行',rejected:'已拒绝',invalid:'已失效',exception:'异常',all:'全部'}
const cards=[{key:'pending',title:'待我确认',icon:DocumentChecked},{key:'stale',title:'超过 2 小时',icon:Clock},{key:'executed',title:'今日回读一致',icon:Finished},{key:'exception',title:'执行异常',icon:Warning}]
const defaults=()=>({status:'pending',source:'',q:'',shop_id:'',kind:'',risk:'',page:1,stale:'',today:'',sort:'desc'})
const q=reactive(defaults()),dates=ref([]),report=ref({}),chosen=ref([]),table=ref(null)
const visible=ref(false),reading=ref(false),current=ref(null),detail=ref(null),detailError=ref(''),autoNext=ref(false)
const busy=ref(false),checking=ref(false),loading=ref(false),error=ref(''),results=ref(false),outcomes=ref([])
const decisionBox=ref(null),operator=ref(null),run=ref(null)
const activeCard=computed(()=>q.stale?'stale':q.status==='executed' && !q.today?'':q.status)
const sourceName=s=>s==='daily'?'每日托管':'个人助手'
const taskLabel=s=>({queued:'排队中',running:'分析中',completed:'已完成',failed:'失败',cancelled:'已停止'})[s] || '待核对'
const matches=r=>r.actions.filter(a=>r.matched_ids.includes(a.action_id))
const eligible=r=>matches(r).filter(a=>a.can_confirm)
const count=computed(()=>chosen.value.reduce((n,r)=>n+eligible(r).length,0))
const safe=computed(()=>count.value && chosen.value.every(r=>eligible(r).every(a=>a.bulk_safe)))
const other=computed(()=>detail.value?.result.actions.filter(a=>detail.value.source==='daily' && a.approval!=='confirm') || [])
const at=computed(()=>{
  const i=report.value.items?.findIndex(r=>r.plan_id===current.value?.plan_id) ?? -1
  return i<0?-1:(q.page-1)*20+i
})
const progress=row=>Object.entries(labels).map(([key,label])=>({key,label,n:row.actions.filter(a=>a.status===key).length})).filter(s=>s.n)
function age(row){
  const min=Math.floor(row.age_seconds/60)
  return (min<60?min+' 分钟':Math.floor(min/60)+' 小时')+'前'+({old:' · 建议重分析',stale:' · 需核对时效'}[row.freshness] || '')
}
function executionLabel(a){
  const state=detail.value.state.actions.find(r=>r.action_id===a.action_id)
  return state?.execution_id?(state.status==='confirmed'?'已回读一致':'执行 #'+state.execution_id+' · '+state.reason):'未执行'
}
let active=false,timer,rev=0,drawerRev=0
async function load(silent=false){
  if(!active)return false
  const id=++rev
  if(!silent)loading.value=true
  try{
    const data=await listApprovals({...q,from:dates.value?.[0],to:dates.value?.[1]})
    if(id!==rev)return false
    if(q.page>1 && (q.page-1)*20>=data.total){q.page--;return load()}
    report.value=data
    chosen.value=[]
    error.value=''
    return true
  }catch(e){
    if(id===rev){report.value={};chosen.value=[];error.value=failure(e);visible.value=false}
    return false
  }finally{if(id===rev)loading.value=false}
}
function search(){table.value?.clearSelection();q.page=1;load()}
function changeStatus(status){q.status=status;q.stale='';q.today='';search()}
function chooseCard(card){
  Object.assign(q,defaults());if(card.key!=='exception')dates.value=[]
  q.stale=card.key==='stale'?'1':''
  q.status=q.stale?'pending':card.key
  q.today=card.key==='executed'?'1':''
  search()
}
function reset(){Object.assign(q,defaults());dates.value=[];table.value?.sort('completed_at','descending');search()}
function sort({order}){q.sort=order==='ascending'?'asc':'desc';search()}
async function open(row){
  const id=++drawerRev
  current.value=row;visible.value=true;reading.value=true;detail.value=null;detailError.value=''
  try{
    const data=await approvalDetail(row.plan_id,row.source)
    if(id===drawerRev)detail.value=data
  }catch(e){if(id===drawerRev)detailError.value=failure(e)}
  finally{if(id===drawerRev)reading.value=false}
}
function closeDetail(){drawerRev++;detail.value=null;current.value=null}
async function go(index){
  const page=Math.floor(index/20)+1
  if(page!==q.page){q.page=page;if(!await load())return}
  const next=report.value.items?.[index%20]
  if(next)open(next)
  else visible.value=false
}
function move(offset){go(at.value+offset)}
async function reviewed(snapshot){
  const index=at.value,id=drawerRev
  if(!await load() || id!==drawerRev || !visible.value)return
  if(autoNext.value && index>=0 && snapshot && !snapshot.actions.some(a=>a.can_confirm)){
    const next=at.value<0?index:at.value+1
    if(next<report.value.total)await go(next)
    else visible.value=false
  }
}
function personal(id){visible.value=false;openSession(id)}
function openOperator(row){run.value=null;visible.value=false;minimize();operator.value.open(row)}
function chat(){
  const d=detail.value
  if(d.source==='daily')openOperator({...d.product,id:d.product.managed_id})
  else personal(d.session_id)
}
async function recheck(){
  const d=detail.value
  try{await ElMessageBox.confirm('将新建个人对话，按最新可用资料重新生成方案，可能产生模型费用。原方案不会被执行，新的建议仍需确认。','重新分析',{confirmButtonText:'确认分析',cancelButtonText:'取消'})}catch{return}
  if(!active || detail.value!==d)return
  checking.value=true
  try{
    const data=await recheckPlan(d.plan_id,{source:d.source,request_token:token(),confirm_ai:true})
    if(active)personal(data.conversation_id)
  }catch(e){ElMessage.error(failure(e))}
  finally{checking.value=false}
}
async function prepare(decision){
  const items=chosen.value.map(row=>({source:row.source,plan_id:row.plan_id,plan_hash:row.plan_hash,
    action_ids:eligible(row).map(a=>a.action_id),request_token:token()}))
  const body={items,decision}
  busy.value=true
  try{
    const data=await approvalBatch(body,true)
    const failed=data.items.find(r=>!r.ok)
    if(failed){ElMessage.warning('#'+failed.plan_id+' '+failed.error);await load();return}
    if(active)decisionBox.value.open(data.items,decision,reason=>submit({...body,confirm:true,reason}))
  }catch(e){ElMessage.error(failure(e))}
  finally{busy.value=false}
}
async function submit(body){
  if(!active || busy.value)return
  busy.value=true
  try{
    const data=await approvalBatch(body,false)
    if(active){outcomes.value=data.items;results.value=true}
  }catch(e){ElMessage.error(failure(e))}
  finally{busy.value=false;notifyApproval();await load()}
}
function refresh(){
  if(!document.hidden && !loading.value && !visible.value && !busy.value && !chosen.value.length)load(true)
}
function clear(){decisionBox.value?.close();rev++;drawerRev++;report.value={};visible.value=false;detail.value=null;chosen.value=[];results.value=false;run.value=null;loading.value=false;if(active)load()}
function start(){
  if(active)return
  report.value={};chosen.value=[];active=true
  load()
  timer=setInterval(refresh,15000)
  window.addEventListener('erp-auth-change',clear)
  document.addEventListener('visibilitychange',refresh)
}
function stop(){
  active=false;rev++;drawerRev++;loading.value=false;decisionBox.value?.close()
  clearInterval(timer)
  visible.value=false;run.value=null;results.value=false
  window.removeEventListener('erp-auth-change',clear)
  document.removeEventListener('visibilitychange',refresh)
}
onMounted(start)
onActivated(start)
onDeactivated(stop)
onBeforeUnmount(stop)
</script>
<style scoped>
.approvals{max-width:1720px;margin:auto;padding:26px clamp(16px,3vw,54px);color:#1d304a;font-size:14px}
header,.toolbar,footer,.heading{display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:space-between}
h1{font-size:24px;margin:0 0 6px;letter-spacing:.4px}
header span,small,footer,.toolbar span{font-size:12px;color:#74839a;line-height:1.8}
header span,.toolbar span{margin-right:12px}
.numbers{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:22px 0}
.sheet,.numbers button{background:#fff;border:1px solid #e4eaf2;border-radius:14px;box-shadow:0 3px 8px #233e7004}
.numbers button{color:#53647d;display:flex;align-items:center;gap:16px;padding:18px;text-align:left;cursor:pointer}
.numbers strong{color:#1c304c;font-size:26px;display:block;margin-top:3px;font-variant-numeric:tabular-nums}
.numbers i{font-size:23px;color:#426add;background:#edf3ff;border-radius:12px;width:46px;height:46px}
.numbers .stale i{background:#fff5e3;color:#b76a0b}.numbers .executed i{background:#e2f7f1;color:#16816d}.numbers .exception i{background:#fff0ef;color:#c94743}
.numbers button:hover,.numbers .active{border-color:#94aff8;box-shadow:0 3px 12px #3764dd0d}
.sheet{padding:0 22px 16px}
.tabs{display:flex;border-bottom:1px solid #e6ebf3;gap:26px;overflow:auto}
.tabs button{cursor:pointer;padding:18px 2px 15px;color:#576984;border:0;border-bottom:3px solid transparent;background:none;font-size:14px;white-space:nowrap}
.tabs button.selected,.tabs button:hover{color:#325fd0;border-color:currentColor;font-weight:600}
.filters{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:20px 0}
.filters>.el-input{width:245px}.filters>.el-select{width:134px}.filters>.el-select:nth-child(4){width:185px}
.filters :deep(.el-date-editor){max-width:260px;flex:0 0 260px}
.filters .el-button{margin:0}
.toolbar{margin-bottom:14px;min-height:32px}.toolbar strong{margin-right:12px}
small{display:block}.line{font-size:13px;line-height:2;overflow-wrap:anywhere}
.line i,.status{display:inline-block;font-style:normal;padding:0 6px;font-size:12px;background:#edf2fa;color:#506789;border-radius:5px;line-height:21px;margin:3px 6px 3px 0}
.line .high,.status.exception{color:#b8423f;background:#fff0ef}.status.pending,.status.running{color:#305ecc;background:#edf3ff}
.status.executed{color:#117461;background:#e3f6ee}.stale,.old{color:#b4650b}
footer{margin-top:16px}
.detail{color:#283e5c;min-height:200px}.heading b{flex:1;font-size:16px}.detail p,.detail pre{line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}.detail details{padding:14px;border:1px solid #e7edf5;border-radius:8px;margin:14px 0}.detail summary{cursor:pointer}.detail pre{background:#f5f8fc;padding:12px;font-size:12px}.related{margin-top:10px}
@media(max-width:980px){.numbers{grid-template-columns:repeat(2,1fr)}.sheet{padding:0 12px}.tabs{gap:16px}}
</style>
