<template>
  <main class="incidents">
    <header>
      <div class="heading"><el-icon><Warning /></el-icon><h1>异常处理中心</h1></div>
      <el-button :icon="Refresh" :loading="busy" @click="load()">刷新</el-button>
    </header>
    <section class="stats">
      <div v-for="m in metrics" :key="m.key" :class="m.key">
        <span>{{ m.title }}</span><strong>{{ count(stats[m.key]) }}</strong>
        <el-icon><component :is="m.icon" /></el-icon>
      </div>
    </section>
    <section class="panel">
      <nav>
        <button v-for="tab in tabs" :key="tab.id" :class="{selected:tab.id===state}" @click="state=tab.id; search()">
          {{ tab.label }} <small>{{ count(tab.n) }}</small>
        </button>
        <span class="hint">北京时间 · 按最近发生排序</span>
      </nav>
      <div class="filters">
        <el-input v-model="filter.q" clearable :prefix-icon="Search" placeholder="搜索异常、SKU 或订单号" maxlength="80" @keyup.enter="search" @clear="search" />
        <el-select v-model="filter.shop_id" clearable filterable placeholder="全部店铺" @change="search">
          <el-option label="系统级" :value="0" />
          <el-option v-for="shop in shops" :key="shop.id" :label="shop.shop_name" :value="shop.id" />
        </el-select>
        <el-select v-model="filter.module" clearable placeholder="全部模块" @change="search">
          <el-option v-for="m in modules" :key="m" :value="m" :label="names[m] || m" />
        </el-select>
        <el-select v-model="filter.severity" clearable placeholder="全部等级" @change="search">
          <el-option v-for="(label,id) in levels" :key="id" :label="label" :value="id" />
        </el-select>
        <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" start-placeholder="最近发生日期" end-placeholder="结束日期" @change="search" />
        <div><el-button type="primary" @click="search">查询</el-button><el-button text @click="reset">重置</el-button></div>
      </div>
      <el-alert v-if="failure" :title="failure" type="error" :closable="false"/>
      <el-table v-loading="busy" :data="rows" row-key="id" @row-click="open" :max-height="'max(380px, calc(100vh - 440px))'">
        <el-table-column label="等级" width="88" align="center">
          <template #default="{row:r}"><span class="level" :class="r.severity">{{ levels[r.severity] }}</span></template>
        </el-table-column>
        <el-table-column label="异常 / 原因码" min-width="255">
          <template #default="{row:r}"><button class="link title"> {{ r.title }} </button><small>#{{ r.id }} · {{ r.code }}</small></template>
        </el-table-column>
        <el-table-column label="模块" min-width="110"><template #default="{row:r}">{{ names[r.module] || r.module }}</template></el-table-column>
        <el-table-column label="店铺" min-width="115"><template #default="{row:r}">{{ shopName(r) }}<small>{{ r.marketplace }}</small></template></el-table-column>
        <el-table-column label="影响记录" width="95" align="right"><template #default="{row:r}">{{ count(r.affected) }}</template></el-table-column>
        <el-table-column label="累计次数" width="95" align="right"><template #default="{row:r}">{{ count(r.hits) }}</template></el-table-column>
        <el-table-column prop="last_seen" label="最近发生" width="173" align="center" />
        <el-table-column label="状态" width="98" align="center"><template #default="{row:r}"><span class="badge" :class="r.state">{{ states[r.state] }}</span></template></el-table-column>
        <el-table-column width="75" align="center" fixed="right" label="操作"><template #default><button class="link">详情</button></template></el-table-column>
        <template #empty><el-empty :image-size="80" :description="failure ? '暂时无法加载' : '当前范围暂无异常记录'" /></template>
      </el-table>
      <footer><span class="hint">同一问题按店铺和原因聚合，点开可查看影响记录</span>
        <el-pagination background layout="total, sizes, prev, pager, next" :page-sizes="[10,20,50,100]" :total="total"
          v-model:current-page="page" v-model:page-size="size" @current-change="load()" @size-change="search"/>
      </footer>
    </section>
    <el-drawer v-model="show" size="min(760px,100vw)" destroy-on-close :title="'异常详情  #'+selected" @closed="!show && (detail=null)">
      <div v-loading="loadingDetail" class="drawer">
        <el-alert v-if="detailError" type="error" :title="detailError" :closable="false"/>
        <template v-if="detail">
          <section class="summary">
            <div class="flex"><span class="level" :class="item.severity">{{ levels[item.severity] }}</span>
              <h2>{{ item.title }}</h2><span class="badge" :class="item.state">{{ states[item.state] }}</span>
            </div>
            <p>{{ names[item.module] || item.module }} · {{ shopName(item) }} · {{ item.code }}</p>
            <div class="times"><span>首次发生<b>{{ item.first_seen }}</b></span><span>最近发生<b>{{ item.last_seen }}</b></span><span>累计发生<b>{{ count(item.hits) }} 次</b></span></div>
          </section>
          <div class="flex"><h3>影响记录 · {{ item.affected }}</h3>
            <el-button text type="primary" @click="copy">复制排查信息</el-button></div>
          <div class="hint">每个对象保留最近一次样本。复制内容含当前页的业务编号，请仅供内部排查。</div>
          <el-collapse v-model="expanded">
            <el-collapse-item v-for="o in detail.occurrences" :key="o.id" :name="o.id">
              <template #title><div class="sample"><b>{{ reference(o) }}</b><span>{{ o.active ? o.last_seen : '复核通过' }} · {{ o.hits }} 次</span></div></template>
              <dl>
                <template v-for="(value,key) in o.context" :key="key">
                  <dt>{{ fields[key] || key }}</dt><dd>{{ display(key,value) }}</dd>
                </template>
                <dt>首次发现</dt><dd>{{ o.first_seen }}</dd>
              </dl>
            </el-collapse-item>
          </el-collapse>
          <el-pagination v-if="item.affected>10" small layout="prev,pager,next" :total="item.affected" v-model:current-page="samplePage" @current-change="fetchDetail"/>
          <h3>处理历史 · {{ detail.action_count }}</h3>
          <p v-if="!detail.action_count" class="hint">暂无处理记录</p>
          <article v-for="a in detail.actions" :key="a.id">
            <b>{{ a.actor || (a.actor_id ? '用户 #'+a.actor_id : '系统') }}</b> &nbsp; {{ states[a.from_state] }} → {{ states[a.to_state] }}
            <small>{{ a.created_at }}</small><p v-if="a.note">{{ a.note }}</p>
          </article>
          <el-pagination v-if="detail.action_count>10" small layout="prev,pager,next" :total="detail.action_count" v-model:current-page="logPage" @current-change="fetchDetail"/>
        </template>
      </div>
      <template #footer v-if="canManage && detail">
        <div class="manage">
          <el-input v-model="note" :disabled="saving" :maxlength="300" show-word-limit placeholder="处理备注，请勿填写凭证或客户资料" />
          <div class="flex"><span class="hint">仅更新异常状态，不会重跑业务</span>
            <div><el-button v-for="action in actions" :key="action.id" :disabled="saving || loadingDetail"
              :type="action.type" @click="transition(action)">{{ action.label }}</el-button></div></div>
        </div>
      </template>
    </el-drawer>
  </main>
</template>

<script setup>
import { ref, computed, onMounted, onActivated } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Warning, Refresh, Search, Clock, CircleCheck, Calendar } from '@element-plus/icons-vue'
import { hasPermission } from '@/composables/usePermission'
import { api } from '@/services/api'

const url = '/system/incidents'
const names = { reports:'经营报表', finance:'店铺财务', accounting:'内部记账', prices:'成交价', cron:'计划任务', worker:'后台服务', http:'系统接口', files:'箱唛与发票', ads:'广告', inventory:'库存', orders:'订单', listing:'Listing', ai:'AI 助手', ai_operations:'AI 托管', ai_action:'AI 行动' }
const states = { open:'待处理', working:'处理中', resolved:'已解决', ignored:'已忽略' }
const levels = { critical:'严重', warning:'警告', info:'提示' }
const fields = { task:'任务', run_id:'计划任务记录', job_id:'业务任务', managed_id:'托管商品编号', transaction_id:'单据编号', sku:'SKU', asin:'ASIN', day:'业务日期', qty:'数量', source:'数据来源', amount:'金额', method:'请求方法', endpoint:'接口', status:'结果', exit_code:'退出码', reason:'原因', stage:'阶段', order_id:'订单编号', item_price:'订单商品金额', discount:'订单优惠', currency:'币种', adjustment:'优惠类型', error:'异常类型', location:'代码位置' }
const metrics = [{ key:'opened',title:'待处理',icon:Clock },{ key:'critical',title:'未解决的严重异常',icon:Warning },{ key:'today',title:'今日新增',icon:Calendar },{ key:'solved',title:'今日解决',icon:CircleCheck }]
const filter=ref({}), dates=ref([]), state=ref('active'), stats=ref({}), shops=ref([]), modules=ref([])
const page=ref(1), size=ref(20), rows=ref([]), total=ref(0), busy=ref(false), failure=ref('')
const show=ref(false), detail=ref(null), selected=ref(0), samplePage=ref(1), logPage=ref(1), note=ref('')
const expanded=ref([]), loadingDetail=ref(false), saving=ref(false), detailError=ref('')
const item=computed(()=>detail.value?.item)
const canManage=ref(hasPermission('incidents:manage'))
const count=n=>n==null?'—':Number(n).toLocaleString()
const shopName=r=>r.shop_id ? r.shop_name || '店铺 #'+r.shop_id : '系统级'
const display=(key,value)=> (['source','status'].includes(key) && ({estimated:'暂估',unavailable:'不可用',listing:'Listing 报价',order_item:'订单商品金额',missing:'缺价'})[value]) || value
const reference=o=>[o.context.sku,o.context.adjustment,o.context.day].filter(Boolean).join(' · ') || o.context.endpoint || o.context.task || o.context.order_id || (o.context.job_id ? '任务 #'+o.context.job_id : '记录 #'+o.id)
const tabs=computed(()=>[{id:'active',label:'未解决',n:stats.value.opened+stats.value.working || 0},
  ...Object.entries(states).map(([id,label])=>({id,label,n:stats.value[id==='open'?'opened':id]})),{id:'all',label:'全部',n:stats.value.total}])
const actions=computed(()=>[
  {id:'open',label:'重新打开'}, {id:'ignored',label:'忽略'}, {id:'working',label:'开始处理'}, {id:'resolved',label:'标为已解决',type:'primary'}
].filter(a=>a.id!==item.value?.state))
let seq=0, detailSeq=0
const message=e=>e.response?.data?.message || '服务暂时不可用，请稍后刷新'
async function load () {
  const id=++seq
  canManage.value=hasPermission('incidents:manage')
  busy.value=true
  failure.value=''
  try {
    const {data:{data}}=await api.get(url,{params:{...filter.value,state:state.value,start:dates.value?.[0],end:dates.value?.[1],page:page.value,size:size.value}})
    if (id!==seq) return
    rows.value=data.rows
    total.value=data.total
    stats.value=data.stats
    shops.value=data.shops
    modules.value=data.modules
    if (!data.rows.length && data.total && page.value>1) search()
  } catch(e) {
    if(id===seq){ failure.value=message(e); rows.value=[]; stats.value={}; total.value=0 }
  } finally { if(id===seq) busy.value=false }
}
function search () { page.value=1; load() }
function reset () { filter.value={}; dates.value=[]; state.value='active'; search() }
function open (row) {
  if(saving.value) return
  selected.value=row.id
  samplePage.value=logPage.value=1
  note.value=''
  show.value=true
  fetchDetail()
}
async function fetchDetail () {
  const id=++detailSeq
  loadingDetail.value=true
  detailError.value=''
  detail.value=null
  try {
    const {data:{data}}=await api.get(url+'/'+selected.value,{params:{page:samplePage.value,log_page:logPage.value}})
    if (id!==detailSeq || !show.value) return
    detail.value=data
    expanded.value=data.occurrences.length?[data.occurrences[0].id]:[]
  } catch(e) { if(id===detailSeq) detailError.value=message(e) }
  finally { if(id===detailSeq) loadingDetail.value=false }
}
async function transition (action) {
  const { id,version }=item.value
  if (action.id==='ignored' || action.id==='resolved') {
    const tip=action.id==='ignored'?'再次发生仍会计数，但不会自动重开或通知。':'如果再次发生，系统会自动重新打开。'
    try { await ElMessageBox.confirm(tip,action.label,{confirmButtonText:'确认',cancelButtonText:'取消'}) } catch { return }
  }
  saving.value=true
  try {
    await api.post(url+'/'+id+'/state',{state:action.id,version,note:note.value})
    ElMessage.success('处理状态已更新')
    if (selected.value===id) note.value=''
  } catch(e) { ElMessage.error(message(e)) }
  finally { saving.value=false; load(); if (show.value && id===selected.value) fetchDetail() }
}
async function copy () {
  const data=detail.value
  try {
    await navigator.clipboard.writeText(JSON.stringify({item:data.item,samples:data.occurrences},null,2))
    ElMessage.success('已复制排查信息')
  } catch { ElMessage.warning('浏览器未允许复制，请手动选择文本') }
}
onMounted(load)
onActivated(()=>{ if (!busy.value) load() })
</script>

<style scoped>
.incidents{max-width:1660px;margin:auto;padding:24px clamp(14px,2vw,36px);color:#192a43;--line:#e5ebf2;font-size:14px}
header,.flex,nav,footer,.heading,.sample{display:flex;align-items:center;gap:12px}
header,footer,.flex,.sample{justify-content:space-between}
.heading .el-icon{color:#3459db;background:#e9efff;border-radius:12px;padding:10px;font-size:22px;box-sizing:content-box}
h1,h2,h3,p{margin:0}
h1{font-size:22px}h2{font-size:17px;flex:1;word-break:break-word}h3{font-size:15px;margin:22px 0 12px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin:20px 0}
.stats>div,.panel{border:1px solid var(--line);border-radius:14px;background:white;box-shadow:0 3px 12px #1f355005}
.stats>div{position:relative;padding:19px 22px;color:#65738b;font-size:13px}
.stats strong{display:block;color:#192a43;font-size:27px;margin-top:9px;font-variant-numeric:tabular-nums}
.stats .el-icon{position:absolute;top:19px;right:19px;font-size:20px;color:#4667d6}
.stats .critical :is(.el-icon,strong){color:#cb3847}.stats .solved .el-icon{color:#168267}
.panel{overflow:hidden}
nav{gap:24px;border-bottom:1px solid var(--line);padding:0 22px;overflow:auto}
nav button,.link{font:inherit;border:0;background:none;padding:0;cursor:pointer;color:inherit}
nav button{color:#64748b;padding:18px 0 14px;border-bottom:3px solid transparent;white-space:nowrap}
nav button.selected{color:#3156d8;border-color:#3156d8;font-weight:600}
nav small{display:inline;padding:2px 6px;border-radius:5px;background:#f2f5fa;color:inherit;margin-left:3px}
.selected small{background:#eaf0ff}
.hint,small{color:#738399;font-size:12px;font-weight:400}
nav .hint{margin-left:auto;white-space:nowrap}
.filters{display:grid;grid-template-columns:minmax(210px,1fr) minmax(130px,.55fr) minmax(125px,.5fr) 114px 268px auto;gap:12px;padding:19px 22px}
.filters :deep(.el-date-editor){width:100%;box-sizing:border-box}
.panel :deep(.el-table){--el-table-header-bg-color:#f6f8fc;--el-table-border-color:#ecf0f5;--el-table-header-text-color:#5d6e87;--el-table-row-hover-bg-color:#f7faff;color:#2f435e}
.panel :deep(.el-table__row){cursor:pointer}
.panel :deep(td.el-table__cell){padding:13px 0}
.link{color:#365adb;font-weight:500}.link.title{text-align:left;color:#1b2e49;font-weight:600}.link:hover{color:#3459db;text-decoration:underline}
small{display:block;line-height:19px;overflow-wrap:anywhere}
.level{display:inline-flex;align-items:center;gap:7px;font-size:13px;white-space:nowrap}
.level:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
.level.warning{color:#af630a}.level.critical{color:#c93646}.level.info{color:#567194}
.badge{border-radius:6px;display:inline-block;padding:2px 9px;color:#6c7b8e;background:#f1f3f7;font-size:12px;white-space:nowrap}
.open{background:#fff3e3;color:#995507}.working{background:#edf2ff;color:#335bdb}.resolved{background:#e7f7f1;color:#087657}
footer{padding:16px 21px;flex-wrap:wrap;overflow:auto}
.drawer{min-height:210px;--line:#e5ebf2;color:#21344e}
.summary{background:#f5f8fc;padding:18px;border-radius:12px}
.summary p{font-size:13px;color:#61728b;margin:10px 0 18px}
.times{display:flex;flex-wrap:wrap;gap:20px;font-size:12px;color:#64748b}
.times b{display:block;margin-top:7px;color:#273e59}
.drawer :deep(.el-collapse){margin:12px 0}
.sample{width:100%;padding-right:12px;text-align:left;font-size:13px}
.sample span{color:#687d95;font-size:12px}
dl{margin:0;display:grid;grid-template-columns:112px auto;background:#f7f9fc;border-radius:9px;gap:8px;padding:12px}
dt{color:#65738b}dd{margin:0;word-break:break-word}
article{padding:12px 0;border-top:1px solid var(--line);font-size:13px}
article p{margin:7px 0;overflow-wrap:anywhere;white-space:pre-wrap}
.manage .flex{margin-top:12px;flex-wrap:wrap}
@media(max-width:1350px){.filters{grid-template-columns:1.5fr 1fr 1fr}.hint{display:none}}
@media(max-width:820px){.stats,.filters{grid-template-columns:1fr 1fr}.filters :deep(.el-date-editor){grid-column:span 2}.stats>div{padding:12px}.stats .el-icon{display:none}.stats{gap:8px}.filters{padding:12px}.sample span{display:none}}
</style>
