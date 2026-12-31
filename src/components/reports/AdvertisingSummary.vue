<template>
  <section class="advertising-summary report-summary" aria-label="广告汇总">
    <div class="overview-grid">
      <article class="stat spend">
        <div class="heading"><el-icon><Wallet /></el-icon>广告花费</div>
        <strong>{{ money(summary.ad_spend) }}</strong>
        <div class="caption">平均点击成本 CPC <b>{{ money(summary.cpc) }}</b></div>
      </article>
      <article class="stat sales">
        <div class="heading"><el-icon><Money /></el-icon>广告销售额</div>
        <strong>{{ money(summary.sales_7d) }}</strong>
        <div class="caption">广告客单价 <b>{{ money(orderValue) }}</b></div>
      </article>
      <article class="stat efficiency">
        <div class="heading"><el-icon><Aim /></el-icon>ACOS</div>
        <AdvertisingAcos :spend="summary.ad_spend" :sales="summary.sales_7d" />
        <div class="caption">广告回报 ROAS <b>{{ display(summary.roas_7d, 'multiple') }}</b></div>
      </article>
      <article class="conversion wide">
        <div class="heading"><el-icon><DataAnalysis /></el-icon>流量转化</div>
        <div class="flow">
          <div class="stage"><span>曝光</span><strong>{{ display(summary.impressions, 'count') }}</strong></div>
          <div class="rate"><span>点击率 CTR</span><b>{{ display(summary.ctr, 'percent') }}</b></div>
          <div class="stage"><span>点击</span><strong>{{ display(summary.clicks, 'count') }}</strong></div>
          <div class="rate conversion-rate"><span>转化率 CVR</span><b>{{ display(summary.cvr, 'percent') }}</b></div>
          <div class="stage"><span>广告订单</span><strong>{{ display(summary.orders_7d, 'count') }}</strong></div>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { Aim, DataAnalysis, Money, Wallet } from '@element-plus/icons-vue'
import AdvertisingAcos from '@/components/AdvertisingAcos.vue'
import { display, currencyFormatter } from './metrics'

const props = defineProps({ summary: {type:Object,required:true}, currency: {type:String,required:true} })
const money = computed(() => currencyFormatter(props.currency))
const orderValue = computed(() => {
  const { sales_7d, orders_7d } = props.summary
  return orders_7d > 0 && sales_7d != null ? sales_7d / orders_7d : null
})
</script>

<style scoped src="./report-summary.css"></style>
<style scoped>
.spend{--accent:#c66c08;--tint:#fff2da}
.efficiency{--accent:#058760;--tint:#e0f7ef}
.efficiency :deep(.acos-number){font-size:clamp(22px,1.5cqw,32px);line-height:1.15}
.efficiency :deep(.advertising-acos){line-height:1.15;overflow-wrap:anywhere}
.conversion{--accent:#3068dd;--tint:#e7f0ff;display:grid;align-content:center;gap:14px;container-type:inline-size}
.flow{display:grid;grid-template-columns:minmax(0,1.3fr) auto minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:1.5cqw}
.stage,.rate{display:grid;gap:6px;justify-items:center;text-align:center;font-size:13px;color:#536887}
.stage strong{color:#15294a;font-size:clamp(16px,3.15cqw,26px);max-width:100%}
.rate{font-size:12px;min-width:78px;gap:4px;color:#526782}
.rate b{background:#edf3ff;color:#315fc8;padding:4px 14px 4px 9px;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 50%,calc(100% - 9px) 100%,0 100%,7px 50%);min-width:58px;box-sizing:content-box;font-size:13px}
.rate.conversion-rate b{background:#e1f7f0;color:#057359}
@container (max-width:460px){
  .flow{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:12px}
  .stage{grid-row:1}
  .rate{grid-row:2;grid-column:1/3}
  .rate.conversion-rate{grid-column:2/4}
}
@container (max-width:320px){
  .flow{display:flex;flex-direction:column;gap:8px}
  .stage,.rate{display:flex;justify-content:space-between;width:100%;align-items:center}
}
</style>
