<template>
  <div class="change-history">
    <div class="history-toolbar">
      <span class="filter-label">历史日期</span>
      <el-date-picker v-model="dates" type="daterange" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" :clearable="false" :disabled="loading" :disabled-date="disabledDate" :shortcuts="shortcuts" @change="search" />
      <el-select v-model="timeZone" aria-label="历史时区" :disabled="loading" @change="changeTimezone">
        <el-option v-for="item in historyTimezones" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-select v-model="category" placeholder="全部历史类别" aria-label="历史类别" :disabled="loading" @change="search">
        <el-option label="全部历史类别" value="" />
        <el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-select v-model="changeType" placeholder="全部更改类型" aria-label="更改类型" :disabled="loading" @change="search">
        <el-option label="全部更改类型" value="" />
        <el-option v-for="item in filterOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-select v-if="scope === 'campaign'" v-model="view" aria-label="历史范围" :disabled="loading" @change="changeView">
        <el-option label="活动历史（默认）" value="console" /><el-option label="含所有广告组（扩展）" value="all" />
      </el-select>
      <el-select v-model="source" aria-label="操作来源" placeholder="全部操作来源" clearable :disabled="loading" @change="search">
        <el-option label="ERP" value="ERP" /><el-option label="平台记录（来源未确认）" value="PLATFORM" />
      </el-select>
      <el-select v-model="syncStatus" aria-label="平台历史" placeholder="全部关联状态" clearable :disabled="loading" @change="search">
        <el-option label="未关联" value="pending" /><el-option label="已有平台记录" value="synced" /><el-option label="历史异常或写入失败" value="failed" />
      </el-select>
      <el-button :icon="Refresh" :loading="loading" :disabled="!shopId" @click="search">刷新</el-button>
      <el-button v-if="canManageCpc" type="primary" plain :disabled="!shopId || !campaignId || loading" @click="openManual">手动补查</el-button>
    </div>
    <div class="history-note">
      ERP 和 AI 的广告操作会自动留痕。其他渠道的更改仅在手动补查后显示。刷新、筛选和翻页只读本地记录。
      <el-tooltip content="按所选时区筛选和显示，金额使用账户原币。平台不提供操作人，只有匹配结果唯一时才关联 ERP 记录。" placement="top">
        <el-icon class="history-help"><QuestionFilled /></el-icon>
      </el-tooltip>
    </div>
    <el-dialog v-model="manualOpen" title="补查亚马逊广告历史" width="min(460px, 94vw)" append-to-body
      :show-close="!checking" :close-on-click-modal="false" :close-on-press-escape="!checking">
      <el-form label-position="top" :disabled="checking">
        <div class="manual-scope">{{ scope === 'group' ? '广告组' : '广告活动' }} #{{ scope === 'group' ? adGroupId : campaignId }}</div>
        <el-form-item label="更改对象">
          <el-select v-model="manualKind" style="width:100%">
            <el-option v-for="item in kinds" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item :label="'日期 · ' + timezoneLabel">
          <el-date-picker v-model="manualDates" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
            :clearable="false" :disabled-date="manualDisabled" style="width:100%" />
        </el-form-item>
      </el-form>
      <p class="history-note">最近 90 天内，每次最多查 7 天。只读取所选范围的历史，不会修改广告。补查成功后列表会切换到所选日期并清除筛选。</p>
      <el-alert v-if="manualError" type="warning" :title="manualError" :closable="false" show-icon />
      <template #footer>
        <el-button :disabled="checking" @click="manualOpen=false">取消</el-button>
        <el-button type="primary" :loading="checking" :disabled="!canManageCpc" @click="checkHistory">开始补查</el-button>
      </template>
    </el-dialog>
    <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon />
    <el-table :data="rows" v-loading="loading" stripe border row-key="id" class="history-table" :empty-text="loadError ? '读取失败，请重试' : !shopId ? '请先选择店铺' : '本地没有符合条件的历史记录'">
      <el-table-column label="更改类型" min-width="350">
        <template #default="{ row }">
          <span class="history-title" :title="historyChange(row)">{{ historyChange(row) }}</span>
          <el-tooltip v-if="row.changeType === 'IN_BUDGET'" content="Amazon 自动记录预算耗尽或恢复可用，并非人工修改预算金额。" placement="top">
            <el-icon class="history-help"><QuestionFilled /></el-icon>
          </el-tooltip>
          <div v-if="historyDetail(row)" class="history-detail" :title="historyDetail(row)">{{ historyDetail(row) }}</div>
        </template>
      </el-table-column>
      <el-table-column label="从" min-width="120" show-overflow-tooltip>
        <template #default="{ row }">{{ historyValue(row, 'previousValue', timeZone) }}</template>
      </el-table-column>
      <el-table-column label="到" min-width="120" show-overflow-tooltip>
        <template #default="{ row }">{{ historyValue(row, 'newValue', timeZone) }}</template>
      </el-table-column>
      <el-table-column :label="`日期和时间（${timezoneLabel}）`" width="240">
        <template #default="{ row }">{{ historyTime(row.timestamp, timeZone) }}</template>
      </el-table-column>
      <el-table-column label="操作来源" width="170">
        <template #default="{ row }">
          <el-tooltip :content="sourceTip(row)" placement="top">
            <span>{{ row.source === 'ERP' ? 'ERP' : '平台（来源未确认）' }}{{ row.match_method === 'rule_unique' ? ' · 规则关联' : '' }}</span>
          </el-tooltip>
          <div v-if="row.operator_name" class="history-detail">{{ row.operator_name }}</div>
          <el-tag v-if="row.audit_context?.source==='AI'" size="small" effect="plain">AI托管 · {{ row.audit_context.confirmation_id?'确认批次':'每日优化' }} #{{ row.audit_context.confirmation_id || row.audit_context.run_id }}</el-tag>
          <div v-if="row.audit_context" class="history-detail">{{ row.audit_context.confirmation_id?'确认':'发起' }}：{{ row.audit_context.initiated_by?.name || '—' }}</div>
          <div v-if="row.audit_context?.proposed_by" class="history-detail">提问：{{ row.audit_context.proposed_by.name }} · 会话 #{{ row.audit_context.conversation_id }}</div>
        </template>
      </el-table-column>
      <el-table-column label="广告修改回执" width="130"><template #default="{row}"><el-tag v-if="row.source==='ERP'" size="small" :type="row.write_status==='accepted'?'success':row.write_status==='failed'?'danger':'warning'">{{ ({accepted:'已接受',failed:'写入失败',unknown:'待核实',requesting:'待回执'})[row.write_status] || '未记录' }}</el-tag><span v-else class="history-detail">平台事件</span></template></el-table-column>
      <el-table-column label="平台历史" width="145">
        <template #default="{ row }">
          <el-tooltip :content="statusTip(row)" placement="top">
            <el-tag size="small" :type="row.sync_status === 'synced' ? 'success' : 'info'">{{ row.sync_status === 'synced' ? (row.source === 'ERP' ? '已关联' : '平台记录') : row.write_status === 'failed' ? '无需关联' : '未关联' }}</el-tag>
          </el-tooltip>
          <div v-if="row.write_status && row.write_status !== 'accepted'" class="history-detail">{{ ({ requesting:'写入结果待核实', unknown:'写入结果待核实', failed:'广告写入失败' })[row.write_status] }}</div>
        </template>
      </el-table-column>
    </el-table>
    <div class="history-footer">
      <span class="history-note">本地统一历史 · 平台补全保留ERP来源及原始证据 · 按时间从新到旧</span>
      <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[50,100,200]" :disabled="loading" layout="total, sizes, prev, pager, next" @change="fetchData()" />
    </div>
  </div>
</template>

<script setup>
import { canManageCpc } from '@/composables/useCpcAccess'
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { Refresh, QuestionFilled } from '@element-plus/icons-vue'
import { getCpcChangeHistory, checkCpcChangeHistory } from '@/services/cpc'
import { ElMessage } from 'element-plus'
import { useCpcEntityRefresh } from '@/composables/useCpcEntityRefresh'
import { historyChange, historyDetail, historyValue, historyTime, historyDates, historyFilters, historyCategories, historyTimezones } from '@/utils/cpcHistory'

const props = defineProps({
  shopId: { type: [Number, String], default: null },
  campaignId: { type: [Number, String], required: true },
  adGroupId: { type: [Number, String], default: null },
  scope: { type: String, default: 'campaign' }
})
const dates = ref(historyDates()), changeType = ref('')
const timeZone = ref('Asia/Shanghai')
const timezoneLabel = computed(() => historyTimezones.find(item => item.value === timeZone.value)?.label || timeZone.value)
const source = ref(''), syncStatus = ref(''), view = ref('console'), category = ref('')
const rows = ref([]), loading = ref(false), loadError = ref('')
const page = ref(1), pageSize = ref(50), total = ref(0)
const manualOpen = ref(false), checking = ref(false), manualError = ref('')
const manualKind = ref(''), manualDates = ref([])
const kinds = computed(() => [
  ...(props.scope === 'campaign' ? [{ value: 'CAMPAIGN', label: '广告活动 · 预算、广告位、状态等' }] : []),
  { value: 'AD_GROUP', label: '广告组 · 默认出价、状态等' },
  { value: 'AD', label: '商品广告' }, { value: 'KEYWORD', label: '关键词' },
  { value: 'NEGATIVE_KEYWORD', label: '否定关键词' },
  { value: 'PRODUCT_TARGETING', label: '商品投放及否定商品投放' },
  { value: 'THEME', label: '投放主题' }
])
let scopeVersion = 0
const filterOptions = computed(() => historyFilters(props.scope))
const categoryOptions = computed(() => historyCategories(props.scope, view.value))
const shortcuts = [7, 30, 90].map(days => ({ text: `近${days}天`, value: () => historyDates(days, timeZone.value).map(day => new Date(`${day}T12:00:00`)) }))
let requestVersion = 0
onBeforeUnmount(() => { requestVersion++; scopeVersion++ })

function disabledDate(date) {
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
  const [, last] = historyDates(90, timeZone.value)
  return day > last
}

async function fetchData() {
  const version = ++requestVersion
  rows.value = []; loadError.value = ''
  if (!props.shopId || !props.campaignId || (props.scope === 'group' && !props.adGroupId)) { total.value = 0; loading.value = false; return false }
  if (!Array.isArray(dates.value) || dates.value.length !== 2) { loadError.value = '请选择有效历史日期'; loading.value = false; return false }
  loading.value = true
  try {
    const response = await getCpcChangeHistory({
      shop_id: props.shopId, campaign_id: String(props.campaignId), scope: props.scope,
      ...(props.scope === 'group' ? { ad_group_id: String(props.adGroupId) } : {}),
      start_date: dates.value[0], end_date: dates.value[1], change_type: changeType.value,
      source: source.value, sync_status: syncStatus.value, view: view.value, category: category.value,
      timezone: timeZone.value,
      page: page.value, page_size: pageSize.value
    })
    if (version !== requestVersion) return false
    const data = response.data.data
    if (response.data.status !== 'success' || !Array.isArray(data?.list)) throw new Error('历史记录响应异常')
    rows.value = data.list; total.value = data.total
    return true
  } catch (error) {
    if (version === requestVersion) { total.value = 0; loadError.value = error.response?.data?.message || '读取 Amazon 更改历史失败，请稍后重试' }
    return false
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

function sourceTip(row) {
  if (row.source !== 'ERP') return 'Amazon返回的记录，接口不提供操作人或操作渠道；未与ERP唯一关联，不代表一定在后台操作。'
  return row.match_method === 'rule_unique'
    ? `ERP操作与平台事件按规则唯一关联，非平台确认归因；原始提交 ${historyTime(row.local_started_ms, timeZone.value)}（${timezoneLabel.value}），原始前值 ${JSON.stringify(row.local_before)}，提交值 ${JSON.stringify(row.local_after)}。`
    : 'ERP本地留痕，保留后端认证操作人；未获平台历史补全前，显示的是本地已观察前值和实际提交值。'
}
function statusTip(row) {
  if (row.sync_status === 'synced') return '本地已保存平台事件。规则关联不代表平台确认了操作人。'
  if (row.write_status === 'failed') return '广告修改已明确失败。'
  return '暂未关联平台事件。请以修改回执和广告当前状态为准，避免重复提交。'
}
function openManual() {
  manualDates.value = historyDates(3, timeZone.value)
  manualKind.value = kinds.value[0].value
  manualError.value = ''
  manualOpen.value = true
}
function manualDisabled(date) {
  const [first] = historyDates(90, timeZone.value)
  return disabledDate(date) || date < new Date(first + 'T00:00:00')
}
async function checkHistory() {
  if (!canManageCpc.value || checking.value || !manualOpen.value) return
  const [start, end] = manualDates.value || []
  if (!start || !end || Date.parse(end) - Date.parse(start) > 6 * 86400000) {
    manualError.value = '请选择最多 7 个自然日'
    return
  }
  const version = scopeVersion
  checking.value = true
  manualError.value = ''
  try {
    const { data } = await checkCpcChangeHistory({
      shop_id: props.shopId, campaign_id: String(props.campaignId), scope: props.scope,
      ...(props.scope === 'group' ? { ad_group_id: String(props.adGroupId) } : {}),
      entity_type: manualKind.value, start_date: start, end_date: end, timezone: timeZone.value
    })
    if (version !== scopeVersion) return
    if (data.status !== 'success' || !Number.isInteger(data.data?.received)) {
      manualError.value = '未取得补查结果，请刷新历史核对'
      return
    }
    const result = data.data
    manualOpen.value = false
    dates.value = [start, end]
    source.value = syncStatus.value = changeType.value = category.value = ''
    view.value = props.scope === 'campaign' && manualKind.value !== 'CAMPAIGN' ? 'all' : 'console'
    ElMessage.success('查到 ' + result.received + ' 条平台记录，关联 ' + result.reconciled + ' 条 ERP 操作')
    await search()
  } catch (error) {
    if (version === scopeVersion) manualError.value = error.response?.data?.message || '补查结果未确认，请刷新本地记录后核对'
  } finally {
    if (version === scopeVersion) checking.value = false
  }
}
function search() { page.value = 1; return fetchData() }
function changeTimezone() {
  const [, today] = historyDates(90, timeZone.value)
  if (dates.value?.[1] > today) dates.value = [dates.value[0] > today ? today : dates.value[0], today]
  return search()
}
function changeView() { category.value = ''; return search() }
watch(() => [props.shopId, props.campaignId, props.adGroupId, props.scope], () => {
  scopeVersion++
  manualOpen.value = checking.value = false
  changeType.value = category.value = ''
  view.value = 'console'
  page.value = 1
  fetchData()
}, { immediate: true })
// 公共栏同步成功后仅重读当前表，保留历史日期、筛选和分页。
useCpcEntityRefresh(fetchData)
</script>

<style scoped>
.manual-scope { margin-bottom: 16px; color: #506480; font-size: 13px; }
.change-history { background: #fff; min-width: 0; }
.history-toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.filter-label { color: #606266; font-size: 13px; }
.history-toolbar :deep(.el-date-editor) { flex: 0 1 290px; width: 290px; }
.history-toolbar :deep(.el-select) { width: 180px; }
.history-note { color: #8492a6; font-size: 12px; line-height: 1.8; }
.history-table { margin-top: 12px; font-variant-numeric: tabular-nums; }
.history-title { white-space: normal; overflow-wrap: anywhere; line-height: 1.6; }
.history-detail { font-size: 12px; color: #8492a6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.history-help { color: #8492a6; margin-left: 5px; vertical-align: middle; }
.history-footer { display: flex; gap: 12px; flex-wrap: wrap; justify-content: space-between; align-items: center; margin-top: 16px; }
@media (max-width: 700px) { .history-footer { overflow-x: auto; } }
</style>
