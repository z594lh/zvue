<template>
  <div class="group-section">
    <div class="filter-panel">
      <el-input v-model="filter.search" placeholder="ASIN / SKU" clearable style="width:160px" @keyup.enter="fetchData">
        <template #prefix><el-icon><Search /></el-icon></template>
      </el-input>
      <el-select v-model="filter.state" placeholder="状态" clearable style="width:90px" @change="fetchData">
        <el-option label="启用" value="enabled" />
        <el-option label="暂停" value="paused" />
        <el-option label="归档" value="archived" />
      </el-select>
      <el-button type="primary" @click="fetchData">
        <el-icon><Search /></el-icon> 搜索
      </el-button>
      <el-button @click="resetFilter">重置</el-button>
      <el-button @click="handleExport">导出</el-button>
      <el-dropdown @command="handleBatchCommand" :disabled="!canManageCpc || !selectedRows.length || batchLoading">
        <el-button :disabled="!canManageCpc">批量操作 <el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="enable">批量启用</el-dropdown-item>
            <el-dropdown-item command="pause">批量暂停</el-dropdown-item>
            <el-dropdown-item command="delete" divided>批量删除</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <div class="advanced-panel">
      <div v-for="item in metricFilters" :key="item.field" class="metric-filter">
        <span class="metric-label">{{ item.label }}</span>
        <el-input-number
          v-model="filter[`${item.field}_gte`]"
          :precision="item.precision"
          :step="item.step"
          :min="0"
          placeholder="≥"
          controls-position="right"
          style="width:90px"
          @change="fetchData"
        />
        <span class="metric-sep">-</span>
        <el-input-number
          v-model="filter[`${item.field}_lte`]"
          :precision="item.precision"
          :step="item.step"
          :min="0"
          placeholder="≤"
          controls-position="right"
          style="width:90px"
          @change="fetchData"
        />
      </div>
    </div>

    <div class="table-panel" v-loading="loading">
      <table class="cpc-table">
        <thead>
          <tr>
            <th width="36"><el-checkbox :disabled="!canManageCpc" v-model="selectAll" @change="toggleSelectAll" /></th>
            <th width="240">商品</th>
            <th width="60">状态</th>
            <th width="70">曝光量</th>
            <th width="60">点击</th>
            <th width="70">点击率</th>
            <th width="70">花费</th>
            <th width="60">CPC</th>
            <th width="60">购买量</th>
            <th width="70">销售额</th>
            <th width="70">ACOS</th>
            <th width="60">ROAS</th>
            <th width="60">CPA</th>
            <th width="60">CVR</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in tableData" :key="row.ad_id">
            <td><el-checkbox :disabled="!canManageCpc" v-model="row._selected" /></td>
            <td>
              <div class="product-cell">
                <el-image
                  v-if="row.main_image_url"
                  class="product-img"
                  :src="row.main_image_url"
                  :preview-src-list="[row.main_image_url]"
                  fit="cover"
                  preview-teleported
                  style="width:40px;height:40px;border-radius:4px;"
                />
                <div v-else class="product-img placeholder"></div>
                <div class="product-info">
                  <div class="product-name" :title="row.item_name">{{ row.item_name || row.asin }}</div>
                  <div class="product-asin">ASIN: {{ row.asin || '-' }}</div>
                  <div class="product-asin">SKU: {{ row.sku || '-' }}</div>
                </div>
              </div>
            </td>
            <td align="center">
              <el-switch :model-value="row.state === 'ENABLED'" inline-prompt :disabled="!canManageCpc || row._loading" :loading="row._loading" @change="(val) => toggleState(row, val)" />
            </td>
            <td align="right">{{ fmtInt(row.impressions) }}</td>
            <td align="right">{{ fmtInt(row.clicks) }}</td>
            <td align="right">{{ fmtPct(row.ctr) }}</td>
            <td align="right">${{ formatNum(row.cost) }}</td>
            <td align="right">${{ formatNum(row.cpc) }}</td>
            <td align="right">{{ fmtInt(row.purchases_7d) }}</td>
            <td align="right">${{ formatNum(row.sales_7d) }}</td>
            <td align="right">{{ fmtPct(row.acos) }}</td>
            <td align="right">{{ formatNum(row.sales_7d / Math.max(row.cost, 0.01)) }}</td>
            <td align="right">${{ formatNum(row.cpa) }}</td>
            <td align="right">{{ fmtPct(row.cvr) }}</td>
          </tr>
        </tbody>
      </table>
      <el-empty v-if="!loading && !tableData.length" description="无可用数据" />
      <div class="pagination-wrap">
        <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[20,50,100]" layout="total, sizes, prev, pager, next, jumper" @change="fetchData" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { canManageCpc, useCpcTableAccess, cpcWriteError } from '@/composables/useCpcAccess'
import { useCpcEntityRefresh } from '@/composables/useCpcEntityRefresh'
/* eslint-disable no-undef */
import { ref, reactive, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getCpcProductAds, updateCpcProductAd } from '@/services/cpc'
import { exportToCSV } from '@/utils/export'
import { useCpcDateRange } from '@/composables/useCpcDateRange'

const props = defineProps({
  shopId: { type: [Number, String], default: null },
  campaignId: { type: [Number, String], required: true },
  adGroupId: { type: [Number, String], required: true }
})

const loading = ref(false)
const tableData = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const selectAll = ref(false)
useCpcTableAccess(tableData, selectAll)
const batchLoading = ref(false)
const { startDate, endDate } = useCpcDateRange()

const metricFilters = [
  { field: 'impressions', label: '曝光量', precision: 0, step: 1 },
  { field: 'clicks', label: '点击', precision: 0, step: 1 },
  { field: 'ctr', label: '点击率', precision: 2, step: 0.01 },
  { field: 'cost', label: '花费', precision: 2, step: 0.01 },
  { field: 'cpc', label: 'CPC', precision: 2, step: 0.01 },
  { field: 'purchases_7d', label: '购买量', precision: 0, step: 1 },
  { field: 'sales_7d', label: '销售额', precision: 2, step: 0.01 },
  { field: 'acos', label: 'ACOS', precision: 2, step: 0.01 },
  { field: 'roas', label: 'ROAS', precision: 2, step: 0.01 },
  { field: 'cpa', label: 'CPA', precision: 2, step: 0.01 },
  { field: 'cvr', label: 'CVR', precision: 2, step: 0.01 }
]

const getDefaultFilter = () => ({
  search: '',
  state: '',
  ...metricFilters.reduce((acc, item) => {
    acc[`${item.field}_gte`] = undefined
    acc[`${item.field}_lte`] = undefined
    return acc
  }, {})
})

const filter = reactive(getDefaultFilter())

const buildFilter = () => {
  const base = {
    search: filter.search,
    state: filter.state,
    start_date: startDate.value || '',
    end_date: endDate.value || ''
  }
  metricFilters.forEach(item => {
    const gte = filter[`${item.field}_gte`]
    const lte = filter[`${item.field}_lte`]
    if (gte != null && gte !== '') base[`${item.field}_gte`] = gte
    if (lte != null && lte !== '') base[`${item.field}_lte`] = lte
  })
  return base
}

const resetFilter = () => {
  Object.assign(filter, getDefaultFilter())
  page.value = 1
  fetchData()
}

const selectedRows = computed(() => tableData.value.filter(row => row._selected))

let fetchGeneration = 0
const fetchData = async () => {
  const version = ++fetchGeneration
  if (!props.shopId || !props.campaignId || !props.adGroupId) return false
  loading.value = true
  try {
    const res = await getCpcProductAds({
      campaign_id: props.campaignId,
      ad_group_id: props.adGroupId,
      shop_id: props.shopId,
      page: page.value,
      page_size: pageSize.value,
      ...buildFilter()
    })
    if (version !== fetchGeneration || res.data.status !== 'success') return false
    if (res.data.status === 'success') {
      tableData.value = (res.data.data.list || []).map(item => ({ ...item, _selected: false, _loading: false, state: (item.state || '').toUpperCase() }))
      total.value = res.data.data.total || 0
    }
    return true
  } catch { if (version === fetchGeneration) ElMessage.error('请求失败'); return false }
  finally { if (version === fetchGeneration) loading.value = false }
}

const toggleState = async (row, val) => {
  if (!canManageCpc.value) return
  row._loading = true
  try {
    await updateCpcProductAd(row.ad_id, { shop_id: props.shopId, state: val ? 'enabled' : 'paused' })
    row.state = val ? 'ENABLED' : 'PAUSED'
    ElMessage.success('更新成功')
  } catch (error) {
    ElMessage.error(cpcWriteError(error, '更新失败'))
  } finally {
    row._loading = false
  }
}

const handleBatchCommand = async (cmd) => {
  if (!canManageCpc.value || batchLoading.value) return
  const rows = selectedRows.value
  if (!rows.length) return
  batchLoading.value = true
  try {
    if (cmd === 'delete') {
      await ElMessageBox.confirm(`确定删除选中的 ${rows.length} 个广告吗？`, '确认', { type: 'warning' })
      await Promise.all(rows.map(row => updateCpcProductAd(row.ad_id, { shop_id: props.shopId, state: 'archived' })))
      ElMessage.success('批量删除成功')
      fetchData()
      return
    }
    const state = cmd === 'enable' ? 'enabled' : 'paused'
    await Promise.all(rows.map(row => updateCpcProductAd(row.ad_id, { shop_id: props.shopId, state })))
    rows.forEach(row => { row.state = cmd === 'enable' ? 'ENABLED' : 'PAUSED' })
    ElMessage.success('批量更新成功')
  } catch (error) {
    if (!['cancel', 'close'].includes(error)) ElMessage.error(cpcWriteError(error, '批量操作未全部完成，请刷新核对'))
  } finally { batchLoading.value = false }
}

const toggleSelectAll = (val) => { tableData.value.forEach(row => { row._selected = val }) }

const handleExport = () => {
  const columns = [
    { key: 'asin', label: 'ASIN' },
    { key: 'sku', label: 'SKU' },
    { key: 'item_name', label: '商品名称' },
    { key: 'state', label: '状态' },
    { key: 'impressions', label: '曝光量' },
    { key: 'clicks', label: '点击' },
    { key: 'ctr', label: '点击率' },
    { key: 'cost', label: '花费' },
    { key: 'cpc', label: 'CPC' },
    { key: 'purchases_7d', label: '购买量' },
    { key: 'sales_7d', label: '销售额' },
    { key: 'acos', label: 'ACOS' },
    { key: 'cvr', label: 'CVR' },
    { key: 'cpa', label: 'CPA' }
  ]
  const ok = exportToCSV('广告商品列表', columns, tableData.value, (val, col, row) => {
    if (col.key === 'state') return row.state === 'ENABLED' ? '启用' : (row.state === 'PAUSED' ? '暂停' : '归档')
    if (['ctr', 'acos', 'cvr'].includes(col.key)) return fmtPct(val)
    if (['cost', 'cpc', 'sales_7d', 'cpa'].includes(col.key)) return formatNum(val)
    if (['impressions', 'clicks', 'purchases_7d'].includes(col.key)) return fmtInt(val)
    return val
  })
  if (!ok) ElMessage.warning('暂无数据可导出')
}

const formatNum = (val) => val != null && Number(val) !== 0 ? Number(val).toFixed(2) : '--'
const fmtInt = (val) => val != null && Number(val) !== 0 ? Number(val).toLocaleString() : '--'
const fmtPct = (val) => val != null && Number(val) !== 0 ? Number(val).toFixed(2) + '%' : '--'

watch(() => props.shopId, (val) => { if (val) fetchData() }, { immediate: true })
watch([startDate, endDate], () => { page.value = 1; fetchData() })
useCpcEntityRefresh(fetchData)
</script>

<style scoped>
.group-section { background: #fff; }
.filter-panel { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
.advanced-panel {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 10px 12px;
  background: #f5f7fa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  margin-bottom: 10px;
}
.metric-filter {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 260px;
}
.metric-label {
  width: 56px;
  font-size: 12px;
  color: #606266;
  text-align: right;
}
.metric-sep {
  color: #909399;
  font-size: 12px;
}
.table-panel { overflow-x: auto; }
.cpc-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.cpc-table th { background: #f5f7fa; border: 1px solid #ebeef5; padding: 6px 6px; text-align: left; font-weight: 600; color: #606266; }
.cpc-table td { border: 1px solid #ebeef5; padding: 6px 6px; vertical-align: middle; }
.cpc-table tbody tr:hover { background: #f5f7fa; }
.product-cell { display: flex; align-items: center; gap: 8px; }
.product-img { width: 40px; height: 40px; object-fit: cover; border-radius: 4px; }
.product-img.placeholder { background: #f0f0f0; }
.product-info { min-width: 0; }
.product-name {
  color: #409eff;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 160px;
}
.product-asin, .sub-text { color: #909399; font-size: 11px; }
.pagination-wrap { margin-top: 8px; display: flex; justify-content: flex-end; }
</style>
