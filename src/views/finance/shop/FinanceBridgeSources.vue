<template>
  <el-drawer v-model="visible" append-to-body destroy-on-close size="min(1180px,96vw)" :title="title" @close="close">
    <div class="controls">
      <el-radio-group v-if="side!=='unknown'" v-model="side" @change="load(1)">
        <el-radio-button v-if="hasFinance" value="finance">平台流水</el-radio-button>
        <el-radio-button v-if="hasBusiness" value="business">经营来源</el-radio-button>
      </el-radio-group>
      <span>{{ range.start }} 至 {{ range.end }}</span>
      <strong v-if="side!=='unknown'">期间净额 {{ money(item[side]) }} {{ params.currency }}</strong>
    </div>
    <p v-if="side==='unknown'">以下流水的交易类型或关联状态尚待核实，未计入平台净收入。</p>
    <p v-else-if="side==='business'">按订单购买日列出经营来源。活动广告按投放日汇总，暂估销售与暂估费用分行展示。</p>
    <p v-else>按原交易日列出计入净收入的拆分行，含待释放款。点击交易编号可查看整笔交易，整笔金额可能包含其他项目。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false">
      <el-button link type="primary" @click="load(page)">重试</el-button>
    </el-alert>
    <el-table v-loading="busy" :data="rows" :key="side" height="calc(100vh - 260px)" stripe empty-text="此范围没有对应记录">
      <el-table-column prop="day" label="站点日期" width="115"/>
      <el-table-column label="项目" min-width="165">
        <template #default="{row}">
          {{ types[row.kind] || row.category || row.label }}
          <small v-if="side!=='business'">{{ adjustments[row.kind] || row.kind }}{{ row.status==='DEFERRED'?' · 待释放':'' }}</small>
        </template>
      </el-table-column>
      <el-table-column label="金额" width="118" align="right">
        <template #default="{row}"><b>{{ Number(row.amount)>0?'+':'' }}{{ money(row.amount) }}</b></template>
      </el-table-column>
      <el-table-column v-if="side!=='business'" prop="item_path" label="原始费用" min-width="166" show-overflow-tooltip/>
      <el-table-column label="订单 / SKU" min-width="182">
        <template #default="{row}">
          <router-link v-bind="financeVisit('order',row.order_id)" v-if="row.order_id && canOrders" :to="{name:'AmazonOrders',query:{shop_id:params.shop_id,amazon_order_id:row.order_id}}" @click="visible=false">{{ row.order_id }}</router-link>
          <span v-else>{{ row.order_id || '—' }}</span><small>{{ row.sku }}</small>
        </template>
      </el-table-column>
      <el-table-column label="交易编号 / 订单行" min-width="228">
        <template #default="{row}">
          <button v-if="side!=='business'" class="link" v-bind="financeVisit('transaction',row.reference)" @click="transaction.open(row.reference)">{{ row.reference }}</button>
          <span v-else>{{ row.reference || '—' }}</span>
        </template>
      </el-table-column>
    </el-table>
    <div class="pager">
      <span>第 {{ page }} 页 · 每页 30 条</span>
      <el-button :disabled="busy || page===1" @click="load(page-1)">上一页</el-button>
      <el-button :disabled="busy || !more" @click="load(page+1)">下一页</el-button>
    </div>
    <FinanceTransaction ref="transaction" :params="range"/>
  </el-drawer>
</template>
<script setup>
import { useFinanceVisits } from './useFinanceVisits'
import { ref, computed, onBeforeUnmount } from 'vue'
import { hasPermission } from '@/composables/usePermission'
import { finance, money } from '@/services/finance/shopFinance'
import FinanceTransaction from './FinanceTransaction.vue'
const props = defineProps({params:Object})
const types = {estimate:'暂估销售额',estimate_fee:'暂估配送费及佣金',spCampaigns:'广告活动花费'}
const adjustments = {'ServiceFee - Correction':'更正','ServiceFee - Reversal':'冲正返还',ServiceFee:'平台服务费'}
const visible=ref(false), busy=ref(false), error=ref(''), rows=ref([]), transaction=ref()
const item=ref({}), side=ref('finance'), page=ref(1), more=ref(false), canOrders=ref(false)
const { financeVisit } = useFinanceVisits(props, item)
const title=computed(() => (item.value.day || item.value.label)+' · 金额来源')
const range=computed(() => {
  const day=item.value.day
  return {...props.params,basis:'all',...(day?{start:day,end:day}:{})}
})
const hasFinance=computed(() => Boolean(item.value.day || item.value.lines))
const hasBusiness=computed(() => item.value.day ? item.value.business!=null : ['shipment','refund','estimate','ads'].includes(item.value.key))
let request
function open (row) {
  item.value=row
  canOrders.value=hasPermission('amazon_orders:page')
  side.value=row.unknown?'unknown':hasFinance.value?'finance':'business'
  visible.value=true
  load(1)
}
async function load (n) {
  request?.abort()
  transaction.value?.close()
  request=new AbortController()
  const {signal}=request
  busy.value=true
  rows.value=[]
  more.value=false
  error.value=''
  page.value=n
  try {
    const result=await finance('business',{...range.value,trace:1,key:item.value.key,side:side.value,page:n,size:30},signal)
    if (!signal.aborted) { rows.value=result.items; more.value=result.more }
  } catch (e) {
    if (!signal.aborted) error.value=e.response?.data?.message || '无法加载核对明细'
  } finally { if (!signal.aborted) busy.value=false }
}
function close () { request?.abort(); transaction.value?.close() }
defineExpose({open})
onBeforeUnmount(close)
</script>
<style scoped>
.controls,.pager{display:flex;align-items:center;gap:12px;flex-wrap:wrap;color:#667892;font-size:14px}
.pager{margin-top:16px;justify-content:flex-end}
.pager .el-button{margin-left:0}
strong{margin-left:auto;color:#193762}
p,small{color:#667892;font-size:13px;line-height:1.6}
small{display:block}
.link,a{color:#2857cb;overflow-wrap:anywhere;text-decoration:none}
.link{font:inherit;border:0;cursor:pointer;background:none;text-align:left;padding:0}
.link:hover,a:hover{text-decoration:underline}
</style>
