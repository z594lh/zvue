<template>
  <section class="business-summary report-summary" aria-label="经营汇总">
    <div class="overview-grid">
      <article class="stat sales">
        <div class="heading"><el-icon><Money /></el-icon>销售额</div>
        <strong>{{ money(summary.total_sales) }}</strong>
        <div class="caption">日均销售额 <b>{{ money(average(summary.total_sales)) }}</b></div>
      </article>

      <article class="expenses wide">
        <div class="cost-heading">
          <div class="heading"><el-icon><Wallet /></el-icon>总成本</div>
          <strong>{{ money(summary.total_cost) }}</strong>
          <span class="cost-ratio">占销售额 {{ display(costRate, 'percent') }}</span>
        </div>
        <div v-if="showBar" class="distribution" aria-hidden="true">
          <span v-for="part in parts" :key="part.key" :style="{background:part.color, width:part.rate*100+'%'}"/>
        </div>
        <div v-else class="empty-bar" />
        <dl class="breakdown">
          <div v-for="part in parts" :key="part.key" class="part">
            <dt><i :style="{background:part.color}"/>{{ part.label }}</dt>
            <dd>{{ money(part.value) }}</dd>
            <dd class="portion">{{ part.rate==null?'—':(part.rate*100).toFixed(1)+'%' }}</dd>
          </div>
        </dl>
      </article>

      <article class="stat profit" :class="{loss:summary.gross_profit<0}">
        <div class="heading"><el-icon><Coin /></el-icon>经营利润</div>
        <strong>{{ money(summary.gross_profit) }}</strong>
        <div class="caption">利润率 <b class="margin">{{ display(summary.gross_profit_rate,'percent') }}</b></div>
      </article>

      <article class="stat orders">
        <div class="heading"><el-icon><ShoppingCart /></el-icon>订单数</div>
        <strong>{{ display(summary.order_count,'count') }}</strong>
        <div class="caption">日均 <b>{{ dailyOrders }} 单</b><span v-if="days"> · 按 {{ days }} 天</span></div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { Money, Wallet, Coin, ShoppingCart } from '@element-plus/icons-vue'
import { display, costItems, currencyFormatter } from './metrics'

const props = defineProps({ summary: {type:Object,required:true}, currency: {type:String,required:true} })
const days = computed(() => props.summary.covered_days)
const money = computed(() => currencyFormatter(props.currency))
const average = value => days.value && value != null ? value / days.value : null
const dailyOrders = computed(() => average(props.summary.order_count)?.toLocaleString('zh-CN', {maximumFractionDigits:1}) ?? '—')
const costRate = computed(() => {
  const {total_cost, total_sales} = props.summary
  return total_sales > 0 && total_cost != null ? total_cost / total_sales : null
})
const parts = computed(() => {
  const total = props.summary.total_cost
  return costItems.map(([key, label, color]) => {
    const value = props.summary[key]
    return {key, label, color, value, rate:total > 0 && value != null ? value / total : null}
  })
})
// 负向冲正和不完整的明细保留原金额，不用面积图误表示。
const showBar = computed(() => {
  if (parts.value.some(item => item.rate == null || item.value < 0)) return false
  const cents = parts.value.reduce((sum, item) => sum + Math.round(item.value * 100), 0)
  return cents === Math.round(props.summary.total_cost * 100)
})
</script>

<style scoped src="./report-summary.css"></style>
<style scoped>
.cost-heading,dt{display:flex;align-items:center}
.cost-ratio,.portion{color:#6a7d99;font-size:12px}
.expenses{--accent:#c66c08;--tint:#fff2da;container-type:inline-size;display:grid;align-content:center;gap:13px}
.cost-heading{gap:12px;flex-wrap:wrap}
.cost-heading strong{font-size:clamp(22px,3.65cqw,30px)}
.cost-ratio{margin-left:auto}
.distribution,.empty-bar{display:flex;border-radius:5px;height:10px;overflow:hidden;background:#edf1f7}
.breakdown{margin:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
dt{gap:5px;font-size:12px;color:#536887}
dt i{width:8px;height:8px;border-radius:3px}
dd{margin:5px 0 0;font-size:clamp(13px,1.92cqw,16px);font-weight:600;overflow-wrap:anywhere}
.portion{margin-top:2px;font-weight:400}
@container (max-width:520px){
  .breakdown{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:12px}
}
@container (max-width:380px){
  .cost-ratio{margin-left:0}
}
</style>
