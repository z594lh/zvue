<template>
  <section>
    <div class="toolbar">
      <h3>每日核对 <small>全期 {{ data.report_count }} 份日报</small></h3>
      <div class="range">
        <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          :disabled-date="disabledDate" :clearable="false" style="max-width:286px" @change="load(1)"/>
        <el-button :disabled="!filtered" @click="reset">重置</el-button>
      </div>
    </div>
    <el-alert v-if="error" type="error" :closable="false" :title="error">
      <el-button link type="primary" @click="load(page)">重试</el-button>
    </el-alert>
    <el-table v-loading="busy" :data="rows" row-key="day" empty-text="暂无日期">
      <el-table-column prop="day" label="站点日期" width="124"/>
      <el-table-column v-for="(label,key) in columns" :key="key" :label="label" align="right" min-width="118">
        <template #default="{row}">
          <span :class="{warn:key==='residual' && Number(row.residual)}">{{ key==='delta'?signed(row[key]):money(row[key]) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="经营状态" min-width="142">
        <template #default="{row}"><span :class="{muted:row.business==null}">{{ status(row) }}</span></template>
      </el-table-column>
      <el-table-column label="来源" width="76" fixed="right">
        <template #default="{row}"><el-button link type="primary" v-bind="sourceIndicator(row)" @click="$emit('open',row)">明细</el-button></template>
      </el-table-column>
    </el-table>
    <div class="toolbar footer">
      <small>此处日期只筛选每日明细，顶部金额保持不变</small>
      <el-pagination background :page-sizes="[10,20,50]" :page-size="size" :total="total" :current-page="page"
        layout="total, sizes, prev, pager, next" :pager-count="5" @size-change="resize" @current-change="load"/>
    </div>
  </section>
</template>
<script setup>
import { useFinanceVisits } from './useFinanceVisits'
import { ref, computed, onBeforeUnmount } from 'vue'
import { finance, money } from '@/services/finance/shopFinance'
const props = defineProps({ data: Object, params: Object })
defineEmits(['open'])
const { sourceIndicator } = useFinanceVisits(props)
const full = [props.params.start, props.params.end]
const columns = { business:'经营净额', finance:'平台净收入', delta:'调整额', residual:'未解释差额' }
const signed = v => (Number(v)>0?'+':'')+money(v)
const dates = ref([...full]), rows = ref(props.data.days), page = ref(1), size = ref(10)
const total = ref(props.data.day_count), busy = ref(false), error = ref('')
const filtered = computed(() => dates.value[0]!==full[0] || dates.value[1]!==full[1])
const disabledDate = d => {
  const day = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
  return day<full[0] || day>full[1]
}
function status (r) {
  if (r.business==null) return r.day>props.data.clock.closed ? '站点日未结束' : '日报未生成'
  if (r.queued) return '待重算'
  if (!r.checked) return '日报待核对'
  if (!r.ads_ready) return '广告待齐'
  return Number(r.pending) ? r.pending+' 件暂估' : '发货费用已核实'
}
function reset () { dates.value = [...full]; load(1) }
function resize (n) { size.value = n; load(1) }
let request
async function load (n) {
  request?.abort()
  request = new AbortController()
  const {signal} = request
  page.value = n
  const [start,end] = dates.value
  error.value = ''
  busy.value = true
  rows.value = []
  try {
    const result = !filtered.value && n===1 && size.value===10 ? props.data :
      await finance('business',{...props.params,start,end,view:'days',page:n,size:size.value},signal)
    if (!signal.aborted) { rows.value = result.days; total.value = result.day_count }
  } catch (e) {
    if (!signal.aborted) error.value = e.response?.data?.message || '每日核对加载失败'
  } finally { if (!signal.aborted) busy.value = false }
}
onBeforeUnmount(() => request?.abort())
</script>
<style scoped>
.toolbar,.range{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.toolbar{justify-content:space-between;margin-bottom:15px}
.footer{margin:16px 0 0}
h3{font-size:16px;margin:0}
small,.muted{color:#687b98;font-weight:400;font-size:13px}
small{margin-left:5px}
.warn{color:#c94e1c}
.el-pagination{flex-wrap:wrap;row-gap:6px}
</style>
