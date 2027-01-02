<template>
  <div class="block">
    <div class="line">
      <h3>{{ads?'广告':'经营'}}数据明细</h3>
      <span>{{ads?'日期 › 店铺 › 活动 › 广告组 › 商品':'悬停订单或退款查看各店铺 · 动销 SKU 按店铺和 SKU 去重'}}</span>
      <el-button link type="primary" @click="collapse">全部折叠</el-button>
    </div>
    <div class="scroll">
      <table :class="{interval:query.type!=='daily',expandedRows:visible.some(node=>node.depth>0),ads}">
        <thead><tr>
          <th>{{ads?'日期 / 店铺':'周期'}}</th><th v-if="showCheck" class="check-column">发货费用核对</th>
          <th v-for="[key,label] in metrics" :key="key">
            <el-tooltip v-if="key==='refund_rate'" content="退款金额 ÷ 销售额。按当前行合计计算，销售额为零或负数时显示 —。" placement="top">
              <span class="rate-label">{{label}}</span>
            </el-tooltip>
            <template v-else>{{label}}</template>
          </th>
        </tr></thead>
        <tbody>
          <template v-for="node in visible" :key="node.id">
            <tr v-if="node.control" class="control"><td :colspan="metrics.length+(showCheck?2:1)">
              <div v-if="node.branch.busy">正在加载…</div>
              <div v-else-if="node.branch.error">{{node.branch.error}} <el-button link type="primary" @click="fetchChildren(node.parent,node.branch.page)">重试</el-button></div>
              <div v-else-if="!node.branch.items.length">该层暂无明细</div>
              <el-pagination v-else small :current-page="node.branch.page" :page-size="childSize" :total="node.branch.total" layout="total, prev, pager, next" @current-change="fetchChildren(node.parent,$event)" />
            </td></tr>
            <tr v-else :class="{root:!node.depth,open:node.branch?.open,expandable:node.next}" @click="toggle(node)">
              <td class="period" :class="{recent:!node.depth && latestRow===node.row.start}" :style="{'--indent':node.depth*12+'px'}">
                <component :is="node.next?'button':'div'" :aria-expanded="node.next?!!node.branch?.open:undefined" class="identity" :title="node.label" @click.stop="toggle(node)">
                  <el-icon v-if="node.next" :class="{expanded:node.branch?.open}"><ArrowRight/></el-icon>
                  <ShopLabel v-if="node.depth===1" :row="node.row"/>
                  <span v-else>{{node.label}}</span>
                </component>
                <small v-if="node.depth<2 && (node.row.days!==node.row.expected || (!node.depth && ads))">{{coverage(node.row)}}</small>
                <small v-if="!ads && !showCheck && node.row.partial" class="warn">{{node.row.partial}} 份待核实</small>
                <small v-if="node.depth>1">{{node.row.code}}
                  <el-button v-if="!node.row.archive && !node.ancestors.archive && node.row.code" link type="primary" v-bind="trendVisit(node)" @click.stop="trend(node)">看趋势</el-button>
                </small>
              </td>
              <td v-if="showCheck" class="check-column">
                <BusinessCheck v-if="node.row.days" :row="node.row"/>
                <span v-else class="warn">暂无日报</span>
              </td>
              <td v-for="[key,,type] in metrics" :key="key" :class="key">
                <AdvertisingAcos v-if="key==='acos_7d' && node.row.ad_spend!=null" :spend="node.row.ad_spend" :sales="node.row.sales_7d"/>
                <el-tag v-else-if="key==='gross_profit_rate' && node.row[key]!=null" size="small" :type="rateTag(node.row[key])">{{(node.row[key]*100).toFixed(1)}}%</el-tag>
                <ReportOrderCell v-else-if="!ads && (key==='order_count' || key==='refund_amount') && node.row[key]!=null"
                  :row="node.row" :metric="key" :currency="query.currency" :branch="node.branch" :page-size="childSize"
                  @load="fetchChildren(node,$event,node.branch?.open ?? false)"/>
                <span v-else-if="!ads && !type && node.row[key]!=null" :class="{loss:node.row[key]<0}">{{currencyPrefix}}{{display(node.row[key])}}</span>
                <template v-else>{{display(node.row[key],type)}}</template>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
      <el-empty v-if="!rows.length" description="暂无可统计的数据" :image-size="70"/>
    </div>
    <el-pagination v-if="rows.length" class="pages" :current-page="page" :page-size="size" :total="rows.length" :page-sizes="sizes" layout="total, sizes, prev, pager, next" @size-change="emit('update:size',$event); page=1; collapse()" @current-change="page=$event; collapse()"/>
  </div>
</template>

<script setup>
import { computed, ref, reactive, onBeforeUnmount } from 'vue'
import { ArrowRight } from '@element-plus/icons-vue'
import { api } from '@/services/api'
import { provideVisitMarks } from '@/composables/workspace/useVisitMarks'
import ReportOrderCell from './ReportOrderCell.vue'
import { apiPath, display, periodLabel } from './metrics'
import AdvertisingAcos from '@/components/AdvertisingAcos.vue'
import BusinessCheck from './BusinessCheck.vue'
import ShopLabel from './ShopLabel.vue'
const emit=defineEmits(['trend','update:size'])
function trendVisit({ancestors:a,row:r}){
  return visit(['trend',a.start_date,a.end_date,a.shop_id,r.campaign_id ?? a.campaign_id,r.ad_group_id ?? a.ad_group_id,r.asin,r.code],{row:a.start_date})
}
function trend(node){
  const params={...node.ancestors}
  for(const key of ['campaign_id','ad_group_id','asin'])if(node.row[key])params[key]=node.row[key]
  emit('trend',{label:node.label,params})
}
const props=defineProps({rows:Array,metrics:Array,query:Object,ads:Boolean,size:Number,sizes:Array})
const currencyPrefix=computed(()=>props.query.currency==='USD'?'$':props.query.currency+' ')
const showCheck=computed(()=>!props.ads && props.query.type==='daily')
const rateTag=rate=>rate>=0.3?'success':rate>=0.15?'primary':rate>=0.05?'warning':'danger'
const page=ref(1),childSize=10
const branches=reactive(new Map())
// 新查询重建表格时重置，翻页、折叠和切换页签保留。
const { latestRow, visit } = provideVisitMarks()
const levels=['shop','campaign','ad_group','asin']
const coverage=r=>!r.days?'暂无日报':r.days!==r.expected?'已有 '+r.days+' / '+r.expected+' 份日报':r.stores+' 家店铺'
const visible=computed(()=>{
  const flat=[]
  function add(row,depth,id,ancestors){
    const branch=branches.get(id)
    const next=row.archive?'legacy':depth===0?'shop':props.ads && !row.leaf?levels[depth]:null
    const node={row,depth,id,branch,next,ancestors,label:depth?row.label || row.shop_name:periodLabel(row)}
    flat.push(node)
    if(!branch?.open)return
    if(!branch.busy && !branch.error)branch.items.forEach((child,index)=>add(child,depth+1,id+'/'+branch.page+'-'+index,branch.params))
    if(row.legacy && !branch.busy && !branch.error && branch.page===1)
      add({archive:true,label:'未归组商品 · 仅核对',code:'可能与商品明细重叠，未加总'},2,id+'/legacy',{...branch.params,archive:true})
    if(branch.busy || branch.error || (!branch.items.length && !row.legacy) || branch.total>childSize)
      flat.push({id:id+'/more',control:true,parent:node,branch})
  }
  props.rows.slice((page.value-1)*props.size,page.value*props.size).forEach(r=>add(r,0,r.start,props.query))
  return flat
})
function toggle(node){
  if(!node.next)return
  if(node.branch)node.branch.open=!node.branch.open
  else fetchChildren(node,1)
}
// 悬浮查看与行展开共用店铺分页及请求，悬浮不改变展开状态。
async function fetchChildren(node,number,open=true){
  const {row,id,ancestors}=node
  const current=branches.get(id)
  if(current?.page===number && current.busy)return
  current?.abort.abort()
  for(const [key,value] of branches)if(key.startsWith(id+'/')){value.abort.abort();branches.delete(key)}
  const params={...ancestors,level:node.next,page:number,page_size:childSize}
  if(!node.depth)Object.assign(params,{start_date:row.start,end_date:row.end})
  for(const k of ['shop_id','campaign_id','ad_group_id'])if(row[k]!=null)params[k]=row[k]
  const branch=reactive({params,open,busy:true,items:[],page:number,abort:new AbortController()})
  branches.set(id,branch)
  try{
    const {data}=await api.get(apiPath(props.ads),{params,signal:branch.abort.signal})
    branch.items=data.data.list
    branch.total=data.data.total
  }catch(e){branch.error=e.response?.data?.message || '明细加载失败'}
  finally{branch.busy=false}
}
function collapse(){
  for(const branch of branches.values())branch.abort.abort()
  branches.clear()
}
onBeforeUnmount(collapse)
</script>

<style scoped>
.scroll{overflow-x:auto;overflow-y:hidden;scrollbar-width:thin}
table{--period-width:160px}
table.interval{--period-width:224px}
table.expandedRows{--period-width:218px}
table.ads.expandedRows{--period-width:248px}
table{border-spacing:0;width:100%;font-size:13px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
th,td{padding:13px 14px;min-width:74px;border-bottom:1px solid #e9eef6}
th{position:sticky;top:0;z-index:2;background:#f4f7fc;color:#586d8b;font-weight:500}
th:first-child,td.period{position:sticky;left:0;text-align:left;box-sizing:border-box;width:var(--period-width);min-width:var(--period-width);max-width:var(--period-width);z-index:1}
td.period{padding-left:calc(14px + var(--indent))}
td.period.recent::before{content:'';position:absolute;left:2px;top:50%;transform:translateY(-50%);width:3px;height:22px;border-radius:3px;background:#8951c3}
.period small{white-space:normal;overflow-wrap:anywhere}
.period .shop-label{min-width:0}
.period :deep(.shop-label span:last-child){flex-shrink:0}
th:first-child{z-index:3}
tr{--row:#f8faff}
.root{--row:white;font-weight:600}
td{background:var(--row)}
.expandable{cursor:pointer}
.expandable:hover,.open{--row:#eef4ff}
.identity{border:none;padding:0;background:none;color:inherit;font:inherit;display:flex;gap:8px;align-items:center;max-width:100%;cursor:inherit}
.identity span{overflow:hidden;text-overflow:ellipsis}
.identity i{flex-shrink:0;transition:transform .16s;color:#5073ce}
.expanded{transform:rotate(90deg)}
small{display:block;font-size:12px;color:#70819a;margin-top:5px;font-weight:400}
.check-column{min-width:150px;text-align:center;font-weight:400}
th.check-column{font-weight:500}
.rate-label{cursor:help;border-bottom:1px dotted currentColor}
td.gross_profit span{color:#10b981;font-weight:600}
td.gross_profit .loss{color:#ef4444}
td.fba_fees,td.platform_fees{color:#8995a9}
td.order_count,td.sku_count{min-width:48px}
.warn{color:#a56105}
.control td{position:static;padding:8px 20px;color:#677890}
.control td>div{position:sticky;left:14px;width:fit-content}
.pages{justify-content:flex-end;overflow:auto;padding:16px 0 0}
@media(max-width:760px){table.interval,table.expandedRows,table.ads.expandedRows{--period-width:190px}.root .identity{white-space:normal;text-align:left}.pages{justify-content:start}}
</style>
