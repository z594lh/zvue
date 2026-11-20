<template>
  <el-drawer v-model="visible" :title="`${month} · SKU仓储费`" size="min(1500px, 96vw)" append-to-body :close-on-click-modal="false">
    <div class="filters">
      <el-date-picker v-model="month" type="month" value-format="YYYY-MM" :clearable="false" style="width:155px" @change="changeMonth" />
      <el-input v-model="keyword" clearable placeholder="SKU / ASIN / 商品名" style="width:230px" @keyup.enter="search" @clear="search" />
      <el-checkbox v-model="agedOnly" @change="search">仅看有超龄收费</el-checkbox>
      <el-button type="primary" @click="search">查询</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <p class="note">月均库存来自当月费用报告；超龄收费数量来自该月超龄收费报告。</p>
    <div v-if="(data.currencies || []).length > 1" class="sort-currency">金额排序币种 <el-select v-model="skuCurrency" size="small" style="width:120px" @change="search"><el-option v-for="c in data.currencies" :key="c" :value="c" :label="c || '未知币种'" /></el-select></div>
    <el-table :key="skuTableVersion" :data="data.rows || []" :default-sort="defaultFeeSort" v-loading="loading" border @sort-change="skuSortChanged">
      <el-table-column label="SKU / 商品" min-width="240" fixed><template #default="{row}"><strong>{{ row.product_name || row.seller_sku }}</strong><div class="secondary">{{ row.seller_sku }}</div><div class="secondary">{{ row.asins.join(' / ') }}</div></template></el-table-column>
      <el-table-column label="月均库存" prop="average_quantity" sortable="custom" :sort-orders="storageSortOrders" width="120" align="right"><template #default="{row}">{{ count(row.average_quantity) }}</template></el-table-column>
      <el-table-column label="仓储费" prop="storage_fee" sortable="custom" :sort-orders="storageSortOrders" width="140" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="storage_fee" /></template></el-table-column>
      <el-table-column label="抵扣" prop="incentive_fee" sortable="custom" :sort-orders="storageSortOrders" width="125" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="incentive_fee" /></template></el-table-column>
      <el-table-column label="净仓储费" prop="net_fee" sortable="custom" :sort-orders="storageSortOrders" width="145" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" /></template></el-table-column>
      <el-table-column label="超龄收费数量" prop="aged_quantity" sortable="custom" :sort-orders="storageSortOrders" width="130" align="right"><template #default="{row}">{{ count(row.aged_quantity) }}</template></el-table-column>
      <el-table-column label="超龄附加费" prop="aged_fee" sortable="custom" :sort-orders="storageSortOrders" width="145" align="right"><template #default="{row}"><FeeAmounts :fees="row.aged_fees" field="amount" /></template></el-table-column>
      <el-table-column label="操作" width="80" fixed="right"><template #default="{row}"><el-button link type="primary" @click="openWarehouse(row)">详情</el-button></template></el-table-column>
    </el-table>
    <div class="pagination"><el-pagination v-model:current-page="page" :page-size="20" :total="data.total || 0" layout="total, prev, pager, next" @current-change="load" /></div>
  </el-drawer>
  <el-drawer v-model="warehouseVisible" title="仓库费用" :size="warehouseFullscreen ? '100vw' : 'min(1440px, 96vw)'" append-to-body :close-on-click-modal="false" class="warehouse-fee-drawer">
    <template #header><div class="warehouse-heading"><div class="warehouse-caption">{{ month }} · 仓库费用</div><h2>{{ selectedProduct?.product_name || '未匹配商品名称' }}</h2><div class="product-identifiers"><span>SKU <strong>{{ selectedSku }}</strong></span><span>ASIN <strong>{{ selectedProduct?.asins?.join(' / ') || '—' }}</strong></span></div></div></template>
    <el-alert v-if="warehouseError" :title="warehouseError" type="error" :closable="false" />
    <div class="warehouse-table-heading"><h3>仓库月费明细</h3><div class="warehouse-controls"><el-select v-if="warehouseCurrencies.length > 1" v-model="warehouseCurrency" size="small" style="width:155px" aria-label="仓库金额排序币种"><el-option v-for="c in warehouseCurrencies" :key="c" :value="c" :label="`${c || '未知币种'} · 金额排序`" /></el-select><el-button :icon="FullScreen" @click="warehouseFullscreen = !warehouseFullscreen">{{ warehouseFullscreen ? '退出全屏' : '全屏查看' }}</el-button></div></div>
    <TableScrollBridge :table="warehouseTable" :refresh-key="`${warehouseVisible}-${warehouseFullscreen}-${warehouse.rows?.length || 0}`" />
    <el-table ref="warehouseTable" :key="warehouseTableVersion" :data="sortedWarehouses" :default-sort="defaultFeeSort" v-loading="warehouseLoading" border :row-key="warehouseKey" @sort-change="warehouseSort = {prop: $event.prop, order: $event.order}" class="warehouse-fee-table" scrollbar-always-on>
      <el-table-column label="仓库信息" fixed="left"><el-table-column label="仓库 / 国家" width="120"><template #default="{row}"><strong>{{ row.warehouse || '未标明仓库' }}</strong><div class="secondary">{{ row.country_code || '—' }}</div></template></el-table-column><el-table-column prop="currency" label="币种" width="75" /></el-table-column>
      <el-table-column label="计费依据"><el-table-column v-for="col in basisColumns" :key="col.key" :prop="col.key" :label="col.label" sortable="custom" :sort-orders="storageSortOrders" min-width="145" align="right"><template #default="{row}">{{ amount(row[col.key]) }}<div v-if="col.key === 'volume' && row.volume_units" class="secondary">{{ row.volume_units }}</div></template></el-table-column></el-table-column>
      <el-table-column label="费用拆分"><el-table-column v-for="col in referenceColumns" :key="col.key" :prop="col.key" :label="col.label" sortable="custom" :sort-orders="storageSortOrders" min-width="175" align="right"><template #default="{row}">{{ amount(row[col.key]) }}</template></el-table-column></el-table-column>
      <el-table-column v-for="col in feeColumns" :key="col.key" :prop="col.key" :label="col.label" :fixed="col.key === 'net_fee' ? 'right' : false" sortable="custom" :sort-orders="storageSortOrders" min-width="145" align="right"><template #default="{row}"><strong v-if="col.key === 'net_fee'" class="net-fee">{{ amount(row[col.key]) }}</strong><template v-else>{{ amount(row[col.key]) }}</template></template></el-table-column>
    </el-table>
    <p class="note">{{ warehouse.note }}</p>
    <h3>超龄收费明细</h3>
    <el-table :data="sortedAged" @sort-change="agedSort = {prop: $event.prop, order: $event.order}" border empty-text="本月暂无超龄收费明细，不代表费用为0"><el-table-column prop="charge_date" label="收费快照日期" /><el-table-column prop="tier" label="收费库龄档位" /><el-table-column prop="quantity" sortable="custom" :sort-orders="storageSortOrders" label="收费数量" /><el-table-column prop="rate" sortable="custom" :sort-orders="storageSortOrders" label="费率" /><el-table-column prop="currency" label="币种" /><el-table-column prop="amount" sortable="custom" :sort-orders="storageSortOrders" label="金额" /></el-table>
    <details class="age-snapshot"><summary>当月库龄快照</summary><template v-if="warehouse.age_snapshot?.dates?.length"><p class="note">快照日期：{{ warehouse.age_snapshot.dates.join(' / ') }} · 当天库存分布，不是当月计费数量。</p><el-descriptions border :column="2"><el-descriptions-item v-for="band in warehouse.age_snapshot.bands" :key="band.key" :label="band.label">{{ count(warehouse.age_snapshot.quantities[band.key]) }}</el-descriptions-item></el-descriptions></template><p v-else class="note">该月未留存库龄快照。</p></details>
  </el-drawer>
</template>
<script setup>
import { computed, ref, watch, onDeactivated, onBeforeUnmount } from 'vue'
import { FullScreen } from '@element-plus/icons-vue'
import { readStorageFees } from '@/services/reports/storageFees'
import FeeAmounts from './FeeAmounts.vue'
import TableScrollBridge from './TableScrollBridge.vue'
import { storageSortOrders, storageCurrencies, storageSortParams, sortStorageRows } from '@/utils/reports/storageFees'
const visible = ref(false), month = ref(''), shopId = ref(null), agedOnly = ref(false), keyword = ref(''), page = ref(1)
const data = ref({}), error = ref(''), loading = ref(false)
const warehouseVisible = ref(false), warehouse = ref({}), warehouseError = ref(''), warehouseLoading = ref(false), selectedSku = ref('')
const skuTableVersion = ref(0), warehouseTableVersion = ref(0)
const selectedProduct = ref(null), warehouseFullscreen = ref(false), warehouseTable = ref(null)
const defaultFeeSort = {prop:'net_fee',order:'descending'}
const skuSort = ref({...defaultFeeSort}), warehouseSort = ref({...defaultFeeSort}), agedSort = ref({}), skuCurrency = ref(''), warehouseCurrency = ref('')
let skuCurrencyResolved = false
const warehouseCurrencies = computed(() => storageCurrencies([...(warehouse.value.rows || []), ...(warehouse.value.aged_rows || [])]))
watch(warehouseCurrencies, options => { if (!options.includes(warehouseCurrency.value)) warehouseCurrency.value = options[0] || '' })
const sortedWarehouses = computed(() => sortStorageRows(warehouse.value.rows || [], warehouseSort.value, warehouseCurrency.value))
const sortedAged = computed(() => sortStorageRows(warehouse.value.aged_rows || [], agedSort.value, warehouseCurrency.value))
function skuSortChanged(value) { skuSort.value = {prop: value.prop, order: value.order}; search() }
const basisColumns = [{key:'average_quantity',label:'月均库存'},{key:'volume',label:'计费体积'},{key:'base_rate',label:'基础费率'}]
const referenceColumns = [{key:'base_fee',label:'基础费参考'},{key:'utilization_fee',label:'利用率附加费参考'}]
let sequence = 0, warehouseSequence = 0
const feeColumns = [{ key: 'storage_fee', label: '仓储费' }, { key: 'incentive_fee', label: '抵扣' }, { key: 'net_fee', label: '净仓储费' }]
const warehouseKey = row => JSON.stringify([row.warehouse, row.country_code, row.currency])
const amount = value => value == null ? '—' : Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const count = value => value == null ? '—' : Number(value).toLocaleString()
const message = e => e.response?.data?.message || '读取失败，请重试'
async function load() {
  const ticket = ++sequence; const requestedCurrency = skuCurrency.value; const currencyResolved = skuCurrencyResolved; loading.value = true; error.value = ''; data.value = {currencies: data.value.currencies || []}
  // 首次先取得真实币种，再由后端对完整SKU结果排序后分页，避免多币种默认排序报错。
  try { const response = await readStorageFees('skus', { shop_id: shopId.value, month: month.value, search: keyword.value, aged_only: agedOnly.value ? '1' : '', page: page.value, ...(currencyResolved ? storageSortParams(skuSort.value, skuCurrency.value) : {}) }); if (ticket === sequence) { data.value = response.data.data; if (!(data.value.currencies || []).includes(skuCurrency.value)) skuCurrency.value = data.value.currencies?.[0] || ''; skuCurrencyResolved = true; if ((!currencyResolved || requestedCurrency !== skuCurrency.value) && skuSort.value.order && ['storage_fee','incentive_fee','net_fee','aged_fee'].includes(skuSort.value.prop)) return load() } }
  catch (e) { if (ticket === sequence) error.value = message(e) }
  finally { if (ticket === sequence) loading.value = false }
}
function changeMonth() { skuSort.value = {...defaultFeeSort}; skuCurrency.value = ''; skuCurrencyResolved = false; skuTableVersion.value++; search() }
function search() { page.value = 1; warehouseVisible.value = false; warehouseSequence++; load() }
function open(shop, value) { close(); skuTableVersion.value++; shopId.value = shop; month.value = value; agedOnly.value = false; keyword.value = ''; skuSort.value = {...defaultFeeSort}; skuCurrency.value = ''; skuCurrencyResolved = false; page.value = 1; visible.value = true; load() }
async function openWarehouse(row) {
  const ticket = ++warehouseSequence; warehouseTableVersion.value++; selectedSku.value = row.seller_sku; warehouseVisible.value = true; warehouse.value = {}; warehouseError.value = ''; warehouseLoading.value = true
  selectedProduct.value = { product_name: row.product_name, asins: [...(row.asins || [])] }; warehouseSort.value = {...defaultFeeSort}; agedSort.value = {}; warehouseFullscreen.value = false
  try { const response = await readStorageFees('warehouses', { shop_id: shopId.value, month: month.value, seller_sku: row.seller_sku }); if (ticket === warehouseSequence) warehouse.value = response.data.data }
  catch (e) { if (ticket === warehouseSequence) warehouseError.value = message(e) }
  finally { if (ticket === warehouseSequence) warehouseLoading.value = false }
}
function close() { sequence++; warehouseSequence++; visible.value = false; warehouseVisible.value = false; loading.value = false; warehouseLoading.value = false }
defineExpose({ open, close })
onDeactivated(close); onBeforeUnmount(close)
</script>
<style scoped>
.filters{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.note,.secondary{font-size:12px;color:#909399;line-height:1.7}.secondary{margin-top:3px}.pagination{display:flex;justify-content:flex-end;margin-top:20px}h3{font-size:15px;margin-top:26px}
.age-snapshot{margin-top:26px;border:1px solid #e4eaf3;border-radius:8px;padding:16px}.age-snapshot summary{font-weight:600;cursor:pointer;color:#52698c;font-size:14px}.age-snapshot .el-descriptions{margin-top:16px}
.warehouse-heading{min-width:0}.warehouse-caption{font-size:12px;color:#8390a5;margin-bottom:8px}.warehouse-heading h2{font-size:20px;font-weight:600;color:#293b55;margin:0 0 12px;overflow-wrap:anywhere}.product-identifiers{display:flex;flex-wrap:wrap;gap:8px 24px;font-size:12px;color:#8995a7}.product-identifiers strong{color:#526680;font-weight:500;margin-left:8px;overflow-wrap:anywhere}.warehouse-table-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0 16px}.warehouse-table-heading h3{margin:0}.warehouse-table-heading .el-icon{margin-left:6px}.net-fee{color:#385fba}.warehouse-fee-table :deep(.el-scrollbar__bar.is-horizontal){height:10px}.warehouse-fee-table :deep(.el-table__expand-icon){font-size:15px;color:#5475d4}@media(max-width:650px){.warehouse-heading h2{font-size:17px}.product-identifiers{flex-direction:column;gap:8px}.warehouse-table-heading{align-items:flex-start;flex-wrap:wrap}}
</style>

<style scoped>
.warehouse-controls{display:flex;gap:12px;align-items:center}.warehouse-fee-table :deep(.el-scrollbar__bar.is-horizontal){height:12px}.sort-currency{display:flex;gap:10px;align-items:center;margin:12px 0;font-size:12px;color:#7d8b9e}
</style>
