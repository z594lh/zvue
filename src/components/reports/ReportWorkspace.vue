<template>
  <div class="workspace" v-loading="loading">
    <div class="bar">
      <el-radio-group v-model="type" @change="preset">
        <el-radio-button v-for="(label,key) in frequencies" :key="key" :value="key">{{label}}</el-radio-button>
      </el-radio-group>
      <div class="range"><el-date-picker v-model="dates" type="daterange" unlink-panels :clearable="false" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" @change="load"/></div>
      <el-select v-if="codes.length>1" v-model="currency" style="width:104px" @change="load">
        <el-option v-for="code in codes" :key="code" :label="code" :value="code"/>
      </el-select>
      <el-button type="primary" :icon="Refresh" @click="load">刷新</el-button>
      <el-button text @click="preset">重置</el-button>
      <el-button v-if="canGenerate" plain class="generate" :loading="writing" @click="generate">{{ads?'生成广告日报':'重算经营报表'}}</el-button>
    </div>
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <template v-if="data">
      <div class="scope">
        <b>{{data.store_count}} 家授权店铺 <template v-if="currency">· {{currency}}</template></b>
        <span v-if="ads">按广告报告日期统计 · 7 天归因</span>
        <el-popover v-else placement="bottom-start" :width="390">
          <template #reference><button class="hint">美西时间 · {{progressLabel}} ⓘ</button></template>
          <div style="max-height:320px;overflow:auto">
            <div v-for="s in data.cutoff" :key="s.shop_id" class="cutoff"><b>{{s.name}} · {{s.latest?'已生成至 '+s.latest:'暂无日报'}}</b>
              <div>已结束至 {{s.closed}} · 下一日结束于北京时间 {{s.next_close}}</div>
              <span v-if="s.waiting">{{s.waiting}} 天待重算，其中 {{s.failures}} 天重试中</span>
            </div>
          </div>
        </el-popover>
        <span v-if="data.summary" :class="{warn:data.summary.days!==data.summary.expected}">已生成 {{data.summary.days}} / {{data.summary.expected}} 份日报{{data.summary.partial?' · '+data.summary.partial+' 份待核实':''}}</span>
        <el-tooltip :content="ads?'整体采用店铺广告总表。下钻各层分别来自活动、广告组和商品报告，归因更新可能不同。ACOS 为花费除以广告销售额，ROAS 为其倒数。销售额为零时 ACOS 无法计算。':'按站点自然日汇总。每家店每天计一份，缺报或尚未接入的日期不会补零。利润率为总经营利润除以总销售额。日均按有日报的自然日计算，多店同日只计一天。部分店铺缺报时，仅计已生成的数据。六项费用占比按总成本计算。待核实数据可能因后续结算而调整。'"><button class="hint">统计说明 ⓘ</button></el-tooltip>
      </div>
      <el-alert v-if="data.skipped.length" :closable="false" type="warning" :title="'站点暂不支持或账户配置待核对，未计入汇总：'+data.skipped.join('、')"/>
      <el-empty v-if="!data.store_count" description="暂无可统计的授权店铺" />
      <template v-else>
        <BusinessSummary v-if="!ads" :summary="data.summary" :currency="currency"/>
        <div v-else class="cards ads">
          <div v-for="[key,label,format] in advertising" :key="key" class="metric">
            <span>{{label}}</span><AdvertisingAcos v-if="key==='acos_7d' && data.summary.ad_spend!=null" :spend="data.summary.ad_spend" :sales="data.summary.sales_7d"/>
            <strong v-else :class="{negative:data.summary[key]<0}">{{display(data.summary[key],format)}}</strong>
          </div>
        </div>
        <PeriodTrend v-if="ads" ref="trend" ads :metrics="metrics" :rows="customTrend || data.trend">
          <el-tag v-if="customTrend" closable @close="clearTrend">{{trendName}}</el-tag>
        </PeriodTrend>
        <PeriodTable :key="revision" :ads="ads" :query="query" :rows="records" :metrics="ads?advertising:businessColumns" @trend="changeTrend"/>
        <PeriodTrend v-if="!ads" :metrics="metrics" :rows="data.trend"/>
        <div v-if="!ads && data.summary.days" class="costs">
          <section class="block"><div class="line"><h3>成本构成</h3><span>合计 {{display(data.summary.total_cost)}}</span></div>
            <div v-for="[key,label,color] in costItems" :key="key" class="cost">
              <span>{{label}}</span><el-progress :percentage="share(key)" :show-text="false" :stroke-width="8" :color="color"/>
              <b>{{display(data.summary[key])}}</b><span>{{display(data.summary.total_cost>0?data.summary[key]/data.summary.total_cost:null,'percent')}}</span>
            </div>
          </section>
          <section class="block"><div class="line"><h3>利润结构</h3><span>占销售额比例</span></div>
            <div v-for="[key,label] in structure" :key="key" class="cost">
              <span>{{label}}</span><el-progress :percentage="share(key,'total_sales')" :show-text="false" :stroke-width="8" :color="key==='gross_profit'?'#1ca88a':'#779bf1'"/>
              <b>{{display(data.summary[key])}}</b><span>{{display(data.summary.total_sales>0?data.summary[key]/data.summary.total_sales:null,'percent')}}</span>
            </div>
          </section>
        </div>
      </template>
    </template>
  </div>
</template>
<script setup>
import { ref,computed,onBeforeUnmount } from 'vue'
import { useReportTab } from './useReportTab'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { api,generateYesterdayReports,generateAdvertisingReport } from '@/services/api'
import { hasPermission } from '@/composables/usePermission'
import { business,businessColumns,costItems,advertising,apiPath,display,closedRange } from './metrics'
import AdvertisingAcos from '@/components/AdvertisingAcos.vue'
import PeriodTrend from './PeriodTrend.vue'
import PeriodTable from './PeriodTable.vue'
import BusinessSummary from './BusinessSummary.vue'
const props=defineProps({ads:Boolean})
const metrics=props.ads?advertising:business
const frequencies={daily:'日报',weekly:'周报',monthly:'月报'}
const structure=[business[0],['total_cost','总成本'],business[1]]
const dates=ref(closedRange(30)), type=ref('daily'),codes=ref([]),currency=ref('')
const data=ref(null),error=ref(''),loading=ref(false),revision=ref(0),writing=ref(false)
const trend=ref()
const query=ref({}),customTrend=ref(null),trendName=ref('')
const progressLabel=computed(()=>{
  const dates=data.value?.cutoff?.map(s=>s.latest) || []
  if(!dates.length)return '日报进度'
  if(dates.every(day=>!day))return '暂无日报'
  return dates.every(day=>day===dates[0])?'最新日报 '+dates[0]:'各店日报进度不一'
})
const records=computed(()=>data.value?.trend.slice().reverse() || [])
const canGenerate=computed(()=>data.value?.admin && hasPermission(props.ads?'reports_advertising:generate':'reports:generate') && (!props.ads || type.value==='daily'))
const share=(key,base='total_cost')=>data.value.summary[base]>0?Math.max(0,Math.min(100,data.value.summary[key]/data.value.summary[base]*100)):0
let controller,trendController
const tab=useReportTab(load,resetAuth)
function clearTrend(){trendController?.abort();customTrend.value=null}
async function changeTrend({label,params}){
  clearTrend()
  trendController=new AbortController()
  const {signal}=trendController
  try{
    const res=await api.get(apiPath(true),{params:{...params,...query.value,level:'trend'},signal})
    if(!signal.aborted){customTrend.value=res.data.data.trend;trendName.value=label;if(tab.isActive())trend.value?.$el?.scrollIntoView({block:'center',behavior:'smooth'})}
  }catch{if(!signal.aborted)ElMessage.error('趋势加载失败')}
}
function preset(){dates.value=closedRange({daily:30,weekly:90,monthly:365}[type.value]);load()}
async function load(){
  clearTrend()
  controller?.abort()
  controller=new AbortController()
  const {signal}=controller
  loading.value=true;data.value=null;error.value=''
  const params={type:type.value,start_date:dates.value[0],end_date:dates.value[1],currency:currency.value}
  try{
    const res=await api.get(apiPath(props.ads),{params,signal})
    if(signal.aborted)return
    data.value=res.data.data
    currency.value=data.value.currency || ''
    codes.value=data.value.currencies
    query.value={...params,currency:currency.value}
    revision.value++
  }catch(e){if(!signal.aborted)error.value=e.response?.data?.message || '报表读取失败，请刷新重试'}
  finally{if(!signal.aborted)loading.value=false}
}
async function generate(){
  const day=dates.value[1]
  try{await ElMessageBox.confirm(props.ads?'将为全部启用店铺生成 '+day+' 广告日报。':'将按原任务范围重算最近完整日的报表，不受当前筛选限制。','确认生成报表')}catch{return}
  writing.value=true
  try{
    const {data:result}=await (props.ads?generateAdvertisingReport({period:day}):generateYesterdayReports())
    if(result.status==='success')ElMessage.success(result.message || '已处理，请核对生成结果')
    else ElMessage.warning(result.message || '请核对生成记录')
    tab.refresh()
  }catch{ElMessage.error('未确认生成结果，请查看日志后再操作')}
  finally{writing.value=false}
}
function resetAuth(){
  controller?.abort();clearTrend()
  data.value=null;currency.value='';codes.value=[];error.value=''
}
onBeforeUnmount(()=>{controller?.abort();trendController?.abort()})
</script>
<style scoped>
.workspace{display:grid;gap:14px;min-height:220px;grid-template-columns:minmax(0,1fr)}
.bar,.scope,.workspace :deep(.line){display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bar .el-button+.el-button{margin-left:0}
.range{width:272px;max-width:100%}.range :deep(.el-date-editor){width:100%;box-sizing:border-box}
.bar .el-button.generate{margin-left:auto}
.scope,.workspace :deep(.line){color:#647794;font-size:13px}
.scope b{color:#314463}
.hint{border:0;background:none;color:#3962bd;cursor:help;padding:0;font:inherit}
.cutoff{font-size:13px;line-height:1.9;padding:5px}
.cards,.costs{display:grid;gap:14px;grid-template-columns:repeat(4,minmax(0,1fr))}
.ads{grid-template-columns:repeat(5,minmax(0,1fr))}
.costs{grid-template-columns:repeat(2,minmax(0,1fr))}
.metric,.workspace :deep(.block){background:white;border:1px solid #e2e9f4;border-radius:14px;padding:18px 21px;min-width:0}
.metric{display:grid;gap:8px;font-size:13px;color:#607392}
.metric:first-child{background:linear-gradient(120deg,#2445a8,#416ce0);color:#fff;border:none}
.metric :deep(.acos-number){font-size:clamp(19px,1.45vw,30px)}
.metric strong{font-size:clamp(19px,1.45vw,30px);color:#162f54;letter-spacing:-.4px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.metric:first-child strong{color:white}
.metric .negative{color:#ce513a}
.workspace :deep(.line){margin-bottom:14px}
.workspace :deep(.line h3){font-size:16px;color:#142f52;margin:0}
.workspace :deep(.line>.el-button){margin-left:auto}
.cost{display:grid;grid-template-columns:80px 1fr 100px 74px;gap:10px;align-items:center;text-align:right;font-size:13px;line-height:34px;font-variant-numeric:tabular-nums}
.cost span:first-child{text-align:left}
.scope .warn{color:#a04610}
@media(max-width:1200px){.metric,.workspace :deep(.block){padding:14px}.cards{gap:8px}.costs{grid-template-columns:1fr}}
@media(max-width:900px){.cards,.ads{grid-template-columns:repeat(2,minmax(0,1fr))}.cost{grid-template-columns:68px 1fr 85px 68px;gap:4px}}
</style>
