<template>
  <section class="graphs">
    <article class="wide">
      <div class="bar-title"><h3>消费金额 <small>{{currency}} 按日预估</small></h3>
        <div class="switches">
          <el-radio-group v-if="currencies.length>1" v-model="currency" size="small">
            <el-radio-button v-for="c in currencies" :key="c" :value="c">{{c}}</el-radio-button>
          </el-radio-group>
          <el-segmented v-model="dimension" :options="dims" size="small"/>
        </div>
      </div>
      <div ref="cost" class="plot" v-show="currencies.length"/>
      <section v-if="!currencies.length" class="empty">
        <strong>{{ data.total.calls?'所选范围暂无可计价的请求':'所选范围没有调用记录' }}</strong>
        <span v-if="data.total.calls">发布模型费率后，可对用量完整的历史请求进行补算。</span>
      </section>
    </article>
    <article><h3>API 请求次数 <small>{{num(data.total.calls)}} 次</small></h3><div ref="calls" class="plot"/></article>
    <article><h3>Token 用量 <small>{{num(data.total.input+data.total.output)}}</small></h3><div ref="tokens" class="plot"/></article>
  </section>
</template>
<script setup>
import {ref,computed,onMounted,onBeforeUnmount,watch,nextTick} from 'vue'
import {init,use} from 'echarts/core'
import {BarChart,LineChart} from 'echarts/charts'
import {GridComponent,LegendComponent,TooltipComponent} from 'echarts/components'
import {CanvasRenderer} from 'echarts/renderers'
import {usageScenes as scenes} from './labels'
import {num} from './usageFormat'
use([BarChart,LineChart,GridComponent,LegendComponent,TooltipComponent,CanvasRenderer])
const props=defineProps({data:{type:Object,required:true}})
const dimension=ref('model')
const dims=[{value:'model',label:'模型'},{value:'provider',label:'供应商'},{value:'scene',label:'场景'},{value:'actor',label:'人员'}]
const cost=ref(),calls=ref(),tokens=ref(),currency=ref('')
const currencies=computed(()=>Object.keys(props.data.total.amounts).sort())
let graphs=[],observer
const colors=['#ff893e','#ffc36c','#e46641','#cc8069','#a26238','#ffad8b']
function option(series,unit=''){
  const dates=props.data.days.map(r=>r.date)
  return {
    animationDuration:260,grid:{top:series.length>1?44:18,left:12,right:16,bottom:10,containLabel:true},
    legend:{show:series.length>1,type:'scroll',top:3,right:8,itemWidth:10,itemHeight:9,
      textStyle:{fontSize:11,color:'#627084'}},
    tooltip:{trigger:'axis',confine:true,renderMode:'richText',axisPointer:{type:'shadow'},
      valueFormatter:v=>v==null?'—':(unit?Number(v).toLocaleString('zh-CN',{maximumFractionDigits:10})+' '+unit:num(v))},
    xAxis:{type:'category',data:dates,axisLine:{show:false},axisTick:{show:false},
      axisLabel:{hideOverlap:true,color:'#738098',formatter:d=>d.slice(5).replace('-','/')}},
    yAxis:{type:'value',minInterval:unit?0:1,splitNumber:4,splitLine:{lineStyle:{color:'#e2e7ee'}},
      axisLabel:{color:'#738098',formatter:n=>n>=1000000?+(n/1000000).toFixed(2)+'M':n>=1000?+(n/1000).toFixed(1)+'k':n}},
    series
  }
}
function draw(){
  if(!graphs.length)return
  const {days}=props.data
  const series=props.data.series[dimension.value]
  const cur=currencies.value.includes(currency.value)?currency.value:currencies.value[0]
  currency.value=cur
  const bars=(name,data,color)=>({type:'bar',stack:'total',name,data,barMaxWidth:36,itemStyle:{color}})
  if(cur)graphs[0].setOption(option(series.filter(s=>s.currency===cur).map((s,i)=>
    bars((dimension.value==='scene'?scenes[s.name]:s.name)||s.name,days.map(d=>Number(s.values[d.date]||0)),colors[i%colors.length])),cur),true)
  graphs[1].setOption(option([{name:'请求次数',type:'line',data:days.map(d=>d.calls),showSymbol:days.length===1,
    lineStyle:{width:2},itemStyle:{color:'#397bfd'},areaStyle:{color:'#d7e9ff'}}]),true)
  const buckets=[['cached','缓存命中','#a1dcfc'],['ordinary','普通输入','#57adff'],['write','缓存写入','#9789ed'],['output','输出','#2166eb'],['unsplit','输入未拆分','#b1bac9']]
  graphs[2].setOption(option(buckets.filter(([key])=>key==='unsplit'?props.data.total.no_split:key!=='write'||props.data.total.write)
    .map(([k,label,c])=>bars(label,days.map(d=>k==='unsplit'?d.input-d.known_input:d[k]),c))),true)
  nextTick(resize)
}
function resize(){graphs.forEach(g=>{if(g.getDom()?.clientWidth)g.resize({width:'auto',height:'auto'})})}
onMounted(()=>{
  const nodes=[cost.value,calls.value,tokens.value]
  graphs=nodes.map(n=>init(n,null,{width:n.clientWidth||600,height:n.clientHeight||232}))
  observer=new ResizeObserver(resize)
  nodes.forEach(n=>observer.observe(n))
  draw()
})
watch([()=>props.data,currency,dimension],draw,{flush:'post'})
onBeforeUnmount(()=>{observer?.disconnect();graphs.forEach(g=>g.dispose());graphs=[]})
</script>
<style scoped>
.graphs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
article{min-width:0;padding:19px 18px 12px;border-radius:15px;background:#f6f8fb}
.wide{grid-column:1/-1}
h3{font-size:15px;margin:0;font-weight:600;color:#1d2838}
small{margin-left:6px;font-weight:400;color:#667288}
.bar-title,.switches{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between}
.plot{height:236px;margin-top:10px;overflow:hidden}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:130px;color:#728094;font-size:13px;text-align:center}
.empty strong{color:#46566d}
@media(max-width:850px){.graphs{grid-template-columns:minmax(0,1fr)}article{padding:14px 8px}}
</style>
