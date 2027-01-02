<template>
  <section class="inventory turnover" v-loading="loading">
    <div class="caption">
      <span>基于最近同步的库存 · 销量截至 {{ dates(data.sales_dates) }}（站点日期） · 成本核算日期 {{ dates(data.cost_dates) }}</span>
      <div class="tools">
        <el-select v-model="shopId" filterable clearable placeholder="全部店铺" style="width:215px">
          <el-option v-for="s in shops" :key="s.id" :label="s.shop_name+' · '+marketLabel(s.marketplace_id)" :value="s.id"/>
        </el-select>
        <el-button v-if="access.policy && shopId" @click="policy={sku:'',shop_id:shopId}">店铺策略</el-button>
        <el-button v-if="access.generate && (shopId || data.can_generate_all)" title="按最近库存重新核算成本和周转，不发送预警" :loading="generating" @click="rebuild">重新生成周转报表</el-button>
        <el-button :icon="Refresh" @click="load">刷新</el-button>
      </div>
    </div>
    <el-alert v-if="error" type="error" :title="error" :closable="false"/>
    <el-alert v-if="data.stale_shops?.length" type="warning" :closable="false"
      :title="data.stale_shops.join('、')+' 的库存尚无全量同步记录、超过 3 小时未全量更新或最近同步失败。补货前请先核对库存。'"/>
    <el-alert v-if="counts.missing" type="warning" :title="counts.missing+' 个 SKU 本次未返回，已排除，请到库存管理核对'" :closable="false"/>
    <div class="summary">
      <div><small>可售库存 · 件</small><b>{{fmt(data.totals?.available)}}</b><small>{{counts.all||0}} 个 SKU</small></div>
      <div><small>{{data.totals?.unpriced && data.totals?.value!=null?'已核实货值':'可售货值'}} · USD</small><b>{{fmt(data.totals?.value,2)}}</b><small>{{data.totals?.unpriced ? data.totals.unpriced+' 项成本未核实，未计入' : '按采购和头程成本估算'}}</small></div>
      <div><small>建议补货 · 件</small><b>{{fmt(data.totals?.suggested)}}</b><small>已扣除已发未收数量</small></div>
      <div class="distribution">
        <strong>可售天数分布 · SKU</strong>
        <div class="strip"><i v-for="b in buckets" :key="b.label" :style="{flex:b.n,background:b.color}" :title="b.label+' · '+b.n"/></div>
        <div class="legend"><span v-for="b in buckets" :key="b.label"><i :style="{background:b.color}"/>{{b.label}} <strong>{{b.n}}</strong></span></div>
      </div>
    </div>
    <div class="panel">
      <nav>
        <button v-for="(label,key) in views" :key="key" :class="{selected:q.view===key}" @click="changeView(key)">{{label}}</button>
        <span class="muted" v-if="q.view==='age'">按各商品库龄快照统计，缺失显示 —</span>
        <span class="muted" v-else-if="q.view==='replenishment'">补货前请核对计划中和已采购数量</span>
        <span v-else class="muted">可售天数按现货和策略日均销量计算</span>
      </nav>
      <div class="search">
        <el-input v-model="word" :prefix-icon="Search" clearable placeholder="商品名称、SKU、ASIN" style="width:270px" @keyup.enter="search" @clear="search"/>
        <el-select v-model="q.filter" clearable placeholder="筛选商品" style="width:172px" @change="first">
          <el-option v-for="(label,key) in filters" :key="key" :label="label" :value="key"/>
        </el-select>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button text @click="reset">重置</el-button>
        <el-popover trigger="click" width="330" placement="bottom-end">
          <template #reference><el-button style="margin-left:auto" :icon="Operation">显示列</el-button></template>
          <el-checkbox-group v-model="columns" :min="1" class="inv-columns" @change="changedColumns">
            <el-checkbox v-for="k in choices" :key="k" :value="k">{{labels[k]}}</el-checkbox>
          </el-checkbox-group>
          <el-button link type="primary" @click="columns=defaults[q.view].slice();changedColumns()">恢复默认</el-button>
        </el-popover>
      </div>
      <div class="segments">
        <button v-for="(label,key) in risks" :key="key" :class="{selected:q.status===key}" @click="q.status=key;first()">
          <i v-if="key!=='all'" :class="key"/>{{label}} <small>{{counts[key]||0}}</small>
        </button>
        <span class="muted">汇总和分布按店铺及搜索词统计</span>
      </div>
      <el-table ref="table" :key="q.view" :data="data.list||[]" :row-key="identity" max-height="620" empty-text="没有符合条件的商品" @sort-change="sort">
        <el-table-column fixed label="商品 / SKU" min-width="250">
          <template #default="{row:r}">
            <div class="identity">
              <strong :title="r.product_name">{{r.product_name}}</strong>
              <div class="codes"><ShopLabel :row="r"/><span>{{r.sku}}</span><span>{{r.asin}}</span></div>
            </div>
          </template>
        </el-table-column>
        <el-table-column v-for="k in choices.filter(k=>columns.includes(k))" :key="k" :prop="k" :label="labels[k]" align="right" sortable="custom" :min-width="width(k)">
          <template #header><span :title="tips[k]">{{labels[k]}}</span></template>
          <template #default="{row:r}">
            <span :class="{bold:k==='suggested_replenish',danger:(k==='cover'&&r.urgent)||(k==='gap'&&r.gap>0)}"
                  :title="['unit_cost','inventory_value'].includes(k)&&r.cost_time?'成本更新 '+r.cost_time.replace('T',' '):''">{{ display(r,k) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" fixed="right" align="center" width="100">
          <template #default="{row:r}">
            <span :title="classification(r)" :class="['state',r.stock_status,{urgent:r.urgent}]">{{r.urgent?'紧急缺货':risks[r.stock_status]}}</span>
            <small v-if="q.view==='replenishment' && r.stock_status!=='exception' && (r.new_item||r.empty_days||r.promo)" class="flag">{{r.new_item?'新品':r.empty_days?'曾断货':'含促销'}} · 需复核</small>
          </template>
        </el-table-column>
        <el-table-column v-if="access.inventory" label="操作" fixed="right" align="center" :width="access.policy?116:80">
          <template #default="{row:r}">
            <button class="link" v-bind="visit(['turnover',r.shop_id,r.marketplace_id,r.sku])" @click="detail=r">详情</button>
            <button v-if="access.policy && r.catalog_state==='active'" class="link" @click="policy=r">策略{{r.custom?'·':''}}</button>
          </template>
        </el-table-column>
      </el-table>
      <footer>
        <span>共 {{data.total || 0}} 个 SKU</span>
        <el-pagination v-model:current-page="q.page" v-model:page-size="q.page_size" :page-sizes="pageSizes" :total="data.total||0" layout="sizes, prev, pager, next, jumper" @change="load"/>
      </footer>
    </div>
    <InventoryDetail v-if="detail" :shop="detail.shop_id" :row="detail" :zone="detail.zone" :inbound="access.inbound" financial :initial="q.view==='age'?'age':'stock'" @close="detail=null"/>
    <InventoryPolicy v-if="policy" :sku="policy.sku" :shop="policy.shop_id" @close="policy=null" @saved="policy=null;load()"/>
  </section>
</template>
<script setup>
import {computed,reactive,ref,watch,onMounted,onBeforeUnmount,onDeactivated,defineAsyncComponent} from 'vue'
import {Search,Refresh,Operation} from '@element-plus/icons-vue'
import {ElMessage} from 'element-plus'
import {usePageSize} from '@/services/profile/pageSizes'
import {useVisitMarks} from '@/composables/workspace/useVisitMarks'
import ShopLabel from '@/components/reports/ShopLabel.vue'
import {marketLabel} from '@/services/amazon/marketplaces'
import {getShopOptions,generateInventoryTurnover} from '@/services/api'
import {hasPermission} from '@/composables/usePermission'
import {analysis,classification,defaults,display,fmt,labels,message,reportViews,risks,tips} from './workspace'
const InventoryDetail=defineAsyncComponent(()=>import('./InventoryDetail.vue'))
const InventoryPolicy=defineAsyncComponent(()=>import('./InventoryPolicy.vue'))
const {visit}=useVisitMarks()
const shops=ref([]),shopId=ref(null)
async function shopOptions(){
  const id=++optionsVersion
  shops.value=[]
  try{
    const result=await getShopOptions()
    if(id===optionsVersion)shops.value=result.data.data
  }catch{if(id===optionsVersion)ElMessage.warning('店铺选项读取失败，请刷新')}
}
let optionsVersion=0
const access=reactive({})
const detail=ref(null),policy=ref(null),table=ref(null)
const word=ref(''),loading=ref(false),generating=ref(false),error=ref(''),data=ref({})
const {size:pageSize,sizes:pageSizes,ready:sizeReady}=usePageSize('turnoverPageSize')
const q=reactive({view:'turnover',status:'all',keyword:'',filter:'',page:1,page_size:pageSize,sort:'',direction:''})
const columns=ref(defaults.turnover.slice())
const views=computed(()=>access.inventory?reportViews:{turnover:reportViews.turnover})
const counts=computed(()=>data.value.counts||{})
const filters=computed(()=>({
  idle:'近30天无销量',suggested_replenish:'建议补货',
  ...(q.view==='age'?{over180:'库龄超过180天',over270:'库龄超过270天',excess:'亚马逊预计冗余',aged_fee:'预计有超龄费'}:{}),
  ...(q.view==='replenishment'?{gap:'存在供应缺口'}:{})
}))
const choices=computed(()=>[...new Set([...defaults[q.view],...defaults.turnover,'total_available','last_sale_date','days_without_sale',...(access.inventory?['sales_14d']:[])])])
const buckets=computed(()=>Object.entries({'已断货':'#dc5353','≤7天':'#ee9652','7–30天':'#3d69d9','30–60天':'#159883','60–90天':'#77b8c4','超过90天':'#8594b3','无销量':'#bac5da','异常库存':'#885fc3'})
  .map(([label,color])=>({label,color,n:data.value.distribution?.[label]})).filter(b=>b.n))
const identity=r=>JSON.stringify([r.shop_id,r.sku])
const width=k=>['last_sale_date','age_date','arrival','forecast_date','aged_fee'].includes(k)?130:labels[k].length>=5?122:100
const dates=d=>!d?.length?'—':d.length===1?d[0]:d[0]+' 至 '+d.at(-1)
let sequence=0
async function load(){
  const id=++sequence
  loading.value=true;error.value=''
  try{
    await sizeReady
    if(id!==sequence)return
    const result=await analysis({...q,shop_id:shopId.value||undefined})
    if(id!==sequence)return
    if(!result.list.length&&result.total&&q.page>1)return first()
    data.value=result
    table.value?.setScrollTop(0)
  }catch(e){if(id===sequence){error.value=message(e);data.value={}}}
  finally{if(id===sequence)loading.value=false}
}
function first(){q.page=1;return load()}
function sort({prop,order}){q.sort=order?prop:'';q.direction=order==='descending'?'desc':'asc';first()}
function search(){q.keyword=word.value.trim();first()}
function reset(){
  word.value=''
  Object.assign(q,{keyword:'',status:'all',filter:'',sort:'',direction:''})
  table.value?.clearSort();first()
}
function changedColumns(){if(q.sort&&!columns.value.includes(q.sort)){q.sort='';table.value?.clearSort();first()}}
function changeView(v){
  if(v===q.view)return
  q.view=v;q.filter='';q.sort='';columns.value=defaults[v].slice();data.value={};first()
}
function close(){detail.value=null;policy.value=null}
function refreshAccess(){
  close()
  const changedShop=shopId.value!=null
  shopId.value=null
  access.inventory=hasPermission('amazon_inventory:page')
  access.policy=access.inventory && hasPermission('amazon_inventory:policy')
  access.inbound=hasPermission('amazon_inbound_plans:page')
  access.generate=hasPermission('reports:generate')
  if(!access.inventory)q.view='turnover'
  columns.value=defaults[q.view].slice()
  data.value={}
  if(hasPermission('reports:page')){
    shopOptions()
    if(!changedShop)reset()
  }else{
    sequence++;optionsVersion++;shops.value=[]
    loading.value=false;error.value='没有报表查看权限'
  }
}
async function rebuild(){
  if(generating.value)return
  generating.value=true
  try{
    const shop=shopId.value
    const res=await generateInventoryTurnover({shop_id:shop||null})
    if(shop!==shopId.value)return
    if(!res.data?.data?.shops_processed){ElMessage.warning('没有可重算的启用店铺');return}
    ElMessage.success('周转报表已生成');load()
  }catch(e){ElMessage.error(message(e))}
  finally{generating.value=false}
}
watch(()=>shopId.value,()=>{
  if(!hasPermission('reports:page'))return
  close();data.value={};reset()
})
onMounted(()=>{refreshAccess();window.addEventListener('erp-auth-change',refreshAccess)})
onDeactivated(close)
onBeforeUnmount(()=>{optionsVersion++;sequence++;window.removeEventListener('erp-auth-change',refreshAccess)})
</script>
<style scoped src="./inventory.css"></style>
<style scoped>
.inventory.turnover{padding:0;max-width:none}
.caption,.legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.caption{justify-content:space-between;color:#657995;font-size:13px}
.summary{display:grid;grid-template-columns:1fr 1.25fr 1fr 3fr;gap:14px;margin:15px 0}
.summary>div{background:white;border:1px solid var(--line);border-radius:13px;padding:16px 20px}
.summary small,.legend{font-size:12px;color:#63758e}
.summary b{display:block;font-weight:600;font-size:25px;margin:5px 0}
.strip{height:10px;display:flex;gap:2px;border-radius:5px;overflow:hidden;background:#f4f7fc;margin:12px 0}
.legend{gap:5px 14px}
.legend i,.segments i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:#9aa8c6}
.segments .normal{background:#159883}.segments .warning{background:#ee9652}.segments .slow{background:#8594b3}.segments .out_of_stock{background:#dc5353}.segments .exception{background:#885fc3}
.identity strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.identity{padding:6px 0}
@media(max-width:1250px){.summary{grid-template-columns:repeat(3,1fr)}.distribution{grid-column:span 3}}
</style>
