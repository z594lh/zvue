<template>
  <section v-loading="busy">
    <h3>同组变体 · {{ row.parent_sku || row.sku }}</h3>
    <el-table :data="items" row-key="sku" max-height="380" @selection-change="select">
      <el-table-column v-if="canCopy" type="selection" width="46" :selectable="()=>!busy"/>
      <el-table-column prop="sku" label="SKU" width="165"/>
      <el-table-column prop="asin" label="ASIN" width="140"/>
      <el-table-column label="商品" min-width="250"><template #default="{row:r}">{{ r.product_name || r.item_name }}</template></el-table-column>
      <el-table-column prop="status" label="平台状态" width="205"/>
    </el-table>
    <template v-if="canCopy">
      <h3>从 {{ row.sku }} 复制文案至所选变体</h3>
      <el-checkbox-group v-model="fields" :disabled="busy" @change="reset">
        <el-checkbox v-for="(label,key) in labels" :key="key" :value="key">{{ label }}</el-checkbox>
        <el-checkbox v-for="i in 5" :key="i" :value="'bullet_point_'+i">卖点 {{ i }}</el-checkbox>
      </el-checkbox-group>
      <el-button :disabled="busy || !fields.length || !targets.length" @click="run(true)">预览变更</el-button>
      <el-button v-if="changes.length" :disabled="busy || failures.length>0" type="primary" @click="run(false)">确认提交 {{ changes.length }} 个变体</el-button>
      <article v-for="c in changes" :key="c.sku">
        <h4>{{ c.sku }}</h4>
        <div v-for="d in c.diff" :key="d.field">
          <b>{{ labels[d.field] || '五点描述' }}</b>
          <p>原内容 {{ display(d.before) }}</p><p>新内容 {{ display(d.after) }}</p>
        </div>
      </article>
      <p v-for="f in failures" :key="f.sku" class="fail">{{ f.sku }} {{ f.error }}</p>
    </template>
    <el-alert v-if="error" :title="error" type="warning" :closable="false"/>
  </section>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { getAmazonListingVariants, syncAmazonListingToVariants } from '@/services/api'
const props=defineProps({row:Object,editable:Boolean})
const emit=defineEmits(['refresh'])
const labels={item_name:'标题',title_differentiation:'亮点',product_description:'描述',generic_keyword:'搜索关键词'}
const items=ref([]), fields=ref([]), targets=ref([]), changes=ref([]), failures=ref([]), busy=ref(false), error=ref('')
const canCopy=computed(()=>props.editable && props.row.kind==='child')
const display=rows=>rows.map(r=>r.value).join('\n') || '—'
function reset(){changes.value=[];failures.value=[];error.value=''}
function select(rows){targets.value=rows.map(r=>r.sku);reset()}
onMounted(async()=>{
  busy.value=true
  try{
    const {data}=await getAmazonListingVariants(props.row.sku,props.row.shop_id)
    items.value=data.data.variants
  }catch(e){error.value=e.response?.data?.message || '无法读取变体'}
  finally{busy.value=false}
})
async function run(preview){
  if(busy.value || !canCopy.value) return
  if(!preview){
    try{await ElMessageBox.confirm('将向亚马逊提交以上变更。请核实每个变体的标题、规格及文案。','提交变体修改',{type:'warning'})}
    catch{return}
  }
  busy.value=true
  try{
    const payload={shop_id:props.row.shop_id,target_skus:targets.value,fields:fields.value,preview}
    if(!preview) payload.versions=Object.fromEntries(changes.value.map(c=>[c.sku,c.version]))
    reset()
    const {data}=await syncAmazonListingToVariants(props.row.sku,payload)
    failures.value=data.data.failures
    changes.value=data.data.changes || []
    if(!preview){
      if(failures.value.length) ElMessage.warning(data.message)
      else ElMessage.success(data.message)
      emit('refresh')
    }
  }catch(e){error.value=e.response?.data?.message || (preview?'预览失败':'提交结果待核实，请查看修改记录，勿直接重试')}
  finally{busy.value=false}
}
defineExpose({busy,dirty:computed(()=>!!changes.value.length)})
</script>
<style scoped>
h3{font-size:15px;margin:24px 0 12px}
.el-checkbox-group{margin-bottom:14px}
article{background:#f6f8fc;padding:14px 18px;border-radius:10px;margin:16px 0}
article p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;color:#587089}
article p:last-child{color:#08795c}
.fail{color:#b34525}
</style>
