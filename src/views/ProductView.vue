<template>
  <main class="archives">
    <header>
      <div><h1>产品档案</h1><span>统一维护产品规格、申报资料和销售关联</span></div>
      <el-button v-if="can('create')" type="primary" :icon="Plus" @click="open(null)">新增产品</el-button>
    </header>
    <div class="summary">
      <button v-for="t in tabs" :key="t.key" :class="{selected:tab===t.key}" :aria-pressed="tab===t.key" @click="switchTab(t.key)">
        <el-icon :style="{color:t.color,background:t.color+'10'}"><component :is="t.icon" /></el-icon>
        <span>{{t.label}}<strong>{{result.counts?.[t.key] ?? '—'}}</strong></span>
      </button>
    </div>
    <section>
      <div class="tools">
        <el-input v-model="keyword" clearable :prefix-icon="Search" placeholder="搜索产品名、店铺、SKU、ASIN、FNSKU 或 HS 编码" @clear="search" @keyup.enter="search" />
        <el-button type="primary" @click="search">查询</el-button>
        <el-button @click="keyword=''; search()">重置</el-button>
        <small>{{tab==='pending'?'仅显示未关联的非父体 Listing':tab==='archived'?'归档保留历史单据与关联':'点击产品名称查看档案，点击 SKU 进入 Listing'}}</small>
      </div>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <el-table v-loading="loading" :data="result.list || []" height="100%" :header-cell-style="{background:'#f5f7fb',color:'#536581'}" empty-text="当前范围没有匹配的产品">
        <el-table-column label="产品信息" min-width="256">
          <template #default="{row}">
            <div class="identity">
              <el-image v-if="row.image_url" fit="contain" :src="row.image_url" lazy :preview-src-list="[row.image_url]" preview-teleported />
              <el-icon v-else><Box/></el-icon>
              <div>
                <button v-if="row.editable" class="title" @click="open(row)">{{row.product_name || '待填写中文名'}}</button>
                <b v-else>{{row.item_name || row.product_name || '待填写中文名'}}</b>
                <small v-if="row.id">#{{row.id}} · {{row.updated_at?.slice(0,10)}} 更新</small>
                <small v-else>{{row.asin}}</small>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="店铺 / 销售 SKU" min-width="226">
          <template #default="{row}">
            <div v-for="link in (row.bindings || [row]).slice(0,expanded.has(row.id)?undefined:2)" :key="link.binding_id" class="link">
              <span>{{link.shop_name}}</span><em>{{marketLabel(link.marketplace_id)}}</em>
              <el-tag v-if="link.variant" size="small" type="info">{{link.variant}}</el-tag>
              <router-link v-if="link.listing_id && !link.is_deleted && listings" :to="listingRoute(link)">{{link.sku}} ↗</router-link>
              <small v-else>{{link.sku}} · {{link.is_deleted?'历史刊登':'销售 SKU'}}</small>
            </div>
            <small v-if="!row.bindings?.length && row.id">{{row.seller_sku}} · 未关联</small>
            <el-button v-if="row.bindings?.length>2" link type="primary" @click="expanded.has(row.id)?expanded.delete(row.id):expanded.add(row.id)">
              {{expanded.has(row.id)?'收起':'另有 '+(row.bindings.length-2)+' 个关联'}}
            </el-button>
          </template>
        </el-table-column>
        <template v-if="tab!=='pending'">
          <el-table-column label="申报资料" min-width="190" show-overflow-tooltip>
            <template #default="{row}">{{row.declare_name_cn || '—'}}<small>{{row.declare_name_en || '—'}}</small><small>HS · {{row.hs_code || '待填写'}}</small></template>
          </el-table-column>
          <el-table-column label="单件申报货值" align="right" min-width="120">
            <template #default="{row}">
              <template v-if="row.declare_value"><strong>{{displayValue(row.declare_value)}}</strong> {{row.currency}}</template>
              <template v-else-if="row.bindings.length===1 && row.bindings[0].value_estimate">
                <el-tooltip content="Listing 普通价 ÷ 3，向上取整，最低为 1。须核对实际申报依据后保存。">
                  <small class="estimate">参考 {{row.bindings[0].value_estimate.amount}} {{row.bindings[0].value_estimate.currency}}</small>
                </el-tooltip>
              </template>
              <small v-else-if="row.bindings.some(link=>link.value_estimate)" class="estimate">按 SKU 查看参考值</small>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="重量 / 尺寸" min-width="170" align="center">
            <template #default="{row}">{{row.weight_kg ? row.weight_kg+' kg':'—'}}<small>{{row.dimensions_cm ? row.dimensions_cm.replaceAll('*',' × ')+' cm':'—'}}</small></template>
          </el-table-column>
          <el-table-column label="资料状态" width="124">
            <template #default="{row}">
              <el-tooltip :disabled="!row.missing.length" :content="row.missing.join('、')">
                <el-tag :type="!row.status?'info':row.missing.length?'warning':'success'" effect="light" round>
                  {{!row.status?'已归档':row.draft?'待确认':row.missing.length?'待补 '+row.missing.length+' 项':'资料完整'}}
                </el-tag>
              </el-tooltip>
            </template>
          </el-table-column>
        </template>
        <el-table-column label="操作" fixed="right" width="148" align="center">
          <template #default="{row}">
            <template v-if="tab==='pending'">
              <el-button v-if="can('create')" link type="primary" @click="open(null,row)">建档</el-button>
              <el-button v-if="!row.manual_only && hasPermission('amazon_listings:sync')" link type="primary" :loading="working===row.listing_id" :disabled="!!working" @click="generate(row)">AI 初稿</el-button>
            </template>
            <template v-else-if="row.editable">
              <el-button link type="primary" @click="open(row)">{{row.status && can('edit')?'编辑':'详情'}}</el-button>
              <el-button v-if="can('delete') && (row.status || row.bindings?.length)" link :disabled="!!working" @click="archive(row)">{{row.status?'归档':'恢复'}}</el-button>
            </template>
            <small v-else>共享只读</small>
          </template>
        </el-table-column>
      </el-table>
      <footer><el-pagination background :total="result.total || 0" :current-page="page" :page-size="size" :page-sizes="[10,20,50,100]" layout="total, sizes, prev, pager, next" @size-change="n=>{size=n;search()}" @current-change="n=>{page=n;load()}"/></footer>
    </section>
    <ProductEditor v-if="editor" :key="editor.id || 'new'" :record="editor" :shops="result.shops || []" @close="editor=null" @changed="load"/>
  </main>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { Box, Search, Plus, Link, DocumentChecked, FolderOpened, Warning } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getProducts, getProductArchive, archiveProduct, syncListingToProduct } from '@/services/api'
import { hasPermission } from '@/composables/usePermission'
import { marketLabel } from '@/services/amazon/marketplaces'
import ProductEditor from '@/components/products/ProductEditor.vue'
const expanded = ref(new Set())
const can = action=>hasPermission('products:'+action)
const listings = hasPermission('amazon_listings:page')
const tabs = [
  {key:'active',label:'在用产品',color:'#345add',icon:DocumentChecked},
  {key:'missing',label:'待补资料',color:'#c8750b',icon:Warning},
  ...(listings?[{key:'pending',label:'待关联 Listing',color:'#05847d',icon:Link}]:[]),
  {key:'archived',label:'已归档',color:'#677894',icon:FolderOpened}
]
const tab=ref('active'), keyword=ref(''), page=ref(1), size=ref(20), result=ref({})
const loading=ref(false), error=ref(''), editor=ref(null), working=ref(null)
let sequence=0, detailRequest=0
// 生成的整数即使由数据库返回 .00 也按整数显示，保留历史手填的小数金额。
const displayValue=value=>typeof value==='string'?value.replace(/\.0+$/,''):value
const listingRoute = link=>({path:'/amazon-listings',query:{shop_id:link.shop_id,listing_id:link.listing_id}})
const message=e=>e.response?.data?.message || e.message || '操作失败，请重试'
async function load(){
  const request=++sequence
  loading.value=true
  error.value=''
  try {
    const {data}=await getProducts({tab:tab.value,page:page.value,page_size:size.value,keyword:keyword.value.trim()})
    if(request!==sequence) return
    if(!data.data.list.length && page.value>1) return search()
    result.value=data.data
  } catch(e) {
    if(request===sequence){error.value=message(e);result.value={}}
  } finally { if(request===sequence)loading.value=false }
}
function search(){page.value=1;load()}
function switchTab(key){
  ++detailRequest
  result.value={counts:result.value.counts}
  tab.value=key
  search()
}
async function open(row,source){
  const token=++detailRequest
  if(!row){
    editor.value={shop_id:source?.shop_id || (result.value.shops?.length===1?result.value.shops[0].id:null),
      seller_sku:source?.sku || '',listing_id:source?.listing_id,asin:source?.asin,image_url:source?.image_url,
      value_estimate:source?.value_estimate,shop_name:source?.shop_name,marketplace_id:source?.marketplace_id,
      currency:source?.value_estimate?.currency || 'USD',status:1}
    return
  }
  try {
    const {data}=await getProductArchive(row.id)
    if(token===detailRequest)editor.value={...data.data,declare_value:displayValue(data.data.declare_value)}
  } catch(e){ElMessage.error(message(e))}
}
async function confirmAction(row,text,run){
  try{
    await ElMessageBox.confirm(text,'确认操作',{type:'warning',confirmButtonText:'确认',cancelButtonText:'取消'})
    working.value=row.id || row.listing_id
    const {data}=await run()
    ElMessage.success(data.message || '已保存')
    await load()
  } catch(e){if(e!=='cancel' && e!=='close')ElMessage.error(message(e))}
  finally{working.value=null}
}
function archive(row){
  return confirmAction(row,(row.status?'归档后不再用于新采购选择，已有单据和销售关联会保留。确认归档 ':'确认恢复 ')+row.product_name+'？',()=>archiveProduct(row))
}
function generate(row){
  return confirmAction(row,'为 '+row.shop_name+' · '+row.sku+' 生成申报初稿？可能产生模型费用，生成后请在待补资料中核对。',()=>syncListingToProduct(row.sku,row.shop_id))
}
onMounted(load)
</script>
<style scoped>
.archives small.estimate{color:#94600b;font-weight:500}
.archives{margin:auto;max-width:2200px;padding:18px clamp(12px,2vw,42px);height:calc(100dvh - 108px);min-height:630px;display:flex;flex-direction:column;gap:16px;box-sizing:border-box;color:#192c48;--el-color-primary:#345add}
header,.summary,.tools,footer,.identity,.summary button{display:flex;align-items:center;gap:12px}
header,footer{justify-content:space-between}h1{margin:0 0 4px;font-size:23px}
header span,small{font-size:12px;color:#70829c}small{display:block;line-height:1.6}
.summary button,section{background:white;border:1px solid #e1e7f2;border-radius:14px;overflow:hidden}
.summary button{cursor:pointer;flex:1;text-align:left;padding:16px 20px;color:#62728e;font-size:13px}
.summary .el-icon,.identity>.el-icon{font-size:22px;border-radius:12px;padding:12px;background:#f2f6ff}
.summary button:hover,.summary .selected{border-color:#94b3fb;background:#f6f9ff}
.summary .selected{box-shadow:inset 0 -3px #4369e1}
.summary strong{display:block;color:#142a4a;font-size:23px;margin-top:3px}
section{display:flex;flex-direction:column;min-height:0;flex:1}
.tools,footer{padding:15px 20px;flex-wrap:wrap}.tools .el-input{width:min(410px,100%)}.tools small{margin-left:auto}.tools .el-button{margin:0}
footer{justify-content:flex-end;border-top:1px solid #edf0f7}
.identity .el-image{width:56px;height:56px;flex:none;border:1px solid #edf0f7;border-radius:10px}
.identity div{min-width:0}.title,b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font:inherit;color:#152947;font-weight:600}
.title{cursor:pointer;padding:0;background:none;border:none;text-align:left}.title:hover{color:#345add}
.link+.link{margin-top:6px}.link span,.link em{padding:3px 6px;border-radius:5px;font-style:normal;font-size:12px;background:#e8f7f5;color:#067b70;margin-right:5px}
.link em{background:#eef3ff;color:#3e60b8}.link a{display:block;color:#345add;font-size:12px;text-decoration:none}.link a:hover{text-decoration:underline}
section :deep(.el-table){flex:1;min-height:0;font-size:13px;font-variant-numeric:tabular-nums}
section :deep(.el-table td){padding:12px 0}
@media(max-width:1250px){.summary button{padding:10px}.tools small{display:none}.archives{gap:10px}}
@media(max-width:760px){.summary{display:grid;grid-template-columns:1fr 1fr}.tools .el-input{flex:1}.summary strong{font-size:18px}footer{overflow:auto;justify-content:flex-start}}
</style>
