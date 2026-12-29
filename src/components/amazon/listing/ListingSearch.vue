<template>
  <div class="listing-search">
    <el-select class="sku-select" :model-value="listingId || undefined" clearable filterable remote
      remote-show-suffix :remote-method="request" placeholder="选择 SKU" aria-label="选择 SKU"
      :loading="busy && !items.length" :no-data-text="error || '没有匹配的 SKU'"
      :no-match-text="error || '没有匹配的 SKU'" @visible-change="toggle" @change="select">
      <el-option v-if="current && !items.some(r=>r.id===current.id)" :value="String(current.id)" :label="current.sku" hidden/>
      <el-option v-for="row in items" :key="row.id" :value="String(row.id)" :label="row.sku" class="sku-option">
        <div class="candidate">
          <strong>{{ row.sku }}</strong> · {{ row.product_name || row.asin }}
          <small>{{ row.shop_name }} · {{ marketLabel(row.marketplace_id) }} · {{ row.asin }}</small>
        </div>
      </el-option>
      <template #footer v-if="more || error">
        <el-button link type="primary" :loading="busy" @mousedown.prevent @click="fetchPage(true)">{{ error ? '加载失败，点击重试' : '加载更多 SKU' }}</el-button>
      </template>
    </el-select>
    <el-input class="query" :model-value="modelValue" :prefix-icon="Search" clearable
      placeholder="商品名、SKU、ASIN、FNSKU 或品牌" @paste="paste" @keyup.enter="emit('search')"
      @update:model-value="emit('update:modelValue',$event)" @clear="emit('search')"/>
  </div>
</template>
<script setup>
import { ref, computed, onBeforeUnmount, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { getAmazonListings } from '@/services/api'
import { marketLabel } from '@/services/amazon/marketplaces'

const props=defineProps({shop:[Number,String], modelValue:String, listingId:String, selected:Object})
const emit=defineEmits(['update:modelValue','update:listingId','search'])
const items=ref([]), busy=ref(false), more=ref(false), error=ref(''), picked=ref(null)
const current=computed(()=>[picked.value,props.selected].find(r=>r && String(r.id)===props.listingId))
let revision=0, term='', open=false
function clear(){
  revision++
  items.value=[]
  error.value=''
  busy.value=more.value=false
}
watch(()=>props.shop,()=>{clear();picked.value=null})
onBeforeUnmount(clear)
function toggle(visible){
  open=visible
  if(open) request('')
  else revision++
}
function request(keyword){
  if(!open) return
  clear()
  term=keyword.trim()
  fetchPage()
}
async function fetchPage(append=false){
  if(!props.shop || busy.value || !open) return
  const id=++revision
  busy.value=true
  error.value=''
  try {
    const {data}=await getAmazonListings({workspace:1,shop_id:props.shop,suggest:1,keyword:term,
      before_id:append ? items.value.at(-1)?.id : undefined})
    if(id!==revision) return
    if(data.status!=='success') throw new Error()
    items.value=append ? items.value.concat(data.data.list) : data.data.list
    more.value=data.data.has_more
  } catch {
    if(id===revision) error.value='无法读取 SKU'
  } finally {
    if(id===revision) busy.value=false
  }
}
function select(value){
  picked.value=items.value.find(r=>String(r.id)===value)
  emit('update:listingId',value || '')
  if(value) emit('update:modelValue','')
  emit('search')
}
function paste(event){
  const raw=event.clipboardData?.getData('text') || ''
  if(/[\n\r\t]/.test(raw)){
    event.preventDefault()
    emit('update:modelValue',raw.trim().replace(/[\n\r\t]+/g,','))
  }
}
</script>
<style scoped>
.listing-search{display:flex;gap:10px;align-items:center}
.listing-search .sku-select{width:clamp(168px,12vw,238px)}
.query{width:clamp(270px,20vw,426px)}
.sku-option{height:54px;line-height:21px;padding:6px 18px}
.candidate{width:min(390px,60vw);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.candidate small{display:block;color:#78879e;font-size:12px;font-weight:400}
</style>
