<template>
  <section class="box usage">
    <header class="overview">
      <div class="intro">
        <h2>模型用量与费用</h2>
        <small>按北京时间统计 ERP 请求，含会话摘要。各币种独立估算。</small>
      </div>
      <div v-for="(label,k) in {month:'本月预估费用',overall:'累计预估费用'}" :key="k"
        class="summary" title="跟随下方筛选条件，日期范围除外">
        {{label}}
        <UsageAmounts :amounts="data?.[k].amounts"/>
        <small v-if="data">{{num(data[k].calls)}} 次请求 · {{num(data[k].unpriced)}} 次未计价</small>
      </div>
    </header>
    <div class="filters">
      <el-select v-model="period" aria-label="时间范围" style="width:118px" @change="setRange">
        <el-option v-for="(v,k) in periods" :key="k" :value="k" :label="v"/>
      </el-select>
      <el-date-picker v-if="period==='custom'" v-model="dates" type="daterange" value-format="YYYY-MM-DD" :clearable="false"
        range-separator="至" :disabled-date="future" @change="load"/>
      <el-select v-for="(label,k) in labels" :key="k" v-model="filters[k]" :placeholder="label" :aria-label="label"
        filterable clearable :style="{width:k==='model'?'166px':'125px'}" @change="changeFilter(k)">
        <el-option v-for="(v,id) in data?.options[k]" :key="id" :value="id" :label="filterLabel(k,v)"/>
      </el-select>
      <el-button text @click="reset">清除筛选</el-button>
      <div class="actions">
        <el-button :icon="Refresh" circle title="刷新用量" :loading="busy" @click="load"/>
        <el-button v-if="data?.editable" round :disabled="busy||!data.total.unpriced" @click="openPreview">历史补算</el-button>
        <el-button v-if="data?.exportable" round color="#15171c" :disabled="busy||!data?.total.calls" :loading="saving" @click="download">导出 Excel</el-button>
      </div>
    </div>
    <el-alert v-if="error" type="error" :title="error" :closable="false"/>
    <el-skeleton v-else-if="!data" :rows="7" animated/>
    <div v-else v-loading="busy">
      <div class="cards">
        <article class="cost">所选时段预估费用<UsageAmounts :amounts="total.amounts"/><small title="按全部输入均以普通输入单价计费对比，扣除缓存写入成本。负值代表额外开销。">缓存净节省 <UsageAmounts :amounts="total.savings" compact/></small></article>
        <article>API 请求次数<strong>{{num(total.calls)}}</strong><small>{{num(data.groups.provider.length)}} 个供应商 · {{num(data.groups.model.length)}} 个模型</small></article>
        <article>已知 Token 总量<strong>{{num(total.input+total.output)}}</strong><small>输入 {{num(total.input)}} · 输出 {{num(total.output)}}</small></article>
        <article title="按供应商回执统计，命中 Token 数除以有完整缓存拆分的输入 Token 数">缓存命中率<strong>{{pct(total.hit_rate)}}</strong><small>命中 {{split('cached')}} · 普通输入 {{split('ordinary')}}<template v-if="total.write"> · 写入 {{split('write')}}</template></small></article>
      </div>
      <p class="note">{{data.start}} 至 {{data.end}} · 已计价 {{num(total.calls-total.unpriced)}} 次<template v-if="total.estimated">（含补算 {{num(total.estimated)}} 次）</template>
        <span v-if="total.unpriced"> · {{num(total.unpriced)}} 次未计入费用（{{reasons}}）</span>
        <span v-if="total.unknown"> · {{num(total.unknown)}} 次用量不完整</span>
        <span v-if="total.no_split"> · {{num(total.no_split)}} 次缺少完整缓存拆分，已排除在命中率之外</span>
      </p>
      <UsageCharts :data="data"/>
      <UsageTable :data="data" :params="applied" @filter="drill"/>
    </div>
    <el-dialog v-if="data?.editable" v-model="visible" title="历史费用补算" width="min(520px,94vw)" append-to-body :close-on-click-modal="false"
      :show-close="!calculating" :close-on-press-escape="!calculating">
      <p>{{applied.start}} 至 {{applied.end}} · 当前筛选范围内 {{num(total?.unpriced)}} 次未计价。</p>
      <p>按选定版本估算用量完整且费率匹配的请求。已计价记录保持不变，确认后无法重复补算。</p>
      <el-select v-if="data?.versions.length" v-model="version" placeholder="选择已发布的费率版本" :disabled="calculating" @change="preview=null">
        <el-option v-for="n in data.versions" :key="n" :value="n" :label="'费率版本 v'+n"/>
      </el-select>
      <el-alert v-else type="info" title="请先在模型配置中填写费率并发布版本。" :closable="false"/>
      <p v-if="preview">可补算 {{num(preview.count)}} 次 · 新增预估费用 {{money(preview.amounts)}}</p>
      <article v-for="m in preview?.models" :key="m.provider+'/'+m.model+'/'+m.band" class="preview">
        {{m.provider}} / {{m.model}} · {{m.band}} · {{m.count}} 次 · {{money({[m.currency]:m.amount})}}
        <small>每百万 Token 单价（{{m.currency}}）</small>
        <small>{{rateSummary(m.rates)}}</small>
      </article>
      <template #footer>
        <el-button :disabled="calculating" @click="visible=false">取消</el-button>
        <el-button type="primary" :disabled="!version||preview?.count===0" :loading="calculating" @click="estimate">{{preview?'确认补算':'预览补算'}}</el-button>
      </template>
    </el-dialog>
  </section>
</template>
<script setup>
import {ref,computed,onMounted} from 'vue'
import {ElMessage} from 'element-plus'
import {Refresh} from '@element-plus/icons-vue'
import {getUsage,exportUsage,estimateUsage} from '@/services/ai/platform'
import {usageScenes as scenes} from './labels'
import {money,pct,num,range,today,priceLabels} from './usageFormat'
import UsageTable from './UsageTable.vue'
import UsageCharts from './UsageCharts.vue'
import UsageAmounts from './UsageAmounts.vue'
const periods={'1':'今天',yesterday:'昨天','7':'近 7 天','30':'近 30 天',month:'本月',custom:'自定义'}
const labels={provider:'全部供应商',model:'全部模型',scene:'全部场景',actor_id:'全部人员',slot:'全部凭证',session:'全部会话'}
const period=ref('30'),dates=ref(range('30')),filters=ref({}),applied=ref({})
const data=ref(null),busy=ref(false),error=ref(''),saving=ref(false)
const total=computed(()=>data.value?.total)
const reasons=computed(()=>Object.entries(data.value?.unpriced_reasons||{}).map(([k,n])=>k+' '+num(n)+' 次').join('，'))
const split=k=>total.value.calls===total.value.no_split?'—':num(total.value[k])
const filterLabel=(k,v)=>k==='scene'?scenes[v]||v:k==='session'?'会话 '+v:v
const future=d=>d.getTime()>Date.parse(today()+'T23:59:59')
function changeFilter(key){
  if(key==='provider')delete filters.value.model
  load()
}
function setRange(key){
  if(key!=='custom')load()
}
function reset(){filters.value={};period.value='30';load()}
function drill(values){Object.assign(filters.value,values);load()}
let seq=0
async function load(){
  const id=++seq
  if(period.value!=='custom')dates.value=range(period.value)
  const params={start:dates.value[0],end:dates.value[1]}
  for(const [k,v] of Object.entries(filters.value))if(v)params[k]=v
  busy.value=true;error.value=''
  try{
    const res=await getUsage({...params,series:'all'})
    if(id===seq){data.value=res.data.data;applied.value=params}
  }catch(e){
    if(id===seq){data.value=null;error.value=e.response?.data?.message||'读取用量失败，请刷新重试'}
  }finally{if(id===seq)busy.value=false}
}
async function download(){
  saving.value=true
  const params=applied.value
  try{
    const res=await exportUsage(params)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(res.data)
    link.download='AI用量_'+params.start+'_'+params.end+'.xlsx'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch{ElMessage.error('导出失败，请稍后重试')}
  finally{saving.value=false}
}
const visible=ref(false),calculating=ref(false),version=ref(null),preview=ref(null)
const rateSummary=rates=>Object.entries(rates).filter(([,v])=>v!=='').map(([k,v])=>priceLabels[k]+' '+v).join(' · ')
function openPreview(){version.value=null;preview.value=null;visible.value=true}
async function estimate(){
  if(calculating.value)return
  calculating.value=true
  try{
    const body={version:version.value,filters:applied.value}
    if(preview.value)body.confirm=preview.value.token
    const res=await estimateUsage(body)
    if(!body.confirm)preview.value=res.data.data
    else{visible.value=false;ElMessage.success('已补算 '+res.data.data.count+' 次请求');load()}
  }catch(e){preview.value=null;ElMessage.error(e.response?.data?.message||'补算失败，请重新预览')}
  finally{calculating.value=false}
}
onMounted(load)
</script>
<style scoped>
.usage{font-size:14px;color:#182130;font-variant-numeric:tabular-nums}
h2{font-size:22px;letter-spacing:.02em;margin:0 0 8px}
p,small{color:#6f798c;font-size:13px;line-height:1.6}
p{margin:0 0 18px}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
article{border-radius:15px;background:#f5f7fa;padding:18px;font-weight:500;overflow-wrap:anywhere}
.overview{display:flex;flex-wrap:wrap;gap:18px;align-items:center;padding:2px 0 20px;border-bottom:1px solid #e8ecf1}
.intro{flex:1 1 360px}
.summary{padding-left:24px;border-left:1px solid #e5e9f0;min-width:215px;font-size:13px;color:#536079}
strong{display:block;margin:10px 0 4px;font-size:clamp(19px,1.5vw,26px);font-weight:600;color:#101828}
.preview{margin-top:8px;padding:12px;background:#f6f8fb;border-radius:10px}
.cost{background:#fff6ee;color:#8d4014}
small{display:block;font-weight:400;font-size:12px}
.filters,.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.filters{padding:18px 0}
.actions{margin-left:auto}
.filters :deep(.el-button){margin:0}
.filters :deep(.el-select__wrapper),.filters :deep(.el-range-editor){border-radius:18px;box-shadow:none;background:#f4f6f9}
.filters :deep(.el-range-editor){max-width:280px;flex:auto}
.filters :deep(.el-select__placeholder){color:#424d60}
.note{margin:10px 2px 18px;font-size:12px}
.note span{color:#9f520e}
@media(max-width:1080px){.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.intro{flex-basis:100%}.summary{flex:1;min-width:0;padding-left:0;border:0}}
@media(max-width:610px){.cards{grid-template-columns:minmax(0,1fr)}.actions{margin-left:0}}
</style>
