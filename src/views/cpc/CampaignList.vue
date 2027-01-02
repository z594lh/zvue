<template>
  <CpcLayout active-tab="campaigns" :refresh-handler="fetchData" @shop-change="onShopChange">
    <section class="campaigns">
      <div class="tools">
        <el-input v-model="filter.search" placeholder="活动名称 / ID" clearable class="search" :prefix-icon="Search" @keyup.enter="search" @clear="search" />
        <el-select v-model="filter.state" placeholder="全部状态" clearable @change="search">
          <el-option label="启用" value="enabled" /><el-option label="暂停" value="paused" /><el-option label="归档" value="archived" />
        </el-select>
        <el-select v-model="filter.targetingType" placeholder="全部类型" clearable @change="search">
          <el-option label="自动" value="AUTO" /><el-option label="手动" value="MANUAL" />
        </el-select>
        <el-button :icon="Filter" :type="advanced || filterCount ? 'primary' : ''" plain @click="advanced = !advanced">指标筛选{{ filterCount ? ' · '+filterCount : '' }}</el-button>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button text @click="resetFilter">重置</el-button>
        <el-button class="create" type="primary" :icon="Plus" :disabled="!canManageCpc || !shopId" @click="goCreate">创建广告</el-button>
      </div>
      <div v-show="advanced" class="filters" @keyup.enter="search">
        <div v-for="col in ranges" :key="col.key">
          <label>{{ col.label }}{{ col.percent ? ' (%)' : '' }}</label>
          <el-input-number v-model="filter[col.key+'_gte']" :min="0" :precision="col.integer ? 0 : 2" :controls="false" placeholder="最低" size="small" />
          <span>–</span>
          <el-input-number v-model="filter[col.key+'_lte']" :min="0" :precision="col.integer ? 0 : 2" :controls="false" placeholder="最高" size="small" />
        </div>
      </div>
      <div v-loading="loading" class="results">
        <div class="overview">
          <div v-for="col in cards" :key="col.key">
            <small>{{ col.label }}{{ col.percent ? '' : col.integer ? '' : currency ? ' · '+currency : '' }}</small>
            <strong>{{ format(summary?.[col.key],col) }}</strong>
          </div>
        </div>
        <div class="tools heading">
          <strong>广告活动</strong><span class="count">{{ total }}</span>
          <span class="hint">上方合计覆盖全部匹配活动 · 订单及销售额按 7 天归因</span>
          <el-select v-model="order" class="ordering" @change="changeOrder">
            <el-option v-for="c in sorts" :key="c.key" :label="c.label + (order===c.key && direction==='asc' ? ' ↑' : order===c.key ? ' ↓' : '')" :value="c.key" />
          </el-select>
          <el-tooltip content="优先采用平台创建事件。缺失时按投放开始日期排序，同时间按活动 ID 升序。" placement="top">
            <el-icon class="help"><QuestionFilled /></el-icon>
          </el-tooltip>
          <el-button :disabled="!shopId" @click="goToDailySummary">汇总每日数据</el-button>
          <el-dropdown @command="handleExport" :disabled="!total || exporting">
            <el-button :icon="Download" :loading="exporting" :disabled="!total">导出</el-button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="page">当前页</el-dropdown-item>
              <el-dropdown-item command="all">全部筛选结果</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
          <el-popover trigger="click" width="300" placement="bottom-end">
            <template #reference><el-button :icon="Setting">列设置</el-button></template>
            <el-checkbox-group v-model="visible" class="options">
              <el-checkbox v-for="c in columns" :key="c.key" :value="c.key">{{ c.label }}</el-checkbox>
            </el-checkbox-group>
            <el-button link type="primary" @click="resetColumns">恢复默认列</el-button>
          </el-popover>
        </div>
        <div class="grid">
          <table>
            <thead>
              <tr>
                <th class="name">广告活动</th>
                <th v-for="col in shown" :key="col.key" :class="{number: col.metric}" :aria-sort="order===col.key ? (direction==='asc' ? 'ascending' : 'descending') : undefined">
                  <button v-if="col.sort" :class="{chosen: order===col.key}" :title="col.tip || col.label" @click="sortBy(col.key)">
                    {{ col.label }} <span>{{ order===col.key ? direction==='asc' ? '↑' : '↓' : '↕' }}</span>
                  </button>
                  <template v-else>{{ col.label }}</template>
                </th>
                <th class="actions">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in tableData" :key="row.campaign_id">
                <td class="name">
                  <button v-bind="visit(['campaign',shopId,row.campaign_id])" @click="goToCampaignDetail(row)">{{ row.name }}</button>
                  <small>{{ row.campaign_id }}</small>
                </td>
                <td v-for="col in shown" :key="col.key" :class="{number: col.metric}">
                  <template v-if="col.key==='state'">
                    <el-tag v-if="row.state==='ARCHIVED'" type="info" size="small">归档</el-tag>
                    <el-switch v-else :model-value="row.state==='ENABLED'" :disabled="!editable(row) || row._loading" :loading="row._loading" @change="toggleState(row, $event)" />
                  </template>
                  <template v-else-if="col.key==='targeting_type'">{{ typeLabel(row.targeting_type) }}</template>
                  <template v-else-if="col.key==='bidding_strategy_label'">{{ row.bidding_strategy_label || row.bidding_strategy || '—' }}</template>
                  <template v-else-if="col.key==='end_date' && editable(row)">
                    <button v-if="!row._editingEndDate" class="edit" @click="startEditEndDate(row)">{{ row.end_date || '设置' }}</button>
                    <el-date-picker v-else v-model="row._editEndDate" type="date" value-format="YYYY-MM-DD" clearable :disabled="row._endDateSaving" size="small" style="width:136px" @change="saveEndDate(row)" @blur="saveEndDate(row)" />
                  </template>
                  <template v-else-if="col.key==='daily_budget' && editable(row)">
                    <button v-if="!row._editingBudget" class="edit" @click="startEditBudget(row)">{{ format(row.daily_budget,col) }}</button>
                    <el-input-number v-else v-model="row._editBudget" :disabled="row._budgetSaving" :min="0.01" :step="0.01" :precision="2" size="small" controls-position="right" style="width:112px" @blur="saveBudget(row)" @keyup.enter="saveBudget(row)" />
                  </template>
                  <template v-else-if="col.key==='created'">
                    <span :title="row.created_ms ? '平台创建时间 · 北京时间' : '缺少创建记录，按开始日期排序'">{{ row.created_ms ? historyTime(row.created_ms).split(' ')[0] : '—' }}</span>
                  </template>
                  <template v-else>{{ col.metric ? format(row[col.key],col) : row[col.key] || '—' }}</template>
                </td>
                <td class="actions">
                  <button v-bind="visit(['daily', shopId, row.campaign_id])" @click="openAnalysis(row)">每日数据</button>
                  <button v-bind="visit(['history', shopId, row.campaign_id])" @click="historyRow=row">历史记录</button>
                </td>
              </tr>
            </tbody>
          </table>
          <el-empty v-if="!loading && !tableData.length" :description="error || (shopId ? '暂无匹配的广告活动' : '请选择店铺')" />
        </div>
        <div class="pagination">
          <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[10,20,50,100]" layout="total, sizes, prev, pager, next, jumper" background :disabled="loading" @change="paginate" />
        </div>
      </div>
    </section>
    <AnalysisDialog :key="shopId" v-model="analysisVisible" :title="analysisTitle" :shop-id="shopId" :campaign-id="analysisCampaignId" />
    <OperationsDialog v-if="historyRow" :campaign="historyRow" :shop-id="shopId" :shop="shopLabel" @close="historyRow=null" />
  </CpcLayout>
</template>

<script setup>
import { computed, ref, reactive, watch, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Filter, Download, Plus, QuestionFilled, Search, Setting } from '@element-plus/icons-vue'
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { canManageCpc, useCpcTableAccess, cpcWriteError } from '@/composables/useCpcAccess'
import { useCpcDateRange } from '@/composables/useCpcDateRange'
import { marketLabel } from '@/services/amazon/marketplaces'
import CpcLayout from '@/components/cpc/CpcLayout.vue'
import AnalysisDialog from '@/components/cpc/AnalysisDialog.vue'
import OperationsDialog from '@/components/cpc/OperationsDialog.vue'
import { cards, columns, ranges, sorts, typeLabel, format, useCampaignColumns, exportCampaigns } from '@/components/cpc/campaignColumns'
import { getCpcCampaigns, updateCpcCampaign } from '@/services/cpc'
import { historyTime } from '@/utils/cpcHistory'

const router = useRouter()
const { visit } = useVisitMarks()
const { startDate, endDate } = useCpcDateRange()
const { visible, shown, resetColumns, loadColumns } = useCampaignColumns()
const shopId = ref(null)
const shopLabel = ref('')
const analysisVisible = ref(false), analysisTitle = ref(''), analysisCampaignId = ref(null), historyRow = ref(null)
const loading = ref(false), exporting = ref(false), advanced = ref(false), error = ref('')
const total = ref(0), tableData = ref([]), summary = ref(null), currency = ref('')
const page = ref(1), pageSize = ref(10), order = ref('created'), direction = ref('asc')
const filter = reactive({ state:'enabled', search:'', targetingType:'' })
const rangeKeys = ranges.flatMap(c => [c.key + '_gte', c.key + '_lte'])
const filterCount = computed(() => ranges.filter(c => filter[c.key+'_gte'] != null || filter[c.key+'_lte'] != null).length)
useCpcTableAccess(tableData, ref(false), ['_editingBudget', '_editingEndDate'])
const editable = row => canManageCpc.value && row.state !== 'ARCHIVED' && row._shopId === shopId.value && tableData.value.includes(row)

let generation = 0, loaded = null, requested
function pendingDate() {
  return loading.value && requested?.start_date === startDate.value && requested?.end_date === endDate.value
}
function clearRows() {
  loaded = null
  tableData.value = []
  total.value = 0
  summary.value = null
  currency.value = ''
}
function onShopChange(id, shop) {
  shopLabel.value = shop ? shop.shop_name + ' · ' + marketLabel(shop.marketplace_id) : ''
  shopId.value = id
  analysisVisible.value = false
  historyRow.value = null
  clearRows()
  search()
}
function params() {
  const query = {
    shop_id:shopId.value, page:page.value, page_size:pageSize.value, sort_by:order.value, sort_dir:direction.value,
    search:filter.search, state:filter.state, targeting_type:filter.targetingType, start_date:startDate.value, end_date:endDate.value
  }
  for (const key of rangeKeys) if (filter[key] != null) query[key] = filter[key]
  return query
}
async function fetchData() {
  const seq = ++generation
  error.value = ''
  if (!shopId.value) { loading.value = false; clearRows(); return false }
  const query = params()
  requested = query
  loading.value = true
  try {
    const { data } = await getCpcCampaigns(query)
    if (seq !== generation) return false
    if (data.status !== 'success' || !data.data.summary) throw new Error()
    const result = data.data
    loadColumns(result.user_id)
    loaded = { ...query, page:result.page }
    tableData.value = result.list.map(item => ({
      ...item, _shopId:query.shop_id, _editBudget:Number(item.daily_budget), _editEndDate:item.end_date || '',
      state:(item.state || '').toUpperCase()
    }))
    total.value = result.total
    page.value = result.page
    summary.value = result.summary
    currency.value = result.currency || ''
    return true
  } catch (e) {
    if (seq === generation) { clearRows(); error.value = e.response?.data?.message || '读取失败，请重新查询' }
    return false
  } finally { if (seq === generation) loading.value = false }
}
function search() { page.value = 1; fetchData() }
function paginate(p, size) {
  if (!loading.value && loaded && (p !== loaded.page || size !== loaded.page_size)) fetchData()
}
function resetFilter() {
  for (const key of rangeKeys) filter[key] = undefined
  Object.assign(filter, { search:'', state:'enabled', targetingType:'' })
  order.value = 'created'
  direction.value = 'asc'
  search()
}
function sortBy(key) {
  if (key === order.value) { direction.value = direction.value === 'asc' ? 'desc' : 'asc'; search() }
  else changeOrder(key)
}
function changeOrder(key) {
  order.value = key
  direction.value = ['created','start_date'].includes(key) ? 'asc' : 'desc'
  search()
}
watch([startDate,endDate], () => { if (shopId.value && !pendingDate()) fetchData() })
onBeforeUnmount(() => { generation++ })

async function handleExport(scope) {
  if (!loaded || exporting.value || loading.value) return
  const seq = generation
  exporting.value = true
  try {
    let rows = tableData.value
    if (scope === 'all') {
      const { data } = await getCpcCampaigns({ ...loaded, export:'all' })
      if (seq !== generation) return
      if (data.status !== 'success' || data.data.list.length !== data.data.total) throw new Error()
      rows = data.data.list
    }
    if (!exportCampaigns(rows, scope === 'all' ? '全部筛选结果' : '当前页')) ElMessage.warning('暂无数据可导出')
  } catch { if (seq === generation) ElMessage.error('导出失败，请重新查询') }
  finally { exporting.value = false }
}

const toggleState = async (row, val) => {
  if (!editable(row)) return
  row._loading = true
  try {
    await updateCpcCampaign(row.campaign_id, { shop_id: shopId.value, state: val ? 'enabled' : 'paused' })
    row.state = val ? 'ENABLED' : 'PAUSED'
    if (editable(row) && loaded?.state) fetchData()
    ElMessage.success('更新成功')
  } catch (error) {
    ElMessage.error(cpcWriteError(error, '更新失败'))
  } finally {
    row._loading = false
  }
}

const goToCampaignDetail = (row) => {
  router.push({ name: 'CpcCampaignDetail', params: { id: row.campaign_id }, query: { shop_id:shopId.value } })
}

const openAnalysis = (row) => {
  analysisTitle.value = row.name
  analysisCampaignId.value = row.campaign_id
  analysisVisible.value = true
}

const startEditBudget = (row) => {
  row._editBudget = Number(row.daily_budget) || 0
  row._editingBudget = true
}

const saveBudget = async (row) => {
  if (!editable(row) || !row._editingBudget || row._budgetSaving) return
  const newBudget = Number(row._editBudget)
  if (!Number.isFinite(newBudget) || newBudget <= 0) {
    row._editBudget = Number(row.daily_budget)
    row._editingBudget = false
    ElMessage.warning('请输入有效预算')
    return
  }
  if (newBudget === Number(row.daily_budget)) {
    row._editingBudget = false
    return
  }
  row._budgetSaving = true
  try {
    await updateCpcCampaign(row.campaign_id, {
      shop_id: shopId.value,
      dailyBudget: newBudget
    })
    row.daily_budget = newBudget
    ElMessage.success('预算更新成功')
    row._editingBudget = false
    if (editable(row) && (loaded?.daily_budget_gte != null || loaded?.daily_budget_lte != null || loaded?.sort_by === 'daily_budget')) fetchData()
  } catch (error) {
    ElMessage.error(cpcWriteError(error, '预算更新失败'))
    row._editBudget = Number(row.daily_budget) || 0
  } finally {
    row._budgetSaving = false
  }
}

const startEditEndDate = (row) => {
  row._editEndDate = row.end_date || ''
  row._editingEndDate = true
}

const saveEndDate = async (row) => {
  if (!editable(row) || !row._editingEndDate || row._endDateSaving) return
  const newEndDate = row._editEndDate || ''
  if (newEndDate === (row.end_date || '')) {
    row._editingEndDate = false
    return
  }
  row._endDateSaving = true
  try {
    await updateCpcCampaign(row.campaign_id, {
      shop_id: shopId.value,
      endDate: newEndDate || null
    })
    row.end_date = newEndDate || null
    ElMessage.success('结束日期更新成功')
    row._editingEndDate = false
  } catch (error) {
    ElMessage.error(cpcWriteError(error, '结束日期更新失败'))
    row._editEndDate = row.end_date || ''
  } finally {
    row._endDateSaving = false
  }
}

const goCreate = () => {
  router.push({ name: 'CpcCreateCampaign' })
}

const goToDailySummary = () => {
  analysisTitle.value = '全店广告汇总'
  analysisCampaignId.value = null
  analysisVisible.value = true
}

</script>

<style scoped>
.campaigns { background:white; border:1px solid #e1e7f1; border-radius:14px; padding:18px; color:#1a3051; font-size:13px; font-variant-numeric:tabular-nums }
.tools,.filters,.filters>div,.pagination { display:flex; align-items:center; flex-wrap:wrap; gap:10px }
.tools :deep(.el-button+.el-button) { margin-left:0 }
.tools .search { width:clamp(210px,18vw,380px) }
.tools .el-select { width:116px }
.tools .create,.tools .ordering { margin-left:auto }
.filters { background:#f6f8fc; padding:14px; border-radius:10px; margin-top:12px; gap:12px 18px }
.filters label { width:74px; text-align:right; color:#4d637e }
.filters .el-input-number { width:92px }
.overview { display:grid; grid-template-columns:repeat(7,1fr); margin:18px 0 22px; border-radius:12px; overflow:hidden; background:#f5f8fd }
.overview>div { padding:16px 18px; min-width:0 }
.overview>div:first-child { color:white; background:linear-gradient(115deg,#2749ba,#4266e9); border-radius:12px }
.overview small,.name small { display:block; font-size:12px; color:#687d9b }
.overview>div:first-child small { color:#eef3ff }
.overview strong { display:block; margin-top:7px; font-size:clamp(18px,1.22vw,26px); letter-spacing:-.02em; overflow-wrap:anywhere }
.heading { margin:0 0 12px }
.heading strong { font-size:16px }
.count { padding:2px 8px; background:#eff3ff; color:#3658d3; border-radius:8px }
.help,.hint { color:#70839e; font-size:12px }
.help { cursor:help; font-size:15px }
.grid { overflow-x:auto; scrollbar-color:#c6d0e0 transparent }
table { min-width:100%; border-spacing:0; color:#243957; text-align:center; white-space:nowrap; font-size:clamp(12px,.69vw,14px) }
th,td { padding:12px 10px; border-bottom:1px solid #e9eef6; background:#fff }
th { background:#f4f7fc; color:#536683; font-weight:600 }
tr:hover td { background:#f4f8ff }
.grid button:not(.el-button) { border:none; background:none; font:inherit; color:inherit; padding:0; cursor:pointer }
th span { color:#9aaac1 }
.grid button:hover,.grid button.chosen,.actions button,.edit { color:#3056d4 }
td button:hover { text-decoration:underline }
.number { text-align:right }
.name,.actions { position:sticky; z-index:1 }
.name { left:0; min-width:198px; max-width:clamp(245px,19vw,510px); text-align:left; box-shadow:1px 0 #e9eef6 }
.name button { white-space:normal; text-align:left; overflow-wrap:anywhere; font-weight:600; line-height:1.55 }
.name small { font-size:11px; margin-top:3px }
.actions { right:0; box-shadow:-1px 0 #e9eef6 }
.actions button+button { margin-left:15px }
.options { display:grid; grid-template-columns:1fr 1fr; margin-bottom:8px }
.pagination { margin-top:14px; justify-content:flex-end; overflow:auto }
@media(max-width:1450px) { .overview>div {padding:14px 12px} td,th {padding:10px 7px} .campaigns {padding:14px} }
@media(max-width:1050px) { .overview {grid-template-columns:repeat(4,1fr)} .hint {display:none} }
</style>
