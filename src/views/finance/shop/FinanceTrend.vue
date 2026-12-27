<template>
  <section>
    <div class="trend-head"><b>收支趋势</b>
      <el-radio-group v-model="unit" size="small"><el-radio-button label="日"/><el-radio-button label="月"/></el-radio-group>
    </div>
    <div ref="target" style="height:285px"/>
  </section>
</template>
<script setup>
import { ref, watch, onMounted, onBeforeUnmount, onActivated } from 'vue'
import * as charts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { money } from '@/services/finance/shopFinance'
charts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])
const props = defineProps({ rows: Array, byTransaction: Boolean })
const unit = ref(props.rows.length > 90 ? '月' : '日')
const target = ref()
let chart, observer
function render () {
  if (!chart) return
  const keys = props.byTransaction ? ['earnings','fees','other','net'] : ['income','expenses','net']
  const labels = props.byTransaction ? ['收益','亚马逊服务收费和费用','其他','净收入'] : ['正向入账','负向入账','净收入']
  const data = new Map()
  for (const day of props.rows) {
    const name = day.name.slice(0, unit.value === '日' ? 10 : 7)
    const row = data.get(name) || keys.map(() => 0)
    keys.forEach((key, i) => { row[i] += Math.round(Number(day[key]) * 1e6) })
    data.set(name, row)
  }
  chart.setOption({
    color: props.byTransaction ? ['#42b89b', '#f89465', '#9773cf', '#365ae2'] : ['#42b89b', '#f89465', '#365ae2'],
    grid: { left: 16, bottom: 10, top: 54, right: 16, containLabel: true },
    legend: { top: 4 }, tooltip: { trigger: 'axis', valueFormatter: money },
    xAxis: { type: 'category', data: [...data.keys()] }, yAxis: { type: 'value' },
    series: labels.map((name, i) => ({
      type: keys[i] === 'net' ? 'line' : 'bar', name, barMaxWidth: 28,
      data: [...data.values()].map(v => v[i] / 1e6)
    }))
  })
}
watch([unit, () => props.rows], render)
onMounted(() => {
  chart = charts.init(target.value)
  render()
  observer = new ResizeObserver(() => chart.resize())
  observer.observe(target.value)
})
onActivated(() => chart?.resize())
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose() })
</script>
<style scoped>
.trend-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px }
</style>
