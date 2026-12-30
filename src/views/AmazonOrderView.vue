<template>
  <main class="order-page">
    <header class="order-top">
      <div class="title-icon"><el-icon><ShoppingCart /></el-icon></div>
      <h1>订单管理</h1>
      <span class="caption">亚马逊 · {{ shops.length }} 家店铺</span>
      <div class="tools">
        <el-button :icon="Refresh" :loading="loading" @click="load()">刷新</el-button>
        <el-button v-if="canSync" :icon="Clock" @click="history">同步记录</el-button>
        <el-button v-if="canSync" :icon="RefreshRight" type="primary" :loading="!!working" @click="choose">同步订单</el-button>
      </div>
    </header>
    <section class="order-card">
      <div class="filters">
        <el-input v-model.trim="form.q" clearable :prefix-icon="Search" placeholder="订单号、商品名、SKU 或 ASIN" class="keyword" @keyup.enter="search" @clear="search" />
        <div class="range">
          <el-date-picker v-model="dates" type="daterange" start-placeholder="下单日期" end-placeholder="结束日期"
            range-separator="至" value-format="YYYY-MM-DD" unlink-panels @change="search" />
        </div>
        <el-popover trigger="click" width="320" placement="bottom-start" v-model:visible="showFilters">
          <template #reference><el-button :icon="Filter" :type="extra ? 'primary' : 'default'" plain>筛选{{ extra ? ' · ' + extra : '' }}</el-button></template>
          <el-form label-position="top">
            <el-form-item label="店铺">
              <el-select v-model="form.shops" multiple clearable filterable placeholder="全部店铺">
                <el-option v-for="s in shops" :key="s.id" :label="s.name + ' · ' + marketLabel(s.market)" :value="String(s.id)" />
              </el-select>
            </el-form-item>
            <el-form-item label="站点"><el-select v-model="form.markets" multiple clearable placeholder="全部站点">
              <el-option v-for="s in markets" :key="s" :label="marketLabel(s)" :value="s" />
            </el-select></el-form-item>
            <el-form-item label="履约方式"><el-select v-model="form.fulfillment" clearable placeholder="全部履约方式">
              <el-option label="FBA · 亚马逊配送" value="AFN" /><el-option label="FBM · 卖家配送" value="MFN" />
            </el-select></el-form-item>
            <el-form-item label="买家"><el-input v-model.trim="form.buyer_name" placeholder="买家姓名" clearable @keyup.enter="search" /></el-form-item>
            <el-button type="primary" @click="search">应用筛选</el-button>
            <el-button @click="reset">重置</el-button>
          </el-form>
        </el-popover>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button text @click="reset">重置</el-button>
        <el-popover placement="bottom-end" trigger="click" width="160">
          <template #reference><el-button class="columns" :icon="Operation">显示列</el-button></template>
          <el-checkbox-group v-model="columns" @change="saveColumns">
            <div v-for="(label,key) in optional" :key="key"><el-checkbox :value="key">{{ label }}</el-checkbox></div>
          </el-checkbox-group>
        </el-popover>
      </div>
      <div class="chips" v-if="form.shops.length || form.markets.length || form.fulfillment">
        <el-tag v-for="id in form.shops" :key="id" closable @close="remove('shops',id)">{{ shopName(id) }}</el-tag>
        <el-tag v-for="id in form.markets" :key="id" closable @close="remove('markets',id)">{{ marketLabel(id) }}</el-tag>
        <el-tag v-if="form.fulfillment" closable @close="form.fulfillment=''; search()">{{ channel(form.fulfillment) }}</el-tag>
      </div>
      <nav>
        <button v-for="t in tabs" :key="t.value" :class="{ active: form.order_status === t.value }" @click="form.order_status=t.value; search()">
          {{ t.label }} <small>{{ t.count.toLocaleString() }}</small>
        </button>
        <span>按站点日期筛选 · 悬停下单时间查看北京时间</span>
      </nav>
      <el-alert v-if="error" type="error" :closable="false" :title="error" />
      <el-table v-loading="loading" :data="rows" :row-key="keyOf" height="100%" class="orders-table" empty-text="当前条件下没有订单">
        <el-table-column label="订单信息" min-width="242">
          <template #default="{row}">
            <div class="order-id">
              <button @click="drawer.show(row)">{{ row.amazon_order_id }}</button>
              <button title="复制订单号" @click="copy(row.amazon_order_id)"><el-icon><CopyDocument /></el-icon></button>
            </div>
            <div class="labels"><button @click="byShop(row)">{{ row.shop_name }}</button><span>{{ marketLabel(row.marketplace_id) }}</span><span v-if="row.is_business_order">企业</span></div>
            <OrderPurchaseTime :value="row.purchase_date" :zone="row.zone" />
          </template>
        </el-table-column>
        <el-table-column label="商品信息" min-width="310">
          <template #default="{row}"><OrderGoods :key="keyOf(row)" :items="row.items" /></template>
        </el-table-column>
        <el-table-column v-if="has('qty')" label="件数" width="68" align="right" prop="quantity" />
        <el-table-column label="订单金额" min-width="122" align="right">
          <template #default="{row}">
            <strong>{{ amount(row.order_total_amount) }}</strong> <small>{{ row.order_total_currency_code }}</small>
            <button v-if="row.items.some(i => Number(i.promotion_discount_amount)>0 || Number(i.shipping_discount_amount)>0)" class="promo" @click="drawer.show(row,'items')">含优惠</button>
          </template>
        </el-table-column>
        <el-table-column v-if="has('channel')" label="履约" width="82" align="center">
          <template #default="{row}">{{ channel(row.fulfillment_channel) }}</template>
        </el-table-column>
        <el-table-column label="订单状态" min-width="110" align="center">
          <template #default="{row}"><span class="state" :class="row.order_status">{{ statuses[row.order_status] || row.order_status || '未知' }}</span></template>
        </el-table-column>
        <el-table-column v-if="canFinance && has('finance')" label="财务流水" min-width="114" align="center">
          <template #header><el-tooltip placement="top" content="按实发 SKU、ASIN 和件数核对发货流水。已匹配不代表已放款。发货待更新表示财务已有发货记录，订单状态仍未同步。"><span>财务流水 ⓘ</span></el-tooltip></template>
          <template #default="{row}"><button class="ledger" title="查看已同步的财务明细，后续仍可能发生退款或调整" @click="drawer.show(row,'finance')">{{ row.finance_status }}</button></template>
        </el-table-column>
        <el-table-column v-if="has('sync')" label="写入时间" width="165" prop="sync_time" />
        <el-table-column label="操作" fixed="right" width="126" align="center">
          <template #default="{row}">
            <el-button type="primary" link @click="drawer.show(row)">详情</el-button>
            <el-dropdown trigger="click" @command="action($event,row)">
              <el-button link>更多<el-icon><ArrowDown /></el-icon></el-button>
              <template #dropdown><el-dropdown-menu>
                <el-dropdown-item command="items">商品明细</el-dropdown-item>
                <el-dropdown-item v-if="canFinance" command="finance">财务明细</el-dropdown-item>
                <el-dropdown-item v-if="canSync" command="refresh" divided :disabled="!!working">刷新此订单</el-dropdown-item>
              </el-dropdown-menu></template>
            </el-dropdown>
          </template>
        </el-table-column>
      </el-table>
      <footer><span>共 {{ total.toLocaleString() }} 笔订单</span>
        <el-pagination v-model:current-page="page" v-model:page-size="size" :page-sizes="[20,50,100]" :total="total" layout="sizes, prev, pager, next, jumper" @change="load()" />
      </footer>
    </section>
    <OrderDetail ref="drawer" :can-sync="canSync" :busy="!!working" @refresh="run" />
    <el-dialog v-model="historyOpen" width="min(900px,95vw)" title="订单同步记录 · 最近 40 次" append-to-body>
      <OrderRuns v-loading="historyBusy" :rows="records" />
    </el-dialog>
    <el-dialog v-model="syncOpen" title="同步订单" width="440px" append-to-body>
      <p>获取所选店铺最近 7 天有更新的订单和商品明细。不会修改亚马逊订单，也不会改变自动同步进度。</p>
      <el-select v-model="target" placeholder="选择本次同步的店铺" filterable>
        <el-option v-for="s in shops" :key="s.id" :label="s.name + ' · ' + marketLabel(s.market)" :value="s.id" />
      </el-select>
      <template #footer><el-button @click="syncOpen=false">取消</el-button><el-button type="primary" :disabled="!target" @click="run()">开始同步</el-button></template>
    </el-dialog>
  </main>
</template>
<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowDown, ShoppingCart, Clock, Refresh, RefreshRight, Search, Filter, Operation, CopyDocument } from '@element-plus/icons-vue'
import { marketLabel } from '@/services/amazon/marketplaces'
import OrderPurchaseTime from '@/components/amazon/orders/OrderPurchaseTime.vue'
import OrderDetail from '@/components/amazon/orders/OrderDetail.vue'
import OrderGoods from '@/components/amazon/orders/OrderGoods.vue'
import OrderRuns from '@/components/amazon/orders/OrderRuns.vue'
import { list, refresh, syncWeek, runs, statuses, channel, amount, keyOf } from '@/components/amazon/orders/orders'

const route = useRoute()
const empty = () => ({ q:'', buyer_name:'', shops:[], markets:[], fulfillment:'', order_status:'' })
const form = reactive(empty()), dates = ref([]), page = ref(1), size = ref(20)
const shops = ref([]), rows = ref([]), counts = ref({}), total = ref(0), loading = ref(false), error = ref('')
const canFinance = ref(false), canSync = ref(false), showFilters = ref(false), drawer = ref()
const syncOpen = ref(false), target = ref(), historyOpen = ref(false), records = ref([]), historyBusy = ref(false), working = ref('')
const labels = { qty:'件数', channel:'履约方式', finance:'财务流水', sync:'写入时间' }
const optional = computed(() => Object.fromEntries(Object.entries(labels).filter(([k]) => k!=='finance' || canFinance.value)))
const columns = ref(['qty','channel','finance'])
try { const saved = JSON.parse(localStorage.getItem('orders.columns.v1')); if (Array.isArray(saved)) columns.value = saved } catch { /* 保留默认列 */ }
const saveColumns = () => localStorage.setItem('orders.columns.v1',JSON.stringify(columns.value))
const has = key => columns.value.includes(key)
const shopName = id => shops.value.find(s=>String(s.id)===id)?.name || '不可用店铺'
const markets = computed(() => [...new Set(shops.value.map(s=>s.market))])
const extra = computed(() => [form.shops.length,form.markets.length,form.fulfillment,form.buyer_name].filter(Boolean).length)
const tabs = computed(() => [{value:'',label:'全部',count:Object.values(counts.value).reduce((a,b)=>a+b,0)},
  ...Object.entries(statuses).filter(([key])=>!['PendingAvailability','Unfulfillable'].includes(key) || counts.value[key] || form.order_status===key)
    .map(([value,label])=>({value,label,count:counts.value[value] || 0}))])
let seq = 0
async function load() {
  const id = ++seq
  loading.value = true
  error.value = ''
  const precise = /^\d{3}-\d{7}-\d{7}$/.test(form.q)
  try {
    const { data: { data } } = await list({ shop_id: form.shops.join(',') || 'all', markets: form.markets.join(','),
      order_status:form.order_status, fulfillment:form.fulfillment, buyer_name:form.buyer_name,
      [precise ? 'amazon_order_id' : 'q']:form.q, purchase_date_from:dates.value?.[0], purchase_date_to:dates.value?.[1],
      page:page.value,page_size:size.value })
    if (id !== seq) return
    shops.value = data.shops
    counts.value = data.counts
    rows.value = data.list
    total.value = data.total
    canSync.value = data.can_sync
    canFinance.value = data.can_finance
  } catch {
    if (id !== seq) return
    rows.value = []
    total.value = 0
    counts.value = {}
    canSync.value = canFinance.value = false
    error.value = '无法读取订单，请检查筛选范围或访问权限后重试。'
  } finally { if (id === seq) loading.value = false }
}
function search() { showFilters.value=false; page.value=1; load() }
function reset() { Object.assign(form,empty()); dates.value=[]; search() }
function byShop(row) { form.shops=[String(row.shop_id)]; search() }
function remove(key,id) { form[key]=form[key].filter(x=>x!==id); search() }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); ElMessage.success('已复制订单号') }
  catch { ElMessage.warning('请手动复制订单号') }
}
function action(command,row) { if (command==='refresh') run(row); else drawer.value.show(row, command) }
function choose() {
  target.value = form.shops.length===1 ? Number(form.shops[0]) : shops.value.length===1 ? shops.value[0].id : null
  syncOpen.value=true
}
async function history() {
  historyOpen.value = historyBusy.value = true
  records.value=[]
  try { records.value = (await runs()).data.data }
  catch { ElMessage.error('无法读取同步记录') }
  finally { historyBusy.value=false }
}
async function run(row) {
  if (!canSync.value || working.value) return
  working.value = row ? keyOf(row) : 'week'
  syncOpen.value = false
  try {
    const { data } = await (row ? refresh(row) : syncWeek(target.value))
    if (data.status==='success') ElMessage.success(data.message+'，更新 '+data.data.synced_count+' 笔')
    else ElMessage.warning(data.message)
    await load()
    if (row) await drawer.value.reload(row)
  } catch (e) { ElMessage.warning(e.response?.data?.message || '未收到完整结果，请先检查同步记录') }
  finally { working.value='' }
}
watch(() => route.fullPath, () => {
  if (route.name!=='AmazonOrders') return
  const q = route.query
  Object.assign(form,empty(),{q:String(q.amazon_order_id || q.sku || q.q || ''), shops:q.shop_id && q.shop_id!=='all' ? String(q.shop_id).split(',') : [],
    order_status:q.order_status || '', buyer_name:q.buyer_name || ''})
  dates.value=q.purchase_date_from && q.purchase_date_to ? [q.purchase_date_from,q.purchase_date_to] : []
  search()
},{ immediate:true })
</script>
<style scoped src="../components/amazon/orders/orders.css"></style>
