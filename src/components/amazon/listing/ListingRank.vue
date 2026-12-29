<template>
  <el-dialog :model-value="true" :title="'BSR 趋势 · ' + row.sku" width="min(1040px,90vw)" append-to-body @close="emit('close')" @opened="buildBsrTrendChart">
    <div v-loading="loading" style="min-height:330px">
      <div v-if="bsrTrendData?.trend?.dates?.length" ref="bsrTrendChartRef" style="width:100%;height:48vh"></div>
      <el-empty v-else-if="!loading" :description="error || '本站暂无排名数据'"/>
    </div>
  </el-dialog>
</template>
<script setup>
import { onBeforeUnmount, onMounted, ref, nextTick } from 'vue'
import * as echarts from 'echarts'
import { getAmazonListingBsrTrend } from '@/services/api'
const props=defineProps({row:Object})
const emit=defineEmits(['close'])
const bsrTrendData=ref(null), bsrTrendChartRef=ref(null), loading=ref(true), error=ref('')
const formatNumber=value=>Number(value).toLocaleString()
let bsrTrendChart
function resize(){bsrTrendChart?.resize()}
onMounted(async()=>{
  window.addEventListener('resize',resize)
  try{
    const {data}=await getAmazonListingBsrTrend(props.row.sku,props.row.shop_id)
    bsrTrendData.value=data.data
    await nextTick()
    if(bsrTrendChartRef.value?.clientWidth)buildBsrTrendChart()
  }catch(e){error.value=e.response?.data?.message || '读取排名失败'}
  finally{loading.value=false}
})
onBeforeUnmount(()=>{window.removeEventListener('resize',resize);bsrTrendChart?.dispose()})
const buildBsrTrendChart = () => {
  if (!bsrTrendChartRef.value) return
  const trend = bsrTrendData.value?.trend
  if (!trend || !trend.dates || trend.dates.length === 0) return

  if (bsrTrendChart) {
    bsrTrendChart.dispose()
  }
  bsrTrendChart = echarts.init(bsrTrendChartRef.value)

  const dates = trend.dates
  const parentName = trend.categories?.parent || '大类目'
  const subName = trend.categories?.sub || '子类目'
  const parentData = (trend.parent || []).map(item => item?.rank ?? null)
  const subData = (trend.sub || []).map(item => item?.rank ?? null)
  const hasSubData = subData.some(v => v !== null && v !== undefined)

  // 分别计算两条线的 Y 轴范围
  const parentRanks = parentData.filter(v => v !== null && v !== undefined)
  const subRanks = subData.filter(v => v !== null && v !== undefined)
  const parentMin = parentRanks.length ? Math.min(...parentRanks) : 0
  const parentMax = parentRanks.length ? Math.max(...parentRanks) : 0
  const subMin = subRanks.length ? Math.min(...subRanks) : 0
  const subMax = subRanks.length ? Math.max(...subRanks) : 0
  const parentPadding = Math.max(Math.round((parentMax - parentMin) * 0.1), 1)
  const subPadding = Math.max(Math.round((subMax - subMin) * 0.1), 1)

  const series = []

  series.push({
    name: parentName,
    type: 'line',
    yAxisIndex: 0,
    data: parentData,
    smooth: true,
    connectNulls: false,
    symbol: 'circle',
    symbolSize: 6,
    lineStyle: { width: 2.5, color: '#667eea', type: 'dashed' },
    itemStyle: { color: '#667eea', borderWidth: 1, borderColor: '#fff' }
  })

  if (hasSubData) {
    series.push({
      name: subName,
      type: 'line',
      yAxisIndex: 1,
      data: subData,
      smooth: true,
      connectNulls: false,
      symbol: 'emptyCircle',
      symbolSize: 8,
      lineStyle: { width: 3, color: '#67c23a' },
      itemStyle: { color: '#67c23a', borderWidth: 2, borderColor: '#fff' }
    })
  }

  const option = {
    color: ['#667eea', '#67c23a'],
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        let html = `<div style="font-weight:600;margin-bottom:4px;">${params[0]?.name || ''}</div>`
        params.forEach(param => {
          const rank = param.value
          const color = param.color
          const name = echarts.format.encodeHTML(param.seriesName)
          html += `<div style="display:flex;align-items:center;gap:6px;">`
          html += `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};"></span>`
          if (rank !== null && rank !== undefined) {
            html += `<span>${name}: #${formatNumber(rank)}</span>`
          } else {
            html += `<span style="color:#999;">${name}: 数据缺失</span>`
          }
          html += `</div>`
        })
        return html
      }
    },
    legend: {
      data: series.map(s => s.name),
      bottom: 0,
      itemGap: 20
    },
    grid: { left: 70, right: hasSubData ? 80 : 24, top: 30, bottom: 50 },
    xAxis: {
      type: 'category',
      data: dates,
      boundaryGap: false,
      axisLabel: { color: '#666', rotate: 30, fontSize: 11 }
    },
    yAxis: [
      {
        type: 'value',
        inverse: true,
        name: parentName,
        min: Math.max(parentMin - parentPadding, 0),
        max: parentMax + parentPadding,
        position: 'left',
        axisLine: { show: true, lineStyle: { color: '#667eea' } },
        axisLabel: {
          color: '#667eea',
          formatter: (value) => formatNumber(value)
        },
        splitLine: { lineStyle: { color: '#f0f0f0' } }
      },
      hasSubData ? {
        type: 'value',
        inverse: true,
        name: subName,
        min: Math.max(subMin - subPadding, 0),
        max: subMax + subPadding,
        position: 'right',
        offset: 0,
        axisLine: { show: true, lineStyle: { color: '#67c23a' } },
        axisLabel: {
          color: '#67c23a',
          formatter: (value) => formatNumber(value)
        },
        splitLine: { show: false }
      } : null
    ].filter(Boolean),
    series
  }

  bsrTrendChart.setOption(option)
}
</script>
