<template>
  <section class="listing-workspace">
    <header>
      <h1>Listing 管理</h1>
      <div class="spacer"/>
      <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      <el-dropdown v-if="access.sync" trigger="click" :disabled="!!syncing || !shopList.length" @command="id=>sync(null,false,id)">
        <el-button type="primary" :icon="RefreshRight" :loading="!!syncing" :disabled="!shopList.length">{{ syncing ? syncLabel : '同步店铺' }} <el-icon><ArrowDown/></el-icon></el-button>
        <template #dropdown><el-dropdown-menu>
          <el-dropdown-item v-for="s in shopList" :key="s.id" :command="s.id">{{ s.shop_name }} · {{ marketLabel(s.marketplace_id) }}</el-dropdown-item>
        </el-dropdown-menu></template>
      </el-dropdown>
    </header>
    <div class="panel">
      <div class="tools">
        <ListingSearch :shop="shop" v-model="filters.keyword" :selected="rows[0]" v-model:listing-id="filters.listing_id" @search="search" />
        <el-select v-model="filters.owner" placeholder="全部负责人" clearable filterable @change="search">
          <el-option label="未分配" value="0"/>
          <el-option v-for="(label,id) in result.owners" :key="id" :label="label" :value="String(id)" />
        </el-select>
        <el-button :icon="Filter" :type="advanced || extraCount ? 'primary':''" plain @click="advanced=!advanced">筛选{{ extraCount ? ' · '+extraCount : '' }}</el-button>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button text @click="reset">重置</el-button>
        <div class="spacer"/>
        <el-radio-group v-model="filters.group" @change="search">
          <el-radio-button value="sku">按 SKU</el-radio-button>
          <el-radio-button value="family">父子分组</el-radio-button>
        </el-radio-group>
      </div>
      <div v-if="advanced" class="advanced" @keyup.enter="search">
        <el-select v-model="shop" filterable @change="changeShop">
          <el-option label="全部店铺" value="all"/>
          <el-option v-for="s in shopList" :key="s.id" :label="s.shop_name+' · '+marketLabel(s.marketplace_id)" :value="s.id"/>
        </el-select>
        <el-input v-for="(label,k) in inputs" :key="k" v-model="filters[k]" :placeholder="label" clearable />
        <el-select v-for="(settings,k) in selects" :key="k" v-model="filters[k]" :placeholder="settings[0]" clearable>
          <el-option v-for="(name,code) in settings[1]" :key="code" :label="name" :value="code"/>
        </el-select>
        <el-date-picker v-model="dates" value-format="YYYY-MM-DD" type="daterange" start-placeholder="同步开始日" end-placeholder="同步结束日"/>
        <el-checkbox v-model="filters.has_issues">仅看存在问题</el-checkbox>
      </div>
      <nav>
        <button v-for="(label,k) in tabs" :key="k" :class="{selected:filters.tab===k}" @click="filters.tab=k;search()">
          {{ label }} <span>{{ result.counts?.[k] ?? '–' }}</span>
        </button>
      </nav>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <ListingGrid v-loading="loading" :loading="loading" :viewer="result.viewer_id" :rows="rows" :access="access" :syncing="syncing" :grouped="filters.group==='family'" @action="action" />
      <footer>
        <span>共 {{ result.matched || 0 }} 条刊登{{ filters.group==='family' ? ' · '+(result.total || 0)+' 组' : '' }}</span>
        <el-pagination v-model:current-page="page" v-model:page-size="size" :page-sizes="[10,20,50,100]" :total="result.total || 0" layout="sizes, prev, pager, next, jumper" @size-change="search" @current-change="load"/>
      </footer>
    </div>
    <ListingPriceEditor v-if="popup?.action==='edit-price' && access.edit" v-bind="target" :shop-name="popup.row.shop_name" @updated="load" @close="popup=null"/>
    <ListingDrawer v-if="detail" :key="detail.row.id" :row="detail.row" :maximized="wide" @resize="wide=$event" @update="updateRow" :tab="detail.tab" :rows="rows" :access="access" @close="detail=null" @action="action" @refresh="load"/>
    <ListingHistoryDialog v-if="popup?.action==='history'" v-bind="target" @close="popup=null"/>
    <ListingCompetitorDialog :marketplace-id="popup.row.marketplace_id" v-if="popup?.action==='competitors'" v-bind="target" :asin="popup.row.asin" @saved="load" @close="popup=null"/>
    <ListingPromotionsDialog v-if="popup?.action==='promo'" v-bind="target" :shop-name="getShopName(popup.row.shop_id)" @close="popup=null"/>
    <ListingRank v-if="popup?.action==='rank'" :row="popup.row" @close="popup=null"/>
  </section>
</template>
<script setup>
import { computed, ref, defineAsyncComponent, onActivated, onBeforeUnmount, watch } from 'vue'
import { useRouter, onBeforeRouteLeave } from 'vue-router'
import { marketLabel } from '@/services/amazon/marketplaces'
import { ArrowDown, Filter, Refresh, RefreshRight } from '@element-plus/icons-vue'
import { hasPermission } from '@/composables/usePermission'
import { open as openAssistant } from '@/components/ai/conversation/assistant'
import ListingSearch from '@/components/amazon/listing/ListingSearch.vue'
import ListingGrid from '@/components/amazon/listing/ListingGrid.vue'
import { useListingWorkspace } from '@/components/amazon/listing/useListingWorkspace'

const ListingDrawer = defineAsyncComponent(()=>import('@/components/amazon/listing/ListingDrawer.vue'))
const ListingPriceEditor = defineAsyncComponent(()=>import('@/components/ListingPriceEditor.vue'))
const ListingRank = defineAsyncComponent(()=>import('@/components/amazon/listing/ListingRank.vue'))
const ListingHistoryDialog = defineAsyncComponent(()=>import('@/components/ListingHistoryDialog.vue'))
const ListingCompetitorDialog = defineAsyncComponent(()=>import('@/components/ListingCompetitorDialog.vue'))
const ListingPromotionsDialog = defineAsyncComponent(()=>import('@/components/amazon/listing/ListingPromotionsDialog.vue'))
const router = useRouter()
const { shopList, shop, getShopName, changeShop, filters, dates, rows, result, loading, error,
  page, size, search, load, reset, syncing, syncLabel, sync } = useListingWorkspace()
const wide = ref(false)
const detail = ref(null), popup = ref(null), advanced = ref(false)
const tabs = { all:'全部', mine:'我负责的', buyable:'可售', offline:'不可售', issues:'存在问题', promo:'促销中' }
const inputs = { sku:'指定 SKU', asin:'指定 ASIN', product_type:'商品类型', parent_sku:'父 SKU', min_price:'最低售价', max_price:'最高售价' }
const selects = {
  kind:['商品层级',{ single:'独立商品', parent:'父体', child:'子体' }],
  status:['平台状态',{ BUYABLE:'BUYABLE', DISCOVERABLE:'DISCOVERABLE' }],
  severity:['问题等级',{ ERROR:'错误', WARNING:'警告', INFO:'提示' }],
  promo:['促销状态',{ active:'进行中', upcoming:'即将开始', none:'未匹配活动' }]
}
const extraCount = computed(()=>Number(!!shop.value && shop.value!=='all')+[...Object.keys(inputs),...Object.keys(selects),'sync_from','has_issues'].filter(k=>filters[k]).length)
const access = ref({})
function permissions() {
  const can = name=>hasPermission('amazon_listings:'+name)
  access.value = { cost:hasPermission('pricing:calculate'), edit:can('edit'), sync:can('sync'), upload:can('upload_image'), ai:hasPermission('ai_chat:use'), keyword:hasPermission('keyword_data:view') }
}
permissions()
onActivated(permissions)
window.addEventListener('erp-auth-change',permissions)
window.addEventListener('storage',permissions)
onBeforeUnmount(()=>{window.removeEventListener('erp-auth-change',permissions);window.removeEventListener('storage',permissions)})
watch(shop,()=>{detail.value=null;popup.value=null})
const target = computed(()=>({shopId:popup.value?.row.shop_id,sku:popup.value?.row.sku}))
function updateRow(patch) {
  const row=rows.value.find(r=>r.id===detail.value?.row.id)
  if(row) Object.assign(row,patch)
}
function navigate(row,tab='overview'){detail.value={row,tab}}
onBeforeRouteLeave(()=>popup.value?.action!=='edit-price')
function action(key,row){
  if(!row?.shop_id || (shop.value!=='all' && Number(shop.value)!==row.shop_id)) return
  if(key==='edit-price'){
    if(access.value.edit && row.kind!=='parent') popup.value={action:key,row}
    return
  }
  if(['sync','product'].includes(key)) return access.value.sync && sync(row,key==='product')
  if(key==='assistant') return access.value.ai && openAssistant({shop_id:row.shop_id,asin:row.asin})
  if(key==='keyword') return access.value.keyword && router.push({ path:'/tools/keyword-reverse',query:{ asin:row.asin,shop_id:row.shop_id } })
  if(['rank','competitors','history','promo'].includes(key)) popup.value={action:key,row}
  else navigate(row,key)
}
</script>
<style scoped>
.listing-workspace{height:calc(100dvh - 112px);min-height:610px;margin:0 auto;max-width:2240px;padding:14px clamp(14px,2vw,48px);box-sizing:border-box;display:flex;flex-direction:column;gap:16px;color:#192943;--el-color-primary:#345add}
header,.tools,nav,footer,.advanced{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
h1{font-size:23px;letter-spacing:.2px;margin:0 12px 0 0}
.tools .el-select{width:166px}
.spacer{flex:1}
.listing-workspace :deep(.el-button+.el-button){margin-left:0}
.panel{display:flex;flex-direction:column;min-height:0;flex:1;background:white;border-radius:14px;border:1px solid #e2e8f1;box-shadow:0 3px 14px #182b4b05;overflow:hidden}
.tools{padding:19px 21px 8px}
.advanced{background:#f7f9fd;padding:12px 18px;margin:4px 20px;border-radius:9px}
.advanced .el-select,.advanced .el-input{width:154px}
.advanced :deep(.el-date-editor){max-width:272px;min-width:245px}
nav{padding:0 22px;gap:clamp(15px,1.65vw,34px)}
nav button{cursor:pointer;font:inherit;font-size:14px;border:none;background:none;color:#65728a;padding:13px 0;border-bottom:3px solid transparent}
nav span{font-size:12px;margin-left:4px;font-variant-numeric:tabular-nums}
nav .selected,nav button:hover{color:#345add}
nav .selected{border-color:currentColor;font-weight:600}
footer{padding:12px 20px;border-top:1px solid #e8ecf3;justify-content:space-between;font-size:13px;color:#697a91}
@media(min-width:2400px){.listing-workspace{padding-top:26px;gap:22px}}
@media(max-width:1450px){.listing-workspace{padding:10px;gap:10px}.tools{padding:12px 14px 4px}}
</style>
