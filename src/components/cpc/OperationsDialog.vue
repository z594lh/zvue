<template>
  <el-dialog :model-value="true" width="min(940px, 94vw)" align-center append-to-body
    class="cpc-history-dialog" :close-on-click-modal="false" @closed="emit('close')">
    <template #header>
      <div class="heading"><span>运营历史</span><small>{{ shop }}</small></div>
      <div class="campaign">{{ campaign.name }}</div>
    </template>
    <div class="bar">
      <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" :clearable="false"
        :shortcuts="shortcuts" :disabled-date="future" range-separator="至" />
      <el-select v-model="category" placeholder="全部类型" clearable>
        <el-option v-for="x in categories" :key="x.value" v-bind="x" />
      </el-select>
      <el-select v-model="origin" placeholder="全部来源" clearable>
        <el-option v-for="(label, value) in origins" :key="value" :label="label" :value="value" />
      </el-select>
    </div>
    <div class="note">北京时间 · 包含下属广告组和投放，隐藏预算耗尽、恢复及写入失败记录。平台历史仅含已补查的数据。</div>
    <OperationTimeline :rows="rows" :loading="loading" :error="error" @retry="load" />
    <template #footer>
      <div class="pages"><span>共 {{ total }} 条</span>
        <el-pagination small background :total="total" :page-size="20" :current-page="page"
          layout="prev, pager, next" :pager-count="5" :disabled="loading" @current-change="!error && go($event)" />
      </div>
    </template>
  </el-dialog>
</template>
<script setup>
/* eslint-disable no-undef */
import { ref, watch, onBeforeUnmount } from 'vue'
import { getCpcChangeHistory } from '@/services/cpc'
import { historyDates, historyCategories } from '@/utils/cpcHistory'
import OperationTimeline from '../operation-history/OperationTimeline.vue'
import { origins } from '../operation-history/operationText'

const props = defineProps({ campaign: { type: Object, required: true }, shop: String, shopId: [Number, String] })
const emit = defineEmits(['close'])
const dates = ref(historyDates(30)), category = ref(''), origin = ref('')
const categories = historyCategories('campaign', 'all')
const shortcuts = [7, 30, 90].map(n => ({ text: '近 ' + n + ' 天', value: () => historyDates(n).map(d => new Date(d + 'T12:00:00')) }))
const future = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') > historyDates(1)[1]
const page = ref(1), total = ref(0), rows = ref([]), loading = ref(false), error = ref('')
let request = 0
async function load() {
  const seq = ++request
  loading.value = true
  error.value = ''
  rows.value = []
  try {
    const { data } = await getCpcChangeHistory({
      shop_id: props.shopId, campaign_id: props.campaign.campaign_id, scope: 'campaign', view: 'operations',
      start_date: dates.value[0], end_date: dates.value[1], timezone: 'Asia/Shanghai',
      category: category.value, origin: origin.value, page: page.value, page_size: 20
    })
    if (seq !== request) return
    if (data.status !== 'success' || data.data.view !== 'operations') throw new Error()
    rows.value = data.data.list
    total.value = data.data.total
  } catch {
    if (seq === request) { total.value = 0; error.value = '读取运营历史失败' }
  } finally {
    if (seq === request) loading.value = false
  }
}
function go(n) { page.value = n; load() }
watch([dates, category, origin], () => go(1), { immediate: true })
onBeforeUnmount(() => { request++ })
</script>
<style scoped>
.heading,.pages,.bar { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
.heading { font-weight:650; font-size:18px; color:#142947 }
.campaign { margin-top:6px; color:#516481; overflow-wrap:anywhere }
.bar :deep(.el-select) { width:155px }
.bar :deep(.el-date-editor) { flex:1; min-width:245px }
.note,small,.pages { color:#697b96; font-size:12px; font-weight:400; line-height:1.6 }
small { display:block; margin-top:2px }
.note { margin:10px 0 }
.pages { justify-content:space-between }
</style>
