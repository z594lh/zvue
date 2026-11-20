<template>
  <section class="age-panel">
    <div class="age-heading"><div><h2>当前库龄</h2><p>库龄日期 <strong>{{ data.age_dates?.join(' / ') || '暂无快照' }}</strong><span> · 当前库存快照，与历史月费分开查看</span></p></div><el-button :loading="loading" @click="load">刷新快照</el-button></div>
    <div class="age-filters"><el-input v-model="search" placeholder="搜索SKU、ASIN或商品名" clearable @keyup.enter="query" @clear="query" /><el-select v-model="band" clearable placeholder="全部库龄阶段" @change="query"><el-option v-for="item in data.age_bands || []" :key="item.key" :label="item.label" :value="item.key" /></el-select><el-button type="primary" @click="query">查询SKU</el-button><span>{{ data.total || 0 }} 个SKU</span></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table :data="data.rows || []" v-loading="loading" @sort-change="sortChanged" empty-text="暂无符合条件的库龄资料">
      <el-table-column label="SKU / 商品" min-width="260"><template #default="{row}"><strong>{{ row.product_name || row.seller_sku }}</strong><div class="secondary">{{ row.seller_sku }} <span v-for="asin in row.asins" :key="asin"> · {{ asin }}</span></div></template></el-table-column>
      <el-table-column v-for="item in data.age_bands || []" :key="item.key" :label="item.label" :prop="`age_${item.key}`" sortable="custom" :sort-orders="storageSortOrders" min-width="135" align="right"><template #default="{row}"><span :class="{quantity: Number(row.age_quantities[item.key]) > 0}">{{ number(row.age_quantities[item.key]) }}</span></template></el-table-column>
      <el-table-column label="库龄日期" width="130"><template #default="{row}">{{ row.age_dates.join(' / ') || '—' }}</template></el-table-column>
    </el-table>
    <div class="age-bottom"><span>筛选条件：所选库龄阶段数量大于 0。</span><el-pagination v-model:current-page="page" :page-size="20" :total="data.total || 0" layout="total, prev, pager, next" @current-change="load" /></div>
  </section>
</template>
<script setup>
import { ref, watch } from 'vue'
import { readStorageFees } from '@/services/reports/storageFees'
import { storageSortOrders, storageSortParams } from '@/utils/reports/storageFees'
const props = defineProps({ shopId: [String, Number], refreshKey: { type: Number, default: 0 } })
const search = ref(''), band = ref(''), page = ref(1), data = ref({}), loading = ref(false), error = ref('')
const sort = ref({})
function sortChanged(value) { sort.value = { prop: value.prop, order: value.order }; query() }
let sequence = 0
const number = value => value == null ? '—' : Number(value).toLocaleString()
async function load() {
  const ticket = ++sequence; error.value = ''; loading.value = !!props.shopId
  if (!props.shopId) { data.value = {}; return }
  try { const response = await readStorageFees('ages', { shop_id: props.shopId, search: search.value, age_band: band.value, page: page.value, ...storageSortParams(sort.value) }); if (ticket === sequence) data.value = response.data.data }
  catch (e) { if (ticket === sequence) { data.value = {}; error.value = e.response?.data?.message || '库龄读取失败，请重试' } }
  finally { if (ticket === sequence) loading.value = false }
}
function query() { page.value = 1; load() }
watch(() => props.shopId, () => { data.value = {}; search.value = ''; band.value = ''; query() }, { immediate: true })
watch(() => props.refreshKey, load)
</script>
<style scoped>
.age-panel{padding:24px}.age-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}h2{font-size:17px;margin:0}.age-heading p{color:#8290a4;font-size:12px;margin:8px 0 0}.age-heading strong{color:#56667c;font-weight:500}.age-filters{display:flex;gap:12px;align-items:center;padding:16px;background:#f7f9fc;border-radius:8px;margin-bottom:20px}.age-filters .el-input{width:280px}.age-filters .el-select{width:180px}.age-filters>span{margin-left:auto;font-size:12px;color:#8a96a8}.secondary{color:#8b98ab;font-size:12px;margin-top:5px}.quantity{font-weight:600;color:#436bc5}.age-bottom{display:flex;align-items:center;justify-content:space-between;margin-top:20px;gap:12px;font-size:12px;color:#8b98ab}@media(max-width:700px){.age-panel{padding:16px}.age-filters{flex-wrap:wrap}.age-filters .el-input,.age-filters .el-select{width:100%}.age-heading span{display:block;margin-top:6px}.age-bottom{flex-direction:column;align-items:flex-start}}
</style>
