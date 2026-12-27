<template>
  <section>
    <div v-if="!settlement" class="filter">
      <el-select v-model="filters.bucket" placeholder="全部口径" clearable style="width:150px" @change="changeBucket">
        <el-option v-for="(label,k) in visibleBuckets" :key="k" :value="k" :label="label"/>
      </el-select>
      <el-select v-model="filters.category" placeholder="全部费用" clearable filterable style="width:172px" @change="load(1)">
        <el-option v-for="c in categories" :key="c.name" :value="c.name"/>
      </el-select>
      <el-select v-model="filters.direction" clearable placeholder="收支方向" style="width:118px" @change="load(1)">
        <el-option label="收入" value="in"/><el-option label="支出" value="out"/>
      </el-select>
      <el-input v-model.trim="filters.q" style="width:295px" placeholder="SKU / ASIN / 订单号 / 交易号 / 结算号" clearable @clear="load(1)" @keyup.enter="load(1)"/>
      <el-button type="primary" @click="load(1)">查询</el-button>
      <span v-if="data && filters.bucket === 'booked'">筛选净额 {{ money(data.amount) }} {{ params.currency }}</span>
    </div>
    <p v-if="!settlement" class="hint">{{ byTransaction ? '按原交易日期计入，包含待释放款，排除后续重复的释放记录。' : '仅已释放收支计入净收入。' }}SKU / ASIN 匹配整笔交易，多商品订单不按商品分摊。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <el-table v-loading="loading" :data="data?.items || []" stripe max-height="600" empty-text="没有匹配的明细">
      <template v-if="!settlement">
        <el-table-column :label="byTransaction ? '交易时间' : '入账时间'" width="169"><template #default="{row}">{{ stamp(row.posted_at) }}</template></el-table-column>
        <el-table-column label="收支项目" width="153"><template #default="{row}">{{ row.category }}<small>{{ buckets[row.bucket] }}</small></template></el-table-column>
        <el-table-column label="账户类型" width="120"><template #default="{row}">
          {{ accountTypes[row.account_type] || row.account_type || '未识别' }}
          <small v-if="row.status==='DEFERRED' && row.bucket==='booked'">原单暂缓</small>
        </template></el-table-column>
        <el-table-column label="原始费用" min-width="172" prop="item_path" show-overflow-tooltip/>
        <el-table-column label="SKU / ASIN" prop="products" min-width="152" show-overflow-tooltip/>
        <el-table-column label="结算编号" width="136" prop="settlement_id"/>
      </template>
      <template v-else>
        <el-table-column label="项目" min-width="200" prop="description"/>
        <el-table-column label="SKU" width="145" prop="sku"/>
      </template>
      <el-table-column label="订单编号" prop="order_id" width="192">
        <template #default="{row}">
          <router-link v-if="row.order_id && canViewOrders" class="order-link" title="在订单列表中查看"
            :to="{ name:'AmazonOrders', query:{ shop_id:params.shop_id, amazon_order_id:row.order_id } }"
            @click.exact="emit('open-order')">{{ row.order_id }}</router-link>
          <span v-else>{{ row.order_id || '—' }}</span>
        </template>
      </el-table-column>
      <el-table-column :label="'金额 · '+params.currency" align="right" width="138">
        <template #default="{row}"><b :class="Number(row.amount)<0 ? 'neg' : 'pos'">{{ money(row.amount) }}</b></template>
      </el-table-column>
      <el-table-column v-if="!settlement" align="center" width="80" fixed="right" label="交易"><template #default="{row}">
        <el-button link type="primary" @click="detail(row)">详情</el-button>
      </template></el-table-column>
    </el-table>
    <el-pagination v-if="data" layout="total, prev, pager, next, jumper" :page-size="30" :total="data.total" :current-page="page" @current-change="load"/>
    <el-drawer v-model="visible" title="亚马逊交易详情" size="min(720px,95vw)" append-to-body destroy-on-close>
      <template v-if="raw">
        <h3>{{ raw.description }} · {{ money(raw.totalAmount.currencyAmount) }} {{ params.currency }}</h3>
        <p>{{ raw.transactionId }}</p>
        <p>{{ raw.transactionStatus }} · {{ raw.postedDate }}</p>
        <details open><summary>金额拆分</summary><pre>{{ JSON.stringify(raw.breakdowns,null,2) }}</pre></details>
        <details><summary>原始交易字段</summary><pre>{{ JSON.stringify(raw,null,2) }}</pre></details>
      </template>
    </el-drawer>
  </section>
</template>
<script setup>
import { computed, reactive, ref, onBeforeUnmount, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { hasPermission } from '@/composables/usePermission'
import { accountTypes, buckets, finance, money, stamp } from '@/services/finance/shopFinance'
const props = defineProps({ params: Object, categories: Array, initial: Object, settlement: String })
const byTransaction = computed(() => props.params.basis !== 'released')
const canViewOrders = ref(hasPermission('amazon_orders:page'))
function refreshAccess () { canViewOrders.value = hasPermission('amazon_orders:page') }
const visibleBuckets = computed(() => Object.fromEntries(Object.entries(buckets).filter(([key]) => !byTransaction.value || key !== 'pending')))
const emit = defineEmits(['filter','open-order'])
const filters = reactive({ bucket: 'booked', category: '', direction: '', q: '', ...props.initial })
const data = ref(), loading = ref(false), page = ref(1), error = ref(''), raw = ref(), visible = ref(false)
let request, info
async function load (n) {
  request?.abort()
  const current = request = new AbortController()
  const args = props.settlement ? { settlement_id: props.settlement } : { ...filters }
  if (!props.settlement) emit('filter', args)
  loading.value = true
  error.value = ''
  try {
    const next = await finance(props.settlement ? 'settlement' : 'lines', { ...props.params, ...args, page: n }, current.signal)
    if (!current.signal.aborted) { data.value = next; page.value = n }
  } catch (e) {
    if (!current.signal.aborted) { data.value = null; error.value = e.response?.data?.message || '流水加载失败' }
  } finally { if (!current.signal.aborted) loading.value = false }
}
function changeBucket () { filters.category = ''; load(1) }
async function detail (row) {
  info?.abort()
  const current = info = new AbortController()
  try {
    const result = await finance('detail', { ...props.params, transaction_id: row.transaction_id }, current.signal)
    if (!current.signal.aborted) { raw.value = result; visible.value = true }
  } catch { if (!current.signal.aborted) ElMessage.error('读取交易详情失败') }
}
onMounted(() => { window.addEventListener('erp-auth-change',refreshAccess); load(1) })
onBeforeUnmount(() => window.removeEventListener('erp-auth-change',refreshAccess))
onBeforeUnmount(() => { request?.abort(); info?.abort() })
</script>
<style scoped>
.order-link{color:#3057da;text-underline-offset:3px;text-decoration:none;white-space:nowrap}
.order-link:hover,.order-link:focus-visible{text-decoration:underline}
.filter{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}
small{display:block;color:#748398}
.el-pagination{justify-content:flex-end;margin-top:18px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f6f8fd;padding:14px;line-height:1.6}
summary{cursor:pointer;margin-top:20px;font-weight:600}
</style>
