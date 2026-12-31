<template>
  <main class="inventory">
    <header>
      <div class="title"><h1>库存管理</h1>
        <span class="muted" v-if="shops.length===1">{{ syncTime(shops[0]) }}</span>
        <el-popover v-else-if="shops.length" placement="bottom-start" :width="390">
          <template #reference><el-button link>共 {{ shops.length }} 家店铺 · 同步状态</el-button></template>
          <div class="sync-times">
            <div v-for="s in shops" :key="s.id"><ShopSiteTags :row="s"/><small>{{ syncTime(s) }}</small></div>
          </div>
        </el-popover>
      </div>
      <div class="tools">
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
        <ShopSyncButton v-if="can.sync" :shops="shops" :loading="syncing" label="同步库存" @sync="sync"/>
      </div>
    </header>
    <el-alert v-if="error" type="error" :closable="false" :title="error"/>
    <el-alert v-else-if="notice" type="warning" :closable="false" :title="notice"/>
    <div v-if="!timeline" class="metrics">
      <button v-for="card in cards" :key="card.key" :title="tips[card.key]" :class="[card.key,{active:activeCard===card.key}]" @click="pickCard(card.key)">
        <span><el-icon><component :is="card.icon"/></el-icon>{{card.name}}</span>
        <b>{{card.value}} <small>{{card.unit}}</small></b>
      </button>
    </div>
    <div class="panel" :class="{archive:timeline}">
      <nav>
        <button v-for="(name,key) in tabs" :key="key" :class="{selected:q.view===key}" @click="changeView(key)">{{name}}</button>
        <span class="muted" v-if="!timeline">来源 · Amazon FBA 库存汇总 · 平台总量按原值显示，调查中单独列示，不重复相加</span>
      </nav>
      <div class="search">
        <el-input v-model="word" placeholder="全店搜索商品名称、SKU、ASIN、FNSKU" clearable :prefix-icon="Search" style="width:330px" @clear="search" @keyup.enter="search"/>
        <el-select v-if="!timeline" v-model="q.owner" style="width:142px" placeholder="全部负责人" clearable @change="first">
          <el-option v-for="(name,id) in data.owners" :key="id" :label="name" :value="id"/>
        </el-select>
        <el-select v-if="!timeline" v-model="q.filter" :disabled="q.status==='history'" style="width:174px" clearable placeholder="筛选库存" @change="first">
          <el-option v-for="(name,id) in filters" :key="id" :value="id" :label="name"/>
        </el-select>
        <el-button type="primary" @click="search">查询</el-button><el-button text @click="reset">重置</el-button>
        <el-popover v-if="q.view!=='history'" trigger="click" width="320" placement="bottom-end">
          <template #reference><el-button style="margin-left:auto" :icon="Operation">显示列</el-button></template>
          <el-checkbox-group v-model="selected" :min="1" class="inv-columns" @change="remember">
            <el-checkbox v-for="k in choices" :key="k" :value="k">{{labels[k]}}</el-checkbox>
          </el-checkbox-group>
          <el-button link type="primary" @click="restore">恢复默认</el-button>
        </el-popover>
      </div>
      <div class="segments">
        <button v-for="(name,key) in (timeline ? historyGroups : status)" v-show="key!=='missing'||data.counts?.missing||q.status===key" :key="key" :class="{selected:q.status===key}" @click="setStatus(key)">{{name}} <small>{{data.counts?.[key] || 0}}</small></button>
        <span v-if="q.status==='history'" class="muted">无有效 Listing 且各项库存为零，不计入当前库存</span>
        <span v-else-if="q.status==='exception'" class="muted">Listing 异常，保留库存供核对</span>
        <span v-else-if="!timeline" class="muted">点击数量查看构成，入库中包含计划中、已发货和接收中</span>
      </div>
      <div v-if="q.view==='history'" v-loading="loading" class="timeline">
        <aside>
          <div class="directory-head">
            <b>商品 · {{data.total || 0}}</b>
            <el-pagination small :current-page="q.page" :page-size="10" :total="data.total||0"
              layout="prev, slot, next" @current-change="changePage">
              <span>{{q.page}} / {{Math.max(1,Math.ceil((data.total||0)/10))}}</span>
            </el-pagination>
          </div>
          <div class="sku-list" ref="skuList">
            <button v-for="r in data.list" :key="rowKey(r)" :class="{selected:historyKey===rowKey(r)}" :title="r.product_name" @click="historyKey=rowKey(r)">
              <span>{{r.product_name}}</span><ShopSiteTags :row="r"/><small>{{r.sku}} · {{r.asin}}</small>
              <small v-if="r.catalog_state==='exception'" class="danger">异常库存</small>
            </button>
          </div>
        </aside>
        <div class="trend" v-if="historyRow">
          <el-alert v-if="historyRow.listing_issue" :title="classification(historyRow)" :closable="false" :type="historyRow.catalog_state==='history'?'info':'warning'"/>
          <InventoryHistory :shop="historyRow.shop_id" :sku="historyRow.sku" :zone="historyRow.zone" :name="historyRow.product_name" :revision="revision">
            <ShopSiteTags :row="historyRow"/>
          </InventoryHistory>
        </div>
        <el-empty v-else description="没有符合条件的商品"/>
      </div>
      <el-table v-else ref="table" v-loading="loading" :data="data.list||[]" :row-key="rowKey" :height="tableHeight" empty-text="没有符合条件的商品" @sort-change="sort">
        <el-table-column label="商品信息" fixed min-width="350">
          <template #default="{row:r}">
            <div class="product">
              <button class="thumb" @click="open(r)"><img v-if="r.image" loading="lazy" :src="listingPreviewUrl(r.image)" alt="商品详情"/><el-icon v-else><Box/></el-icon></button>
              <div class="identity">
                <div class="product-heading"><button class="name" v-bind="indicator(stockKey(r))" :title="r.product_name" @click="open(r)">{{r.product_name}}</button><ShopSiteTags :row="r"/></div>
                <div class="codes">
                  <span v-if="r.missing_since" class="state missing">待核对</span>
                  <span v-if="r.listing_issue" :class="['state',r.catalog_state]" :title="classification(r)">{{status[r.catalog_state]}}</span><router-link v-bind="visit(['listing',r.shop_id,r.marketplace_id,r.sku])" v-if="can.listing && !r.listing_issue" :to="{path:'/amazon-listings',query:{sku:r.sku,shop_id:r.shop_id}}">{{r.sku}}</router-link><span v-else>{{r.sku}}</span>
                  <a v-bind="visit(['asin',r.shop_id,r.marketplace_id,r.asin])" v-if="!r.listing_issue && domains[r.marketplace_id]" :href="'https://www.amazon.'+domains[r.marketplace_id]+'/dp/'+encodeURIComponent(r.asin)" target="_blank" rel="noopener noreferrer">{{r.asin}}</a><span v-else>{{r.asin}}</span>
                </div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column v-for="k in columns" :key="k" :prop="k" :label="labels[k]" :sortable="['owner','fn_sku'].includes(k)?false:'custom'" align="right" :min-width="width(k)">
          <template #header><span :title="tips[k]">{{labels[k]}}</span></template>
          <template #default="{row:r}">
            <button v-if="drill(k)" class="link" :class="{bold:k==='current_stock'}" v-bind="indicator(stockKey(r,k))" @click="open(r,drill(k),k)">{{display(r,k)}}</button>
            <span v-else>{{display(r,k)}}</span>
          </template>
        </el-table-column>
        <el-table-column fixed="right" align="center" label="操作" :width="can.inbound?122:78">
          <template #default="{row:r}">
            <button class="link" v-bind="indicator(stockKey(r))" @click="open(r)">明细</button>
            <button v-if="can.inbound" class="link" v-bind="indicator(stockKey(r,'shipments'))" @click="open(r,'shipments','shipments')">货件</button>
          </template>
        </el-table-column>
      </el-table>
      <footer v-if="!timeline"><span class="muted">共 {{data.total || 0}} 条库存记录</span>
        <el-pagination v-model:current-page="q.page" v-model:page-size="q.page_size" :page-sizes="[10,20,50,100]" :total="data.total||0" layout="sizes, prev, pager, next, jumper" @change="load"/>
      </footer>
    </div>
    <InventoryDetail v-if="detail" :row="detail.row" :initial="detail.part" :key="rowKey(detail.row)" :shop="detail.row.shop_id" :zone="detail.row.zone" :inbound="can.inbound" @close="detail=null"/>
  </main>
</template>
<script setup>
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { nextTick, ref, reactive, computed, onMounted, onBeforeUnmount, onDeactivated, onActivated, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Box, Refresh, Search, Operation, Van, Lock, Warning, Clock, Files } from '@element-plus/icons-vue'
import { syncAmazonInventory } from '@/services/api'
import { hasPermission } from '@/composables/usePermission'
import ShopSiteTags from '@/components/amazon/ShopSiteTags.vue'
import ShopSyncButton from '@/components/amazon/ShopSyncButton.vue'
import { listingPreviewUrl } from '@/utils/amazon/listingImages'
import { read, message, status, historyGroups, classification, tabs, fmt, labels, defaults, tips, domains, display } from './amazon/inventory/workspace'
const { visit, indicator, mark } = useVisitMarks()
const InventoryHistory=defineAsyncComponent(()=>import('./amazon/inventory/InventoryHistory.vue'))
const historyKey=ref('')
const InventoryDetail=defineAsyncComponent(()=>import('./amazon/inventory/InventoryDetail.vue'))
const rowKey=r=>JSON.stringify([r.shop_id,r.marketplace_id,r.sku])
const route=useRoute()
const can=reactive({}),word=ref(''),data=ref({}),loading=ref(false),syncing=ref(false),error=ref('')
const q=reactive({view:'overview',keyword:'',owner:'',status:'all',filter:'',page:1,page_size:20,sort:'',direction:''})
const detail=ref(null),table=ref(),selected=ref([])
const skuList=ref(), revision=ref(0)
const timeline=computed(()=>q.view==='history')
const historyRow=computed(()=>data.value.list?.find(r=>rowKey(r)===historyKey.value))
function changePage(page){
  if(!timeline.value || loading.value || page===q.page)return
  q.page=page;load()
}
const tableHeight='max(400px, calc(100vh - 526px))'
const choices=computed(()=>[...defaults.overview,'inbound_working_quantity','inbound_shipped_quantity','inbound_receiving_quantity','owner','fn_sku'])
const columns=computed(()=>choices.value.filter(k=>selected.value.includes(k)))
const key=computed(()=>'inventory.quantity.columns.'+data.value.viewer+'.'+q.view)
function restore(){selected.value=defaults[q.view].filter(k=>choices.value.includes(k)); remember()}
function remember(){
  try { localStorage.setItem(key.value,JSON.stringify(selected.value)) } catch { /* 浏览器可能禁止存储 */ }
  if(q.sort&&!columns.value.includes(q.sort)){clearSort();first()}
}
function preferences(){
  let keys
  try {keys=JSON.parse(localStorage.getItem(key.value))} catch { /* 使用默认值 */ }
  const list=Array.isArray(keys)?keys.filter(k=>choices.value.includes(k)):[]
  selected.value=list.length?list:defaults[q.view].filter(k=>choices.value.includes(k))
}
const filters={
  total_quantity:'平台总量大于零',current_stock:'有可售库存',zero:'可售为零',inbound_qty:'有入库计划或在途',reserved_total:'有预留',
  unfulfillable_total:'有不可售库存',researching_total:'调查中'
}
const cards=computed(()=>[
  ['total_quantity',Files,'平台总量'],['current_stock',Box,'可售库存'],['inbound_qty',Van,'入库中'],['reserved_total',Lock,'预留'],
  ['unfulfillable_total',Warning,'不可售'],['researching_total',Clock,'调查中']
].map(([key,icon,name])=>({key,icon,name,value:fmt(data.value.totals?.[key]),unit:'件'})))
const activeCard=computed(()=>q.status==='all'?q.filter:q.status)
const shops=computed(()=>(data.value.shops||[]).map(s=>({...s,id:s.shop_id})))
const syncTime=s=>s.full_at?'全量同步 '+utc(s.full_at)+' 北京时间':'暂无全量同步记录'
const notice=computed(()=>{
  const d=data.value, notes=[]
  if(d.skipped?.length)notes.push('店铺配置异常，未计入：'+d.skipped.join('、'))
  else if(d.viewer&&!shops.value.length)notes.push('暂无启用店铺')
  for(const s of shops.value){
    const prefix=s.shop_name+' · '
    if(s.status==='failed')notes.push(prefix+'最近同步失败，保留上次数据。'+(s.error_message||''))
    else if(s.status==='running')notes.push(prefix+'同步中，当前展示上次数据')
    else if(s.full_at && Date.now()-Date.parse(s.full_at+'Z')>3*3600000)notes.push(prefix+'全量库存超过 3 小时未更新')
    else if(!s.full_at && shops.value.length>1)notes.push(prefix+'暂无全量同步记录')
  }
  if(d.counts?.missing)notes.push(d.counts.missing+' 个 SKU 本轮未返回，保留上次记录，未计入顶部汇总')
  return notes.join(' · ')
})
function utc(value){return new Date(value+'Z').toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}
function width(k){
  if(k==='sync_time') return 179
  if(k==='fn_sku')return 134
  return labels[k].length>=5?115:labels[k].length<3?82:102
}
function drill(k){
  if(k==='inbound_qty'&&can.inbound)return 'shipments'
  if(!['sync_time','owner','fn_sku'].includes(k))return 'stock'
}
const stockKey = (r,section='detail') => ['stock',r.shop_id,r.marketplace_id,r.sku,section]
function open(row,part='stock',source) {
  mark(stockKey(row,source),{group:source ? stockKey(row) : undefined})
  detail.value={row,part}
}
let sequence=0,ready=false,lastQuery=''
async function load(){
  const id=++sequence
  loading.value=true;error.value=''
  try{
    const response=await read({...q,page_size:timeline.value?10:q.page_size,shop_id:'all'})
    if(id!==sequence)return
    if(!response.list.length&&response.total>0&&q.page>1){q.page=1;return load()}
    data.value=response
    if(!response.list.some(r=>rowKey(r)===historyKey.value)) historyKey.value=response.list.length?rowKey(response.list[0]):''
    if(timeline.value){
      revision.value++
      nextTick(()=>skuList.value?.scrollTo(0,0))
    }else{
      preferences()
      table.value?.setScrollTop(0)
    }
  }catch(e){
    if(id===sequence){error.value=message(e);data.value={}}
  }finally{if(id===sequence)loading.value=false}
}
function clearSort(){q.sort='';q.direction='';table.value?.clearSort()}
function first(){q.page=1;load()}
function search(){q.keyword=word.value.trim();first()}
function reset(){word.value='';Object.assign(q,{owner:'',filter:'',status:'all',keyword:''});clearSort();first()}
function setStatus(s){q.status=s;if(s==='history')q.filter='';first()}
function changeView(v){
  if(q.view===v)return
  if(timeline.value || v==='history'){
    if(!historyGroups[q.status])q.status='all'
    q.owner='';data.value={};historyKey.value=''
  }
  q.view=v;q.filter='';clearSort();preferences();first()
}
function sort({prop,order}){q.sort=order?prop:'';q.direction=order==='descending'?'desc':'asc';first()}
function pickCard(k){
  const active=activeCard.value===k
  q.status='all';q.filter='';clearSort()
  if(!active)q.filter=k
  first()
}
async function sync(sid){
  if(syncing.value||!shops.value.some(s=>s.id===sid))return
  syncing.value=true
  try{
    const {data:{data:result}}=await syncAmazonInventory({shop_id:sid})
    if(result.missing_count) ElMessage.warning(result.missing_count+' 个 SKU 本次未返回，请核对')
    else ElMessage.success('已同步 '+result.synced_count+' 个 SKU')
  }catch(e){ElMessage.error(message(e))}
  finally{syncing.value=false;load()}
}
function access(){
  can.sync=hasPermission('amazon_inventory:sync')
  can.listing=hasPermission('amazon_listings:page')
  can.inbound=hasPermission('amazon_inbound_plans:page')
}
function auth(){access();detail.value=null;data.value={};load()}
function fromQuery(){
  lastQuery=JSON.stringify(route.query)
  data.value={};detail.value=null;historyKey.value='';clearSort()
  word.value=String(route.query.seller_sku||route.query.asin||'')
  q.keyword=word.value;q.status='all';q.filter='';q.owner=''
  first()
}
onMounted(()=>{
  access();window.addEventListener('erp-auth-change',auth)
  ready=true;fromQuery()
})
onActivated(()=>{if(ready&&JSON.stringify(route.query)!==lastQuery)fromQuery()})
onDeactivated(()=>{detail.value=null})
onBeforeUnmount(()=>{sequence++;window.removeEventListener('erp-auth-change',auth)})
</script>
<style scoped src="./amazon/inventory/inventory.css"></style>
