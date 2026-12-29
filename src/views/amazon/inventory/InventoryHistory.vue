<template>
  <section v-loading="loading" class="history">
    <header>
      <div class="item"><strong :title="name">{{ name || '库存记录' }}</strong><small v-if="name">{{ sku }}</small> <slot/></div>
      <div class="dates">
        <el-date-picker v-model="range" type="daterange" size="small" style="max-width:245px" value-format="YYYY-MM-DD"
          :clearable="false" range-separator="至" start-placeholder="起始日期" end-placeholder="结束日期" @change="span=null;load()"/>
        <el-radio-group v-model="span" size="small" @change="load">
          <el-radio-button v-for="n in [30,90,180]" :key="n" :value="n">近 {{ n }} 天</el-radio-button>
        </el-radio-group>
      </div>
    </header>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <p v-else-if="list.length">
      按{{ zoneName }}统计，{{list.length}} 天中有 <b>{{ observed.length }} 天</b>记录了库存。
      <span v-if="observed.length">最近记录为 {{observed.at(-1).day}}，可售 {{observed.at(-1).available}} 件。</span>
      缺少记录的日期留空，0 表示实际为零。
    </p>
    <div ref="plot" class="plot"></div>
    <div class="detail-heading">
      <strong>每日明细</strong>
      <el-radio-group v-model="showAll" size="small" @change="page=1">
        <el-radio-button :value="false">有库存记录的日期 ({{observed.length}})</el-radio-button>
        <el-radio-button :value="true">全部日期 ({{list.length}})</el-radio-button>
      </el-radio-group>
    </div>
    <el-table empty-text="所选日期暂无库存记录" :data="visible" stripe size="small" :default-sort="{prop:'day',order:'descending'}" @sort-change="sort">
      <el-table-column v-for="(label,key) in columns" :key="key" :label="label" :prop="key" :min-width="key==='day'?110:key==='source'?98:key==='change'?111:83" :sortable="key==='source'?false:'custom'" :align="['day','source'].includes(key)?'left':'right'">
        <template #default="{row}">{{ row[key] ?? '—' }}</template>
      </el-table-column>
    </el-table>
    <el-pagination v-if="filtered.length>10" v-model:current-page="page" small :total="filtered.length" :page-size="10" layout="total, prev, pager, next" />
    <p>库存取当日最后一次有效同步，缺失时使用同日库存健康报告。「可售变化」与前一自然日比较，任一天缺记录就显示 —。</p>
  </section>
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import { read, message } from './workspace'
import { init, use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
use([CanvasRenderer, LineChart, GridComponent, LegendComponent, TooltipComponent])
const props=defineProps({shop:Number,sku:String,zone:String,name:String,revision:Number})
const zoneName=computed(()=>props.zone==='America/Los_Angeles'?'美国太平洋时间':(props.zone||'站点当地时间'))
const showAll=ref(false)
const columns={day:'站点日期',available:'可售',inbound:'入库中',reserved:'预留',unsellable:'不可售',change:'可售变化',source:'库存来源'}
const range=ref(null),plot=ref(), list=ref([]), span=ref(90), error=ref(''), loading=ref(false), page=ref(1)
const orderBy=ref('day'), desc=ref(true)
const observed=computed(()=>list.value.filter(x=>x.available!=null))
const filtered=computed(()=>showAll.value?list.value:observed.value)
const visible=computed(()=>{
  const k=orderBy.value
  return [...filtered.value].sort((a,b)=>{
    const x=a[k],y=b[k]
    if(x==null || y==null) return Number(x==null)-Number(y==null)
    return (desc.value?-1:1)*(k==='day'?x.localeCompare(y):Number(x)-Number(y))
  }).slice((page.value-1)*10,page.value*10)
})
function sort({prop,order}){orderBy.value=order?prop:'day';desc.value=order!=='ascending';page.value=1}
let chart, observer, seq=0
async function load(){
  const id=++seq
  loading.value=true; error.value='';list.value=[];page.value=1;chart?.clear()
  try {
    const dates=span.value ? {span:span.value} : {start:range.value[0],end:range.value[1]}
    const rows=await read({shop_id:props.shop,sku:props.sku,part:'history',...dates})
    if (id!==seq) return
    list.value=rows
    if(rows.length)range.value=[rows[0].day,rows.at(-1).day]
    chart.setOption({
      color:['#2f60dd','#159989','#d99128','#d95654'],tooltip:{trigger:'axis',valueFormatter:v=>v==null?'未记录':v+' 件'},legend:{top:4},
      grid:{left:45,right:45,top:46,bottom:30},
      xAxis:{type:'category',data:rows.map(r=>r.day),axisLabel:{formatter:v=>v.slice(5),hideOverlap:true}},
      yAxis:{name:'库存（件）',type:'value',minInterval:1},
      series:['available','inbound','reserved','unsellable'].map(k=>({
        name:columns[k],type:'line',showSymbol:true,symbolSize:5,
        data:rows.map(r=>r[k]??null)
      }))
    })
  } catch(e){if(id===seq)error.value=message(e)} finally {if(id===seq)loading.value=false}
}
watch(()=>[props.shop,props.sku,props.revision],load)
onMounted(()=>{
  chart=init(plot.value)
  observer=new ResizeObserver(()=>chart?.resize())
  observer.observe(plot.value)
  load()
})
onBeforeUnmount(()=>{seq++;observer?.disconnect();chart?.dispose();chart=null})
</script>
<style scoped>
.history{min-width:0;text-align:left;font-variant-numeric:tabular-nums}
.item{min-width:0;flex:1 1 210px}
.item strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px}
.item small{color:#687c97}
.dates,.detail-heading,header{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.detail-heading{margin:16px 0 10px}
p b{color:#3059d5}
p{color:#60738e;font-size:13px;line-height:1.65}
.plot{height:230px}
.el-pagination{margin:14px 0;justify-content:flex-end}
</style>
