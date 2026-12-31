<template>
  <section class="block">
    <div class="line">
      <h3>{{ads?'广告':'经营'}}趋势</h3>
      <slot/>
      <el-select v-model="metric" style="width:140px;margin-left:auto" aria-label="趋势指标">
        <el-option v-for="[key,name] in choices" :key="key" :value="key" :label="name"/>
      </el-select>
    </div>
    <div ref="host" class="graph"/>
  </section>
</template>
<script setup>
import {ref,computed,onMounted,onBeforeUnmount,watch} from 'vue'
import {init,use} from 'echarts/core'
import {LineChart} from 'echarts/charts'
import {GridComponent,TooltipComponent} from 'echarts/components'
import {CanvasRenderer} from 'echarts/renderers'
import {display,periodLabel} from './metrics'
use([LineChart,GridComponent,TooltipComponent,CanvasRenderer])
const props=defineProps({rows:Array,metrics:Array,ads:Boolean})
const host=ref(),metric=ref(props.metrics[0][0])
const choices=computed(()=>props.metrics.filter(([k])=>k!=='sku_count'))
let chart,observer
function draw(){
  if(!chart)return
  const [key,name,type]=choices.value.find(([k])=>k===metric.value)
  chart.setOption({
    animationDuration:220,grid:{left:8,right:18,bottom:10,top:16,containLabel:true},
    tooltip:{trigger:'axis',confine:true,renderMode:'richText',formatter:points=>{
      const r=props.rows[points?.[0]?.dataIndex]
      if(!r)return ''
      return periodLabel(r)+'\n'+name+'   '+display(r[key],type)+(r.days<r.expected?'\n日报未齐':'')
    }},
    xAxis:{type:'category',boundaryGap:false,data:props.rows.map(r=>r.start),axisTick:{show:false},axisLabel:{hideOverlap:true,color:'#7586a0'},axisLine:{lineStyle:{color:'#dfe7f3'}}},
    yAxis:{type:'value',axisLabel:{color:'#7586a0',formatter:v=>type==='percent'?+(v*100).toFixed(2)+'%':v.toLocaleString('zh-CN')},splitLine:{lineStyle:{color:'#edf1f7'}}},
    series:[{type:'line',name,data:props.rows.map(r=>r[key]??null),showSymbol:props.rows.length<60,symbolSize:6,color:'#3865dd',areaStyle:{color:'#e9f0ff'}}]
  },true)
}
onMounted(()=>{
  chart=init(host.value)
  observer=new ResizeObserver(()=>chart?.resize())
  observer.observe(host.value)
  draw()
})
watch([metric,()=>props.rows],draw)
onBeforeUnmount(()=>{observer?.disconnect();chart?.dispose();chart=null})
</script>
<style scoped>.graph{height:clamp(192px,24vh,320px)}</style>
