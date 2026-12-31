<template>
  <section class="bridge">
    <div class="meta">
      <b>全部订单 · {{ params.currency }}</b>
      <span>经营按购买日，财务按原交易日。放款和提现不重复计入。</span>
      <span>站点已结束至 {{ data.clock.closed }} · 日报截至 {{ data.clock.latest || '暂无' }}</span>
    </div>
    <el-alert v-if="issues.length" type="warning" :closable="false" show-icon :title="issues.join('。')">
      <el-button v-if="data.unknown" link type="primary" v-bind="sourceIndicator({unknown:true})" @click="sources.open({label:'待核对流水',unknown:true})">查看未计入的流水</el-button>
    </el-alert>
    <div class="totals">
      <article><span>经营利润加回采购和头程</span><strong>{{ data.report_count ? money(data.opening) : '—' }}</strong>
        <small v-if="data.report_count">利润 {{ money(data.profit) }} ＋ 采购 {{ money(data.product) }} ＋ 头程 {{ money(data.headway) }}</small>
        <small v-else>所选期间尚无经营日报</small>
      </article>
      <article><span>口径调整合计</span><strong>{{ data.report_count ? signed(data.delta) : '—' }}</strong><small>只比较已生成日报的 {{ data.report_count }} 天</small></article>
      <article class="primary"><span>平台净收入 · 全部订单</span><strong>{{ money(data.finance) }}</strong><small>全期已入账，含待释放款</small></article>
      <article><span>未解释差额</span><strong :class="{warn:hasGap}">{{ data.report_count || hasGap ? money(data.residual) : '—' }}</strong>
        <small>{{ data.day_differences ? data.day_differences+' 天存在差额，请查看每日核对' : hasGap ? '请核对账本汇总' : '仅核对已入库数据，暂估金额可能更新' }}</small></article>
    </div>
    <div v-if="data.unreported" class="pending">
      <div><b>{{ data.unreported }} 天未出日报</b> · 平台净额 <b>{{ signed(data.awaiting) }} {{ params.currency }}</b> 已计入全期平台净收入，暂不计入口径调整。
        <small v-if="params.end>data.clock.closed">所选日期包含尚未结束的站点日。</small></div>
      <el-button v-if="data.clock.latest>=params.start && data.clock.latest<params.end" type="primary" plain
        @click="$emit('cutoff',data.clock.latest)">只看到 {{ data.clock.latest }}</el-button>
    </div>
    <div class="card">
      <div class="heading"><h3>差额构成</h3><small>点击项目查看流水与经营来源。仓储费按扣款日统计，已合并更正和冲正。</small></div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>分类</th><th>项目</th><th>经营净额</th><th>平台净收入</th><th v-if="data.unreported">其中未出日报</th>
            <th>调整额</th><th>其中跨期</th><th>其余差异</th>
          </tr></thead>
          <tbody v-for="group in groups" :key="group.name">
            <tr v-for="(row,index) in group.items" :key="row.key">
              <th v-if="index===0" scope="rowgroup" :rowspan="group.items.length">{{ group.name }}</th>
              <td class="label"><button :class="{warn:row.key==='unclassified'}" v-bind="sourceIndicator(row)" @click="sources.open(row)">{{ row.label }} <span aria-hidden="true">›</span></button></td>
              <td>{{ data.report_count ? money(row.business) : '—' }}</td><td>{{ money(row.finance) }}</td>
              <td v-if="data.unreported" class="muted">{{ signed(row.awaiting) }}</td>
              <td class="amount">{{ data.report_count ? signed(row.delta) : '—' }}</td>
              <td>{{ data.report_count ? signed(row.timing) : '—' }}</td><td>{{ data.report_count ? signed(row.other) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details>
        <summary>如何看调整额与跨期差异</summary>
        <p>调整额 = 平台净收入 − 未出日报日期的平台净额 − 经营净额。跨期只看发货和退款，按入账和购买分属不同期间的净额计算。其余差异包含金额组成和未匹配记录。</p>
        <p>经营扣除配送基础费，平台返还的 FBA 配送费优惠单列。广告按投放日与平台扣款日分别统计。经营只扣已释放退款，财务按原交易日记录退款。<span v-if="Number(data.deferred_refund)">全期退款中待释放净额为 {{ money(data.deferred_refund) }}。</span></p>
        <p v-if="Number(data.ads_gap)">店铺活动广告费比 SKU 商品广告费{{ data.ads_gap>0?'多':'少' }} {{ money(Math.abs(data.ads_gap)) }}，差额未摊给商品或人员。</p>
      </details>
    </div>
    <FinanceBridgeDays class="card" :params="params" :data="data" @open="sources.open($event)"/>
    <FinanceBridgeSources ref="sources" :params="params"/>
  </section>
</template>
<script setup>
import { useFinanceVisits } from './useFinanceVisits'
import { ref, computed } from 'vue'
import { money } from '@/services/finance/shopFinance'
import FinanceBridgeDays from './FinanceBridgeDays.vue'
import FinanceBridgeSources from './FinanceBridgeSources.vue'
const props=defineProps({params:Object,data:Object})
defineEmits(['cutoff'])
const { sourceIndicator } = useFinanceVisits(props)
const sources=ref()
const signed=v=>(Number(v)>0?'+':'')+money(v)
const hasGap=computed(()=>Boolean(props.data.day_differences || Number(props.data.residual)))
const sectionKeys = {
  '订单与退款':['shipment','estimate','refund'],
  '配送与广告':['fba_credit','ads'],
  '仓储费用':['storage','aged'],
  '店铺与库存':['subscription','disposal','removal','inbound','liquidation','reimbursement']
}
const groups=computed(()=>{
  const grouped=new Map()
  for (const row of props.data.categories) {
    const name=Object.keys(sectionKeys).find(k=>sectionKeys[k].includes(row.key)) || '其他与待核对'
    if (!grouped.has(name)) grouped.set(name,[])
    grouped.get(name).push(row)
  }
  return Array.from(grouped,([name,items])=>({name,items}))
})
const issues=computed(()=>{
  const d=props.data, list=[]
  if (Number(d.pending)) list.push(d.pending+' 件仍为暂估')
  if (Number(d.missing)) list.push(d.missing+' 件缺价未计销售额')
  if (Number(d.unassigned)) list.push('未归属 SKU 的退款 '+money(d.unassigned))
  if (d.unchecked) list.push(d.unchecked+' 天缺少核对依据')
  if (d.queued) list.push(d.queued+' 天待重算或生成')
  if (d.ads_missing) list.push(d.ads_missing+' 天缺少广告报告')
  if (d.missing_order) list.push(d.missing_order+' 笔发货或退款找不到本地订单')
  if (d.categories.some(r=>r.key==='unclassified')) list.push('有待分类费用，金额已计入平台净收入')
  if (Number(d.unknown)) list.push(d.unknown+' 行流水状态待核对，未计入平台净收入')
  if (Number(d.unmatched)) list.push('存在未匹配的释放记录')
  if (hasGap.value) list.push('存在未解释差额，请检查明细')
  const events=d.progress.events
  if (!events?.covered_to || props.params.end>=events.covered_to.slice(0,10) || props.params.start<events.covered_from?.slice(0,10) || events.issue) list.push('流水覆盖可能不完整')
  return list
})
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
.bridge{grid-template-columns:minmax(0,1fr)}
.heading,.pending{display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap}
.heading{margin-bottom:14px}.heading h3{margin:0}
.pending{padding:12px 18px;background:#edf4ff;border-radius:10px;color:#2852a6;justify-content:space-between;line-height:1.7}
.pending small{margin-left:8px}
.table-wrap{overflow:auto}
table{width:100%;border-collapse:collapse;font-size:13px;white-space:nowrap;text-align:right}
td,th{padding:10px 12px;border-bottom:1px solid #ecf0f7}
thead th{background:#f5f7fb;color:#4b5d79}
thead th:nth-child(-n+2),tbody th,.label{text-align:left}
tbody th{color:#4b5d79;background:#fafbfd;width:11%;vertical-align:top;padding-top:13px}
tbody tr:hover{background:#f6f9ff}
.label button{color:#2457bd;cursor:pointer;border:0;background:none;padding:3px 0;font:inherit}
.label button.warn{color:#c94e1c}
.label button:hover{text-decoration:underline}.label button span{margin-left:4px}
.amount{font-weight:650}.muted,details{color:#63728b}
details{font-size:13px;margin-top:14px}summary{cursor:pointer;width:fit-content}
@media(max-width:1150px){.totals{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){.totals{grid-template-columns:1fr}}
</style>
