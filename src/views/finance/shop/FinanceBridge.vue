<template>
  <section class="bridge">
    <div class="meta">
      <b>全部订单 · {{ params.currency }}</b>
      <span>经营按购买日，财务按原交易日。退款已经扣除，放款和提现不重复计入。</span>
      <span>已结束至 {{ data.clock.closed }} · 日报截至 {{ data.clock.latest || '暂无' }}</span>
    </div>
    <el-alert v-if="issues.length" type="warning" :closable="false" show-icon :title="issues.join('。')"/>
    <div class="totals">
      <article><span>经营利润加回采购和头程</span><strong>{{ money(data.opening) }}</strong>
        <small>利润 {{ money(data.profit) }} ＋ 采购 {{ money(data.product) }} ＋ 头程 {{ money(data.headway) }}</small></article>
      <article><span>口径调整合计</span><strong>{{ signed(data.delta) }}</strong><small>按下表各项独立计算</small></article>
      <article class="primary"><span>平台净收入 · 全部订单</span><strong>{{ money(data.finance) }}</strong><small>不含采购与头程，含待放款</small></article>
      <article><span>未解释差额</span><strong :class="{warn:data.day_differences}">{{ money(data.residual) }}</strong>
        <small>{{ data.day_differences ? data.day_differences+' 天存在差额' : '只核对已入库金额，数据可能仍有更新' }}</small></article>
    </div>
    <div class="card">
      <h3>差额构成</h3>
      <el-table :data="data.categories">
        <el-table-column label="项目" prop="label" min-width="185"/>
        <el-table-column v-for="(label,key) in columns" :key="key" :label="label" align="right" min-width="130">
          <template #default="{row}">{{ key==='delta'?signed(row[key]):money(row[key]) }}</template>
        </el-table-column>
        <el-table-column label="其中跨期" align="right" width="126">
          <template #default="{row}">{{ row.timing==null?'—':signed(row.timing) }}</template>
        </el-table-column>
        <el-table-column label="其余差异" align="right" width="126">
          <template #default="{row}">{{ row.other==null?'—':signed(row.other) }}</template>
        </el-table-column>
      </el-table>
      <p>跨期只看发货和退款，按本期入账的往期订单净额减去本期购买、其他期间入账的经营净额。其余差异包括金额组成和未匹配记录。</p>
      <p>经营利润按商品成交净额扣除佣金和配送基础费，平台返还的 FBA 配送费优惠单列。广告按投放日与平台扣款日分别统计。</p>
      <p>经营侧只扣已释放的退款，财务侧按原交易日计入退款。<span v-if="Number(data.deferred_refund)">本期平台退款中仍待释放的净额为 {{ money(data.deferred_refund) }}。</span></p>
      <p v-if="Number(data.ads_gap)">店铺活动广告费比 SKU 商品广告费{{ data.ads_gap>0?'多':'少' }} {{ money(Math.abs(data.ads_gap)) }}，差额未摊给商品或人员。</p>
    </div>
    <div class="card">
      <h3>每日核对 <small>共 {{ data.report_count }} 份日报</small></h3>
      <el-table :data="data.days" max-height="490" empty-text="所选期间暂无日报或平台流水">
        <el-table-column prop="day" label="站点日期" width="124"/>
        <el-table-column v-for="(label,key) in columns" :key="key" :label="label" align="right" min-width="124">
          <template #default="{row}">{{ key==='delta'?signed(row[key]):money(row[key]) }}</template>
        </el-table-column>
        <el-table-column label="未解释" align="right" width="105"><template #default="{row}"><span :class="{warn:Number(row.residual)}">{{ money(row.residual) }}</span></template></el-table-column>
        <el-table-column label="经营状态" min-width="148">
          <template #default="{row}">{{ row.queued?'待重算':!row.checked?'日报待核对':!row.ads_ready?'广告待齐':row.pending?row.pending+' 件暂估':'发货费用已核实' }}</template>
        </el-table-column>
        <el-table-column label="来源" width="84" fixed="right"><template #default="{row}"><el-button link type="primary" @click="open(row.day)">明细</el-button></template></el-table-column>
      </el-table>
    </div>
    <el-drawer v-model="visible" append-to-body destroy-on-close size="min(1110px,95vw)" :title="day+' · 两侧金额来源'" @closed="controller?.abort()">
      <el-alert v-if="error" :title="error" type="error" :closable="false"/>
      <p>经营侧显示当天购买的订单、估算费用和活动广告费。平台侧显示当天入账的交易。相同订单可能在不同日期出现。</p>
      <el-table v-loading="loading" :data="rows" height="calc(100vh - 205px)" stripe>
        <el-table-column label="口径" width="74" :filters="[{text:'经营',value:0},{text:'财务',value:1}]" :filter-method="(value,row)=>row.side===value"><template #default="{row}">{{ row.side?'财务':'经营' }}</template></el-table-column>
        <el-table-column label="项目" min-width="152"><template #default="{row}">{{ types[row.kind] || row.label }}</template></el-table-column>
        <el-table-column label="金额" width="115" align="right"><template #default="{row}">{{ signed(row.amount) }}</template></el-table-column>
        <el-table-column label="订单 / SKU" min-width="200">
          <template #default="{row}">
            <router-link v-if="row.order && canOrders" :to="{name:'AmazonOrders',query:{shop_id:params.shop_id,amazon_order_id:row.order}}" @click="visible=false">{{ row.order }}</router-link>
            <span v-else>{{ row.order }}</span>
            <div>{{ row.sku }}</div>
          </template>
        </el-table-column>
        <el-table-column label="交易编号 / 订单行" min-width="255">
          <template #default="{row}"><span>{{ row.reference || '—' }}</span><div v-if="row.side">{{ row.kind }}</div></template>
        </el-table-column>
      </el-table>
    </el-drawer>
  </section>
</template>
<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { finance,money } from '@/services/finance/shopFinance'
import { hasPermission } from '@/composables/usePermission'
const props=defineProps({params:Object,data:Object})
const columns={business:'经营净额',finance:'平台净收入',delta:'调整额'}
const types={estimate:'暂估销售额',estimate_fee:'暂估配送费及佣金',spCampaigns:'广告活动花费'}
const canOrders=hasPermission('amazon_orders:page')
const signed=v=>(Number(v)>0?'+':'')+money(v)
const issues=computed(()=>{
  const d=props.data, list=[]
  if (!d.report_count) list.push('期间没有可用日报')
  if (props.params.end>d.clock.closed) list.push('日期包含尚未结束的站点日')
  if (props.params.end>d.clock.latest) list.push('所选期间超出已生成日报范围')
  if (Number(d.pending)) list.push(d.pending+' 件仍为暂估')
  if (Number(d.missing)) list.push(d.missing+' 件缺价未计销售额')
  if (Number(d.unassigned)) list.push('未归属 SKU 的退款 '+money(d.unassigned))
  if (d.unchecked) list.push(d.unchecked+' 天缺少日报或核对依据')
  if (d.queued) list.push(d.queued+' 天待重算')
  if (d.ads_missing) list.push(d.ads_missing+' 天缺少广告报告')
  if (d.missing_order) list.push(d.missing_order+' 笔发货或退款找不到本地订单')
  if (Number(d.unknown) || Number(d.unmatched) || d.day_differences) list.push('存在待核对流水或未解释差额')
  const events=d.progress.events
  if (!events?.covered_to || props.params.end>=events.covered_to.slice(0,10) || props.params.start<events.covered_from?.slice(0,10) || events.issue) list.push('流水覆盖可能不完整')
  return list
})
const visible=ref(false),loading=ref(false),day=ref(''),error=ref(''),rows=ref([])
let controller
async function open (date) {
  controller?.abort()
  controller=new AbortController()
  const {signal}=controller
  visible.value=true
  loading.value=true
  rows.value=[]
  error.value=''
  day.value=date
  try {
    const result=await finance('business',{...props.params,start:date,end:date,trace:1},signal)
    if (!signal.aborted) rows.value=result
  } catch (e) { if (!signal.aborted) error.value=e.response?.data?.message || '无法加载核对明细' }
  finally { if (!signal.aborted) loading.value=false }
}
onBeforeUnmount(()=>controller?.abort())
</script>
<style scoped>
.bridge{display:grid;gap:16px;min-width:0;color:#223454}
.meta,.totals{display:flex;gap:12px 18px;align-items:center;flex-wrap:wrap}
.meta,p,small{font-size:13px;color:#61718b;line-height:1.65}
.meta b{color:#264db0}.meta span:last-child{margin-left:auto}
.totals{align-items:stretch}.totals article,.card{background:#fff;border:1px solid #dfe7f5;border-radius:14px;padding:20px;min-width:0}
.totals article{flex:1 1 195px;display:grid;gap:9px;font-size:14px}
.totals article:first-child{flex-grow:1.6}.totals strong{font-size:25px;font-variant-numeric:tabular-nums}
.totals .primary{background:#2549af;color:white}.primary small{color:#e5ebff}
h3{font-size:16px;margin:0 0 14px}p{margin:12px 0 0}.warn{color:#c94e1c}a{color:#3057da}
</style>
