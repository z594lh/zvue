<template>
  <el-dialog :model-value="true" align-center append-to-body :close-on-click-modal="false"
    width="min(990px, 95vw)" class="sku-operations-dialog" @closed="$emit('close')">
    <template #header>
      <div class="top"><strong>运营历史</strong><span>{{ item.shopName }} · {{ marketLabel(item.market) }}</span></div>
      <div class="product">{{ item.name }} <span>{{ item.sku }}</span></div>
    </template>
    <div class="controls">
      <el-button-group>
        <el-button :icon="ArrowLeft" aria-label="前一天" @click="shift(-1)" />
        <el-button :type="isAnchorDay ? 'primary' : ''" plain @click="preset(0)">当天</el-button>
        <el-button :icon="ArrowRight" aria-label="后一天" @click="shift(1)" />
      </el-button-group>
      <el-button v-for="n in [3,7]" :key="n" :type="radius===n?'primary':''" plain @click="preset(n)">前后 {{ n }} 天</el-button>
      <el-date-picker v-model="dates" :editable="false" type="daterange" range-separator="至" value-format="YYYY-MM-DD"
        :clearable="false" @change="radius=null" />
      <el-select v-model="actor" aria-label="按操作人筛选" clearable filterable placeholder="全部操作人">
        <el-option v-for="(label,key) in actors" :key="key" :value="key" :label="label" />
      </el-select>
    </div>
    <div class="tabs">
      <button v-for="(name,key) in tabs" :key="key" :aria-pressed="kind===key" @click="kind=key">
        {{ name }} <b>{{ loading || error ? '–' : key==='all' ? counts.listing+counts.ads : counts[key] }}</b>
      </button>
      <span>{{ zone==='America/Los_Angeles' ? '美西时间' : zone }} · 悬停查看北京时间</span>
    </div>
    <OperationTimeline class="sku-timeline" :rows="rows" :zone="zone" :shop-id="item.shopId" :sku="item.sku" :loading="loading" :error="error" @retry="load" />
    <template #footer>
      <div class="footer">
        <div class="note">
          <div v-if="!adsAvailable">该店铺未绑定广告账户，仅显示 Listing。</div>
          Listing 仅含 ERP 提交，已接受不代表已生效。广告仅含已记录的运营变更和已补查的平台记录。
          <div>共享广告可能涉及多个 SKU。当前关联仅供排查，不能据此认定业绩变化原因。</div>
        </div>
        <el-pagination small background layout="prev, pager, next" :page-size="20" :total="total"
          :current-page="page" :pager-count="5" :disabled="loading" @current-change="go" />
      </div>
    </template>
  </el-dialog>
</template>
<script setup>
/* eslint-disable no-undef */
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { marketLabel } from '@/services/amazon/marketplaces'
import OperationTimeline from './OperationTimeline.vue'
import { readOperations } from './readOperations'
const props=defineProps({item:{type:Object,required:true},date:{type:String,required:true}})
const emit=defineEmits(['close','viewed'])
const tabs={all:'全部',listing:'Listing',ads:'广告'}
const dates=ref([props.date,props.date]), radius=ref(0), kind=ref('all'), actor=ref(''), actors=ref({})
const isAnchorDay=computed(()=>dates.value[0]===props.date && dates.value[1]===props.date)
const loading=ref(false), error=ref(''), rows=ref([]), page=ref(1), total=ref(0), counts=ref({})
const zone=ref(props.item.zone), adsAvailable=ref(true)
let revision=0
// 这里只做日历日期加减。真实时间范围由服务端按站点时区换算。
function move(day,n) {
  const date=new Date(day+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+n)
  return date.toISOString().slice(0,10)
}
function preset(n) {
  radius.value=n
  dates.value=[move(props.date,-n), move(props.date,n)]
}
function shift(n) {
  radius.value=null
  dates.value=dates.value.map(day=>move(day,n))
}
function go(n) {
  if (!loading.value && !error.value && page.value!==n) { page.value=n; load() }
}
async function load() {
  const seq=++revision
  loading.value=true
  error.value=''
  rows.value=[]
  try {
    const [start,end]=dates.value
    if (!start || !end || start>end || end>move(start,89)) throw new RangeError()
    const result=await readOperations(props.item,start,end,{page:page.value,kind:kind.value,actor:actor.value || ''})
    if (seq!==revision) return
    zone.value=result.zone
    rows.value=result.list
    actors.value=result.actors
    counts.value=result.counts
    adsAvailable.value=result.ads_available
    total.value=result.total
    page.value=result.page
    if (start===end && !actor.value && kind.value==='all') emit('viewed',start)
  } catch(e) {
    if (seq!==revision) return
    error.value=e instanceof RangeError?'日期范围最多 90 天':e.response?.data?.message || '读取运营历史失败'
    actors.value={}
    counts.value={}
    total.value=0
  } finally { if (seq===revision) loading.value=false }
}
watch(dates,()=>{actor.value=''})
watch([dates,kind,actor],()=>{page.value=1;load()},{immediate:true})
onBeforeUnmount(()=>{revision++})
</script>
<style scoped>
.top,.controls,.tabs,.footer{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.top strong{font-size:18px;color:#132c50}
.top span{background:#eef4ff;color:#355ba6;padding:3px 8px;border-radius:5px;font-size:12px}
.product{margin-top:7px;color:#314968;font-size:14px;overflow-wrap:anywhere}
.product span{margin-left:6px;color:#7888a0;font-size:13px}
.controls :deep(.el-button+.el-button){margin-left:0}
.controls :deep(.el-select){width:155px}
.controls :deep(.el-date-editor){flex:1;min-width:250px}
.tabs{margin:12px 0 8px;gap:6px}
.tabs button{background:none;color:#50627b;font:inherit;border:none;padding:7px 12px;border-radius:7px;cursor:pointer}
.tabs button:hover,.tabs button[aria-pressed=true]{background:#eaf1ff;color:#2454c5}
.tabs b{font-size:12px;margin-left:3px}
.tabs span,.note{color:#6a7d98;font-size:12px;line-height:1.65}
.tabs span{margin-left:auto}
.footer{justify-content:space-between;text-align:left}
.note{max-width:650px;flex:1;min-width:260px}
.timeline.sku-timeline{height:clamp(210px,calc(100vh - 344px),570px)}
@media(max-width:870px){.timeline.sku-timeline{height:40vh}}
</style>
