<template>
  <main v-loading="busy" class="finance">
    <header>
      <div><h1>店铺财务</h1><span class="hint">亚马逊平台收支 · 不含采购、头程和平台外费用</span></div>
      <div class="actions">
        <el-button :icon="Refresh" @click="init">刷新</el-button>
        <el-button v-if="canExport && tab!==3" type="primary" :disabled="!data" :icon="Download" :loading="exporting" @click="download">导出 Excel</el-button>
      </div>
    </header>
    <div class="panel filters">
      <el-select v-model="sid" style="width:186px" placeholder="请选择店铺" @change="changeShop">
        <el-option v-for="s in shops" :key="s.id" :label="s.name" :value="s.id" :disabled="s.disabled"/>
      </el-select>
      <el-select v-model="currency" style="width:98px" @change="load">
        <el-option v-for="c in shop?.currencies || []" :key="c" :value="c"/>
      </el-select>

      <el-date-picker v-model="dates" :disabled="!shop" type="daterange" range-separator="至" :clearable="false" value-format="YYYY-MM-DD" style="max-width:310px" @change="load"/>
      <el-radio-group v-model="quick" :disabled="!shop" @change="preset">
        <el-radio-button v-for="label in ranges" :key="label" :label="label"/>
      </el-radio-group>
      <span class="hint">{{ shop?.zone }}</span>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <template v-if="shop && dates.length">
      <nav><button v-for="(label,i) in tabs" :key="label" :class="{active:tab===i}" @click="selectTab(i)">{{ label }}</button>
        <span v-if="data && tab!==3" class="hint">{{ tab===2 ? '全部订单' : data.basis_label }} · 流水同步 {{ stamp(data.progress.events?.updated_at) }} · {{ currency }}</span>
      </nav>
      <div v-if="tab<2" class="basis">
        <el-radio-group v-model="basis" aria-label="核算口径" @change="load(quick)">
          <el-radio-button v-for="(label,key) in bases" :key="key" :label="key">{{ label }}</el-radio-button>
        </el-radio-group>
        <el-tooltip placement="bottom-start" effect="light">
          <template #content>
            <div class="basis-help"><b>看整店收入，选「全部订单」</b>
              <p v-for="(text,key) in tips" :key="key"><strong>{{ bases[key] }}</strong>{{ text }}</p>
            </div>
          </template>
          <button type="button" class="explain" aria-label="查看订单口径差异"><el-icon><QuestionFilled/></el-icon>怎么选？</button>
        </el-tooltip>
        <span class="hint">{{ tips[basis] }}</span>
      </div>
    </template>
    <FinanceBridge v-if="tab===3 && data && canReports" :data="data" :params="params" @cutoff="useReportEnd"/>
    <template v-else-if="data && tab!==3">
      <el-alert v-if="warnings.length" :title="warnings.join('。')" type="warning" show-icon :closable="false"/>
      <template v-if="tab===0">
        <section v-if="byTransaction" class="cards transaction">
          <article class="hero"><span>净收入 · {{ data.basis_label }}</span><strong>{{ display(data.net) }}</strong>
            <small>按原交易日期，含待释放款，释放时不重复计入</small></article>
          <article v-for="(label,key) in sections" :key="key"><span>{{ label }}</span>
            <strong :class="{neg:data.sections[key]<0}">{{ display(data.sections[key]) }}</strong>
            <small>{{ notes[key] }}</small>
          </article>
        </section>
        <section v-else class="cards">
          <article class="hero"><span>平台净收入 · 已释放</span><strong>{{ display(data.net) }}</strong>
            <small>正向入账与负向入账之和，不含提现和补缴</small></article>
          <article><span>正向入账</span><strong class="pos">{{ display(data.income) }}</strong><small>商品、运费、赔偿及费用返还等</small></article>
          <article><span>负向入账</span><strong class="neg">{{ display(data.expenses) }}</strong><small>退款、平台费、广告扣款等</small></article>
        </section>
        <div v-if="byTransaction" class="panel">
          <header><h2>月度财务概览</h2><span class="hint">{{ data.basis_label }} · 按所选日期统计 · {{ currency }}</span></header>
          <el-table :data="data.months" max-height="400" empty-text="期间没有可计入的交易">
            <el-table-column label="月份" prop="name" width="128"/>
            <el-table-column v-for="(label,key) in sections" :key="key" :label="label" min-width="150" align="right">
              <template #default="{row}">{{ money(row[key]) }}</template>
            </el-table-column>
            <el-table-column label="净收入" align="right" min-width="130">
              <template #default="{row}"><b class="amount">{{ money(row.net) }}</b></template>
            </el-table-column>
          </el-table>
        </div>
        <div class="panel">
          <header><h2>平台收支明细 · {{ data.basis_label }}</h2><el-button link type="primary" @click="openLines()">查看全部流水 →</el-button></header>
          <el-table :data="data.categories" empty-text="期间没有符合当前口径的收支" row-key="name">
            <el-table-column label="费用项目" prop="name" min-width="155"/>
            <el-table-column label="明细行数" prop="count" align="right" sortable/>
            <el-table-column v-for="(label,key) in labels" :key="key" :label="label" :prop="key" sortable align="right" :sort-method="(a,b)=>Number(a[key])-Number(b[key])">
              <template #default="{row}"><span :class="{amount:key==='net'}">{{ money(row[key]) }}</span></template>
            </el-table-column>
            <el-table-column width="108" align="center" label="操作"><template #default="{row}">
              <el-button link type="primary" @click="openLines(row.name)">明细</el-button>
            </template></el-table-column>
          </el-table>
        </div>
        <FinanceTrend v-if="data.days.length" class="panel" :rows="data.days" :by-transaction="byTransaction"/>
      </template>
      <FinanceLines v-else-if="tab===1" class="panel" :params="params" :categories="data.categories" :initial="filters" @filter="filters=$event"/>
      <FinanceSettlements v-else :data="data" :params="params"/>
    </template>
  </main>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { Refresh, Download, QuestionFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { hasPermission } from '@/composables/usePermission'
import { finance, exportFinance, money, stamp } from '@/services/finance/shopFinance'
import FinanceLines from './FinanceLines.vue'
import FinanceSettlements from './FinanceSettlements.vue'
const FinanceBridge = defineAsyncComponent(() => import('./FinanceBridge.vue'))
const FinanceTrend = defineAsyncComponent(() => import('./FinanceTrend.vue'))
const shops = ref([]), sid = ref(), currency = ref(), dates = ref([]), tab = ref(0), quick = ref('过去6个月')
const view = computed(() => tab.value === 3 ? 'business' : tab.value === 2 ? 'settlements' : 'overview')
const results = ref({})
const data = computed(() => results.value[view.value])
const error = ref(''), busy = ref(false), exporting = ref(false)
const filters = ref({}), canExport = ref(hasPermission('shop_finance:export'))
const shop = computed(() => shops.value.find(s => s.id === sid.value))
const bases = { standard:'标准订单', all:'全部订单', invoiced:'发票订单', released:'全部订单 · 已释放' }
const tips = {
  standard:'个人或企业用银行卡等常规方式付款的订单。比如公司刷信用卡采购，也算标准订单。',
  all:'标准订单和发票订单一起算。按交易日期统计，包含亚马逊暂时还没放款的部分。',
  invoiced:'企业买家选择「按发票付款」，可以先买后付。比如公司今天采购，约定 30 天后付款。',
  released:'按亚马逊放款日期算。比如 10 月交易、11 月放款，就算在 11 月。查打款记录请看「结算与提现」。'
}
const basis = ref('standard')
const byTransaction = computed(() => basis.value !== 'released')
const sections = { earnings:'收益', fees:'亚马逊服务收费和费用', other:'其他' }
const notes = { earnings:'销售、退款、促销、赔偿及相关调整', fees:'配送、佣金、广告、仓储及费用返还等', other:'其他平台调整及小额验证款' }
const params = computed(() => ({ basis:basis.value, shop_id: sid.value, currency: currency.value, start: dates.value[0], end: dates.value[1] }))
const ranges = ['本月','上月','近30天','过去6个月','今年','全部历史']
const canReports = ref(hasPermission('reports:page'))
const tabs = computed(()=>['财务总览','财务流水','结算与提现',...(canReports.value?['经营对账']:[])])
const labels = { income: '正向入账', expenses: '负向入账', net: '净额' }

const display = n => data.value.counts.booked ? money(n) : '—'
const warnings = computed(() => {
  const d = data.value, issues = []
  if (!d) return issues
  const names = { events:'流水', groups:'结算组', reports:'结算报告', history:'历史', daily:'每日汇总', ownership:'跨站核对',
    orders:'订单商品', rates:'实际费率', recent:'近月复核', pending_review:'暂缓款复核', history_review:'历史分段复核' }
  for (const [k,v] of Object.entries(d.progress)) if (v.issue) issues.push((names[k] || '财务同步')+' · '+v.issue)
  if (!d.progress.groups?.updated_at && tab.value===2) issues.push('尚未同步结算余额')
  if (tab.value===2 && d.balance && Date.now()-Date.parse(d.balance.observed_at)>86400000) issues.push('余额快照超过一天未更新')
  if (dates.value[0]<d.progress.events?.covered_from?.slice(0,10)) issues.push('所选开始日期早于平台流水覆盖范围，早期数据可能不完整')
  if (!d.progress.events?.updated_at) issues.push('尚未完成平台流水同步')
  else if (Date.now()-Date.parse(d.progress.events.updated_at)>86400000) issues.push('流水超过一天未更新')
  if (dates.value[1]>=shift(shop.value.today,-2)) issues.push('最近 48 小时的平台交易可能尚未同步齐全')
  if (d.untyped && tab.value!==2) issues.push(d.untyped+' 笔账户类型未识别，可在全部订单中核查')
  if (tab.value!==2 && d.unmatched) issues.push(d.unmatched+' 条释放关联待核对')
  if (tab.value!==2 && d.counts.unknown) issues.push(d.counts.unknown+' 行待核对明细未计入，请在流水中选择待核对')
  if (tab.value!==2 && d.categories.some(c => ['待分类','拆分待核对'].includes(c.name))) issues.push('存在待分类或拆分待核对的金额，已计入净额')
  if (tab.value!==2) return issues
  if (d.groups.some(g=>g.report!=null && (g.report!==g.lines || g.amount!==g.report))) issues.push('结算报告金额存在差异')
  if (d.groups.some(g=>g.difference==null)) issues.push('部分结算组缺少期初或流水，无法核对差额')
  if (d.groups.some(g=>Number(g.difference))) issues.push('存在结算差额，请查看结算与提现')
  return issues
})
const shift = (day,n) => new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
function preset (s) {
  const today = shop.value.today
  let from = today.slice(0,8)+'01', to = today
  if (s==='上月') { to=shift(from,-1); from=to.slice(0,8)+'01' }
  if (s==='近30天') from=shift(today,-29)
  if (s==='过去6个月') {
    const first = new Date(from)
    first.setUTCMonth(first.getUTCMonth()-5)
    from=first.toISOString().slice(0,10)
  }
  if (s==='今年') from=today.slice(0,4)+'-01-01'
  if (s==='全部历史') from=shop.value.first[currency.value] || today
  dates.value=[from,to]
  load(s)
}
function useReportEnd (day) {
  dates.value = [dates.value[0], day]
  load()
}
function changeShop () {
  currency.value = shop.value.currency
  if (quick.value) preset(quick.value)
  else load()
}
let controller
function begin (reset = true) {
  controller?.abort()
  controller = new AbortController()
  busy.value=true
  if (reset) results.value={}
  error.value=''
  filters.value={}
  return controller.signal
}
async function init () {
  const signal = begin()
  try {
    const rows = await finance('options',{},signal)
    if (signal.aborted) return
    shops.value = rows
    const prev = rows.find(r=>r.id===sid.value && !r.disabled)
    sid.value = (prev || rows.find(r=>!r.disabled))?.id
    if (!sid.value) { error.value='暂无可用店铺，请检查站点和凭证配置'; return }
    if (!prev || !prev.currencies.includes(currency.value)) changeShop()
    else if (quick.value) preset(quick.value)
    else load()
  } catch (e) { if (!signal.aborted) error.value=e.response?.data?.message || '店铺加载失败' }
  finally { if (!signal.aborted) busy.value=false }
}
async function load (source) {
  quick.value = ranges.includes(source) ? source : ''
  await loadView(true)
}
async function loadView (reset) {
  const signal = begin(reset)
  const key = view.value
  try {
    if (data.value) return
    const result=key==='business' ? await finance('business',{ ...params.value, basis:'all' },signal) : await finance('summary',{ ...params.value, view:key },signal)
    if (signal.aborted) return
    // 切换期间若账本已同步，返回上一页签时重新核算，避免两个页签混用不同批次。
    const previous = results.value[key==='overview' ? 'settlements' : 'overview']
    if (previous && JSON.stringify(previous.progress)!==JSON.stringify(result.progress)) results.value={}
    results.value[key]=result
  } catch (e) { if (!signal.aborted) error.value=e.response?.data?.message || '财务数据加载失败' }
  finally { if (!signal.aborted) busy.value=false }
}
function selectTab (i) {
  if (tab.value===i && !error.value) return
  const previous = view.value
  filters.value={}
  tab.value=i
  if (previous!==view.value || error.value) loadView(i===3 || previous==='business')
}
function openLines (category) { selectTab(1); filters.value={ category:category||'',bucket:'booked' } }
async function download () {
  exporting.value=true
  try { await exportFinance({ ...params.value, ...filters.value, basis:tab.value===2 ? 'released' : basis.value }) }
  catch (e) {
    const msg = await e.response?.data?.text?.()
    let tip='导出失败，请检查权限或缩小日期范围'
    try { tip=JSON.parse(msg).message || tip } catch { /* 保留提示 */ }
    ElMessage.error(tip)
  } finally { exporting.value=false }
}
function refreshAccess () {
  canReports.value=hasPermission('reports:page')
  if (!canReports.value && tab.value===3) selectTab(0)
  canExport.value=hasPermission('shop_finance:export')
  if (!hasPermission('shop_finance:view')) { begin(); shops.value=[]; busy.value=false; error.value='没有店铺财务查看权限' }
}
onMounted(() => { window.addEventListener('erp-auth-change',refreshAccess); init() })
onBeforeUnmount(() => { controller?.abort(); window.removeEventListener('erp-auth-change',refreshAccess) })
</script>
<style scoped>
.finance{max-width:1580px;margin:auto;padding:26px clamp(16px,2.8vw,44px) 56px;color:#152849;text-align:left;font-size:14px;font-variant-numeric:tabular-nums}
header,nav,.actions,.filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between}
h1,h2{margin:0 0 7px;font-size:24px}
h2{font-size:17px}
.panel,.cards article{padding:20px 23px;border:1px solid #e1e7f1;background:white;border-radius:14px;margin-top:16px}
.filters{padding:16px 18px}
.basis,.explain{display:flex;align-items:center;gap:8px}
.basis{margin-top:16px;flex-wrap:wrap;gap:12px}
.explain{color:#3057da;background:none;border:0;cursor:help;font-size:13px;padding:5px}
.basis-help{font-size:13px;white-space:normal;max-width:min(350px,75vw);line-height:1.65;color:#334561;padding:5px}
.basis-help p{margin:9px 0 0}
.basis-help strong{font-size:13px;display:block;color:#172d50}
nav{border-bottom:1px solid #dce3ef;gap:26px;margin-top:10px}
nav button{cursor:pointer;background:none;border:0;color:#566885;padding:15px 4px 13px;font:inherit;border-bottom:3px solid transparent}
nav .active{color:#3057da;border-color:currentColor;font-weight:650}
nav span{margin-left:auto}
.el-alert{margin-top:12px}
.cards{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:16px}
article{display:flex;flex-direction:column;gap:12px;font-weight:500}
.cards.transaction{grid-template-columns:1.35fr 1fr 1fr .85fr}
@media(max-width:1200px){.cards.transaction{grid-template-columns:1fr 1fr}}
@media(max-width:720px){.cards.transaction{grid-template-columns:1fr}}
.cards .hero{color:white;background:linear-gradient(110deg,#193d9e,#4269e9);border-color:transparent}
strong{font-size:clamp(23px,1.65vw,32px);letter-spacing:-.6px;overflow-wrap:anywhere}
small,.finance :deep(.hint){display:block;font-size:12px;color:#677992;line-height:1.65;font-weight:400}
.hero small{color:#e3eaff}
.finance :deep(.pos){color:#08846f}
.finance :deep(.neg){color:#cf502d}
.amount{font-weight:650;color:#142858}
.finance :deep(.el-table){margin-top:10px;--el-table-header-bg-color:#f5f7fb;--el-table-header-text-color:#4b5d79;--el-table-border-color:#ecf0f7;font-size:13px}
.finance :deep(.el-table__cell){padding-block:9px}
@media(max-width:900px){.cards{grid-template-columns:1fr;gap:0}nav span{display:none}}
</style>
