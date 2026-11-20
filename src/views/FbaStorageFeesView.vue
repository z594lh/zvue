<template>
  <div class="storage-page">
    <header class="page-heading"><div class="page-identity"><div class="page-icon"><el-icon><Box /></el-icon></div><div><h1>FBA仓储费</h1><p>月度费用与当前库龄，分别查询、逐级核对。</p></div></div><div class="shop-switch"><span>当前店铺</span><el-select v-model="shopId" placeholder="选择店铺" @change="changeShop"><el-option v-for="shop in shopList" :key="shop.id" :label="shop.shop_name" :value="shop.id" /></el-select></div></header>
    <section class="storage-workspace">
      <div class="workspace-navigation">
        <div class="workspace-tabs" role="tablist" aria-label="仓储查询方式"><button role="tab" :aria-selected="view === 'monthly'" :class="{selected: view === 'monthly'}" @click="view = 'monthly'"><el-icon><Calendar /></el-icon>月度费用</button><button role="tab" :aria-selected="view === 'ages'" :class="{selected: view === 'ages'}" @click="view = 'ages'"><el-icon><Histogram /></el-icon>当前库龄</button></div>
        <div class="workspace-actions"><el-button class="forecast-action" type="primary" :icon="TrendCharts" :disabled="!shopId" @click="forecastPanel.open(shopId)">下月仓储费预估</el-button><el-button class="sync-action" :icon="Refresh" :disabled="!shopId" @click="syncVisible = true">同步报告</el-button></div>
      </div>
      <div v-show="view === 'monthly'" class="monthly-panel">
      <div class="toolbar"><span class="filter-label">计费月份</span><el-date-picker v-model="range" type="monthrange" value-format="YYYY-MM" start-placeholder="开始月份" end-placeholder="结束月份" :clearable="false" /><el-button text :disabled="!shopId" @click="resetRange">近12个月</el-button><el-button type="primary" plain :icon="Search" :disabled="!shopId" :loading="loading" @click="load">查询</el-button><span v-if="data.latest_month" class="latest-report">最新月费报告 <strong>{{ data.latest_month }}</strong></span></div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
      <div v-if="currencies.length > 1" class="sort-currency">金额排序币种 <el-select v-model="sortCurrency" size="small" style="width:120px"><el-option v-for="c in currencies" :key="c" :value="c" :label="c || '币种未知'" /></el-select></div>
      <el-table :data="sortedMonths" border v-loading="loading" @sort-change="monthSort = {prop: $event.prop, order: $event.order}" empty-text="请选择店铺查看月度仓储费">
        <el-table-column prop="month" label="月份" width="105" fixed />
        <el-table-column label="月均库存数量" prop="average_quantity" sortable="custom" :sort-orders="storageSortOrders" min-width="145" align="right"><template #default="{row}">{{ count(row.average_quantity) }}</template></el-table-column>
        <el-table-column label="仓储费" prop="storage_fee" sortable="custom" :sort-orders="storageSortOrders" min-width="140" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="storage_fee" /></template></el-table-column>
        <el-table-column label="抵扣" prop="incentive_fee" sortable="custom" :sort-orders="storageSortOrders" min-width="120" align="right"><template #default="{row}"><FeeAmounts :fees="row.fees" field="incentive_fee" /></template></el-table-column>
        <el-table-column label="净仓储费" prop="net_fee" sortable="custom" :sort-orders="storageSortOrders" min-width="145" align="right"><template #default="{row}"><strong><FeeAmounts :fees="row.fees" /></strong></template></el-table-column>
        <el-table-column label="超龄附加费" prop="aged_fee" sortable="custom" :sort-orders="storageSortOrders" min-width="140" align="right"><template #default="{row}"><FeeAmounts :fees="row.aged_fees" field="amount" /></template></el-table-column>
        <el-table-column label="操作" width="80" fixed="right"><template #default="{row}"><el-button link type="primary" @click="skuDetails.open(shopId, row.month)">详情</el-button></template></el-table-column>
      </el-table>
      <p class="note">{{ data.note || '— 表示尚无资料；不同币种分别列示。' }}</p>
      </div>
      <CurrentAges v-if="ageVisited" v-show="view === 'ages'" :shop-id="shopId" :refresh-key="ageRefreshKey" />
    </section>
    <FbaStorageFeeTrend v-show="view === 'monthly'" :shop-id="shopId" :source-data="trend" />
    <SkuDetails ref="skuDetails" />
    <ForecastPanel ref="forecastPanel" />
    <el-dialog v-model="syncVisible" title="同步仓储报告" width="480px" append-to-body :close-on-click-modal="false">
      <el-form label-width="90px"><el-form-item label="资料类型"><el-select v-model="syncKind" :disabled="syncing"><el-option label="月度仓储费" value="monthly" /><el-option label="库存与库龄" value="health" /><el-option label="超龄费用" value="aged" /></el-select></el-form-item><el-form-item v-if="syncKind !== 'health'" label="月份"><el-date-picker v-model="syncMonth" type="month" value-format="YYYY-MM" :clearable="false" :disabled="syncing" /></el-form-item></el-form>
      <p class="note">先检查已有报告；资料未生成时可申请报告，稍后再检查。不会修改库存或平台商品。</p><p v-if="syncMessage" class="sync-message">{{ syncMessage }}</p>
      <template #footer><el-button :loading="syncing" @click="sync('check')">检查报告</el-button><el-button type="primary" :loading="syncing" @click="sync('start')">申请报告</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import { computed, ref, watch, onMounted, onActivated, onDeactivated, onBeforeUnmount } from 'vue'
import { Box, Calendar, Histogram, TrendCharts, Refresh, Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useShopCache } from '@/composables/useShopCache'
import { updateStorageAnalysisSource } from '@/services/api'
import { readStorageFees } from '@/services/reports/storageFees'
import { storageSortOrders, storageCurrencies, sortStorageRows } from '@/utils/reports/storageFees'
import FbaStorageFeeTrend from '@/components/FbaStorageFeeTrend.vue'
import FeeAmounts from '@/components/reports/storage-fees/FeeAmounts.vue'
import SkuDetails from '@/components/reports/storage-fees/SkuDetails.vue'
import ForecastPanel from '@/components/reports/storage-fees/ForecastPanel.vue'
import CurrentAges from '@/components/reports/storage-fees/CurrentAges.vue'
const { shopList, fetchShopList, defaultShopId } = useShopCache()
function recentRange() { const now = new Date(), start = new Date(now.getFullYear(), now.getMonth() - 11, 1); const month = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return [month(start), month(now)] }
const range = ref(recentRange()), shopId = ref(null), loading = ref(false), error = ref('')
const view = ref('monthly'), ageVisited = ref(false), ageRefreshKey = ref(0)
watch(view, value => { if (value === 'ages') ageVisited.value = true })
const empty = () => ({ rows: [], months: [], age_bands: [], note: '' })
const data = ref(empty()), skuDetails = ref(null), forecastPanel = ref(null)
const monthSort = ref({}), sortCurrency = ref('')
const currencies = computed(() => storageCurrencies(data.value.rows))
watch(currencies, value => { if (!value.includes(sortCurrency.value)) sortCurrency.value = value[0] || '' })
const sortedMonths = computed(() => sortStorageRows(data.value.rows, monthSort.value, sortCurrency.value))
const syncVisible = ref(false), syncing = ref(false), syncKind = ref('monthly'), syncMonth = ref(recentRange()[1]), syncMessage = ref('')
let sequence = 0, active = true, loaded = false
const count = value => value == null ? '—' : Number(value).toLocaleString()
const trend = computed(() => {
  const currencies = [...new Set(data.value.rows.flatMap(r => r.fees.map(f => f.currency)))]
  return { months: data.value.months, latest_month: data.value.months.at(-1), series: currencies.map(currency => ({ currency, points: data.value.months.map(month => ({ month, ...(data.value.rows.find(r => r.month === month)?.fees.find(f => f.currency === currency) || { storage_fee: null, incentive_fee: null, net_fee: null }) })) })) }
})
async function load(useLatest = false) {
  if (!shopId.value) return
  const ticket = ++sequence; loading.value = true; error.value = ''; loaded = false
  try { const params = { shop_id: shopId.value }; if (useLatest !== true) Object.assign(params, {start_month: range.value[0], end_month: range.value[1]}); const response = await readStorageFees('months', params); if (ticket === sequence) { data.value = response.data.data; if (useLatest === true && data.value.months.length) { range.value = [data.value.months[0], data.value.months.at(-1)]; syncMonth.value = data.value.latest_month || range.value[1] } loaded = true } }
  catch (e) { if (ticket === sequence) { data.value = empty(); error.value = e.response?.data?.message || '仓储费读取失败，请重试' } }
  finally { if (ticket === sequence) loading.value = false }
}
function changeShop() { data.value = empty(); skuDetails.value?.close(); forecastPanel.value?.close(); syncVisible.value = false; syncMessage.value = ''; load(true) }
function resetRange() { load(true) }
async function sync(action) {
  if (syncing.value) return
  const shop = shopId.value; syncing.value = true; syncMessage.value = ''
  try { const response = await updateStorageAnalysisSource({ shop_id: shop, kind: syncKind.value, month: syncMonth.value, action }); if (shop === shopId.value) { const result = response.data.data; syncMessage.value = result.attempt_message || (result.attempt_status === 'ready' ? '报告已保存' : '报告处理中，稍后点击检查报告'); ageRefreshKey.value++; if (active) await load(); else loaded = false } }
  catch (e) { ElMessage.error(e.response?.data?.message || '同步失败，请稍后重试') }
  finally { syncing.value = false }
}
onMounted(async () => { await fetchShopList(); shopId.value = defaultShopId() || null; if (active) load(true) })
onActivated(() => { active = true; if (shopId.value && !loaded && !loading.value) load() })
function stop() { active = false; syncVisible.value = false; skuDetails.value?.close(); forecastPanel.value?.close() }
onDeactivated(stop); onBeforeUnmount(() => { stop(); sequence++ })
</script>
<style scoped>
.storage-page{padding:28px;max-width:1800px;margin:auto;color:#303b4b}.page-heading{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:26px}.page-identity{display:flex;align-items:center;gap:14px}.page-icon{width:48px;height:48px;display:grid;place-items:center;border:1px solid #dce6fb;border-radius:13px;background:#edf3ff;color:#5274d0;font-size:26px}h1{font-size:25px;margin:0;font-weight:650;letter-spacing:.3px}.page-heading p{font-size:13px;color:#8895a7;margin:7px 0 0}.shop-switch{display:flex;gap:12px;align-items:center}.shop-switch>span{font-size:12px;color:#8592a5}.shop-switch .el-select{width:180px}.storage-workspace{background:#fff;border:1px solid #e3e9f2;border-radius:12px;overflow:hidden;margin-bottom:22px;box-shadow:0 3px 14px #243b5a04}.workspace-navigation{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 24px;border-bottom:1px solid #e9edf4}.workspace-tabs{display:flex;gap:6px;background:#f1f4f9;border-radius:9px;padding:4px}.workspace-tabs button{display:flex;align-items:center;gap:9px;border:0;border-radius:7px;background:transparent;color:#768599;padding:11px 23px;font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}.workspace-tabs button .el-icon{font-size:17px}.workspace-tabs button.selected{background:white;color:#385ec1;font-weight:600;box-shadow:0 2px 5px #1c3b6512}.workspace-tabs button:focus-visible{outline:2px solid #8eafff}.workspace-actions{display:flex;gap:12px;align-items:center}.workspace-actions .el-button+.el-button{margin:0}.workspace-actions .el-button{height:38px;border-radius:7px;padding:0 17px}.forecast-action{--el-button-bg-color:#5475d4;--el-button-border-color:#5475d4;box-shadow:0 3px 8px #5475d424}.sync-action{--el-button-text-color:#536a8d;--el-button-border-color:#d8e1ef}.monthly-panel{padding:22px 24px}.toolbar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:22px}.filter-label{font-size:12px;color:#7d8a9c}.toolbar :deep(.el-date-editor){flex:none!important;width:285px!important;max-width:100%}.toolbar .el-button+.el-button{margin:0}.latest-report{margin-left:auto;font-size:12px;color:#8a97a9}.latest-report strong{font-weight:500;color:#62758e;margin-left:8px}.note{font-size:12px;color:#909dad;line-height:1.8;margin:16px 0 0}.sync-message{font-size:13px;color:#53657b;line-height:1.8}.storage-page :deep(.el-table th){background:#f5f7fb;color:#65758c;font-weight:500}.storage-page :deep(.el-table .el-table__cell){padding:14px 0}.storage-page :deep(.trend-heading h2){font-size:15px}@media(max-width:850px){.workspace-navigation{align-items:flex-start;flex-wrap:wrap;padding:16px}.workspace-actions{margin-left:auto}.latest-report{width:100%;margin-left:0}}@media(max-width:600px){.storage-page{padding:16px 12px}.page-heading{align-items:flex-start;flex-direction:column;gap:18px}.shop-switch{width:100%}.shop-switch .el-select{flex:1}.monthly-panel{padding:16px}.workspace-navigation{gap:16px}.workspace-tabs{width:100%}.workspace-tabs button{flex:1;justify-content:center;padding:11px 12px}.workspace-actions{width:100%}.workspace-actions .el-button{flex:1}.toolbar{gap:8px}.filter-label{width:100%}.toolbar :deep(.el-date-editor){width:100%!important}}
</style>
