<template>
  <el-dialog v-model="visible" title="添加 ASIN" width="min(640px,94vw)" append-to-body destroy-on-close>
    <el-input v-model="term" clearable placeholder="搜索中文名、SKU 或 ASIN" @input="search" @keyup.enter="load(1)" />
    <div class="choices" v-loading="loading">
      <el-alert v-if="error" type="error" :title="error"/>
      <button v-for="r in list" :key="r.id" type="button" :aria-pressed="has(r)" @click="toggle(r)">
        <img v-if="r.main_image_url" :src="r.main_image_url" alt=""/><span><strong>{{r.product_name || r.item_name || r.asin}}</strong>
        <small>{{r.shop_name}} · {{r.asin}} · {{r.sku}} · {{r.owner_name || '未分配'}}</small></span>
        <el-tag :type="r.is_managed?'success':'info'" size="small">{{r.is_managed?'已托管':'未托管'}}</el-tag>
        <el-icon v-if="has(r)"><Check/></el-icon>
      </button>
      <el-empty v-if="!list.length && !error && !loading" description="没有符合条件的商品"/>
    </div>
    <el-pagination layout="prev,pager,next" :page-size="20" :total="total" :current-page="page" @current-change="load"/>
    <template #footer>
      <span>已选 {{chosen.length}} / 10</span> <el-button @click="visible=false">取消</el-button>
      <el-button type="primary" @click="confirm">确定</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import {ref,onBeforeUnmount} from 'vue'
import {Check} from '@element-plus/icons-vue'
import {getAiProducts} from '@/services/ai/workspace'
const emit=defineEmits(['select'])
const visible=ref(false),term=ref(''),list=ref([]),chosen=ref([]),loading=ref(false),page=ref(1),total=ref(0),error=ref('')
let timer,version=0
async function load(n){
  clearTimeout(timer)
  const v=++version
  page.value=n;loading.value=true;error.value=''
  try{
    const {data:{data}}=await getAiProducts({q:term.value.trim(),page:n,page_size:20})
    if(v===version){list.value=data.list;total.value=data.total}
  }catch(e){if(v===version){list.value=[];error.value=e.response?.data?.message || '无法读取商品'}}
  finally{if(v===version)loading.value=false}
}
function search(){clearTimeout(timer);timer=setTimeout(()=>load(1),250)}
function has(row){return chosen.value.some(r=>r.id===row.id)}
function toggle(row){
  if(has(row))chosen.value=chosen.value.filter(r=>r.id!==row.id)
  else if(chosen.value.length<10)chosen.value.push(row)
}
function open(rows){chosen.value=[...rows];term.value='';visible.value=true;load(1)}
function confirm(){emit('select',chosen.value);visible.value=false}
function close(){visible.value=false;version++;clearTimeout(timer)}
defineExpose({open,close})
onBeforeUnmount(close)
</script>
<style scoped>
.choices{margin:10px 0;max-height:50vh;min-height:120px;overflow:auto}
.choices button{display:flex;align-items:center;gap:10px;text-align:left;border:none;border-bottom:1px solid #edf1f7;width:100%;padding:10px;background:white;color:#243957;cursor:pointer}
.choices button:hover,.choices button[aria-pressed=true]{background:#f0f5ff;color:#365cdb}
.choices img{width:44px;height:44px;object-fit:contain}
.choices button>span:first-of-type{flex:1;min-width:0}
.choices strong{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.choices small{display:block;margin-top:6px;color:#6c7e97}
</style>