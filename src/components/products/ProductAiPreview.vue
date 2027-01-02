<template>
  <el-dialog :model-value="true" title="AI 重新生成资料" width="min(780px,94vw)" append-to-body align-center
    :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <div class="preview">
      <div class="source">
        <b>资料来源</b>
        <el-select v-model="binding" :disabled="busy || !!result" aria-label="选择来源 Listing">
          <el-option v-for="item in links" :key="item.binding_id" :value="item.binding_id"
            :label="[item.shop_name,marketLabel(item.marketplace_id),item.sku,item.variant].filter(Boolean).join(' · ')" />
        </el-select>
      </div>
      <p v-if="record.bindings.length>1" class="warn">此档案由多个 SKU 共用。保存后所有关联都将使用新资料。</p>
      <p v-if="!result">勾选需要生成的字段。生成预览可能产生模型费用，生成结果不会自动保存。</p>
      <p v-else>请逐项核对建议。未生成或没有变化的内容将保留原值，HS 编码须人工核实。</p>
      <div class="fields">
        <div class="row header">
          <el-checkbox :model-value="all" :indeterminate="!!selected.length && !all" :disabled="busy || !options.length"
            @change="selected=$event?[...options]:[]">全选</el-checkbox>
          <span>当前表单</span><span>{{result?'AI 建议':'选中后'}}</span>
        </div>
        <div v-for="key in shown" :key="key" class="row">
          <el-checkbox :model-value="selected.includes(key)" :disabled="busy || !options.includes(key)"
            @change="toggle(key,$event)">{{labels[key]}}</el-checkbox>
          <span :class="{muted:!present(key)}">{{present(key)?form[key]:'空缺'}}</span>
          <span v-if="result" :class="options.includes(key)?'suggested':'muted'">
            {{!result[key]?'未生成，保留原值':options.includes(key)?result[key]:'与当前相同'}}
          </span>
          <span v-else :class="present(key)?'warn':'suggested'">{{present(key)?'可替换':'补空项'}}</span>
        </div>
      </div>
      <div class="summary">
        <span v-if="overwrites.length" class="warn">应用后将覆盖{{overwrites.map(k=>labels[k]).join('、')}}。</span>
        <span v-else>不会覆盖已有值。</span>
        <span>货值、成本、重量、尺寸和图片保持不变。</span>
      </div>
      <p v-if="error" class="warn" role="alert">{{error}}</p>
    </div>
    <template #footer>
      <el-button :disabled="busy" @click="emit('close')">取消</el-button>
      <el-button v-if="result" @click="reset">重新选择</el-button>
      <el-button v-if="!result" class="generate-preview" type="primary" :loading="busy" :disabled="!selected.length"
        @click="generate">{{busy?'正在生成建议':'生成预览 · '+selected.length+' 项'}}</el-button>
      <el-button v-else class="apply-preview" type="primary" :disabled="!selected.length"
        @click="apply">确认填入表单 · {{selected.length}} 项</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import { computed, ref } from 'vue'
import { previewProductFields } from '@/services/api'
import { marketLabel } from '@/services/amazon/marketplaces'
const props=defineProps({record:Object,links:Array,form:Object,labels:Object})
const emit=defineEmits(['apply','close'])
const keys=['product_name','declare_name_cn','declare_name_en','material_cn','material_en','purpose','hs_code']
const present=key=>!!props.form[key]?.trim()
const binding=ref(props.links[0].binding_id)
const selected=ref(keys.filter(k=>!present(k))), requested=ref([])
const result=ref(null),busy=ref(false),error=ref('')
const shown=computed(()=>result.value?requested.value:keys)
const options=computed(()=>result.value?shown.value.filter(k=>result.value[k] && result.value[k]!==props.form[k]):keys)
const all=computed(()=>!!options.value.length && selected.value.length===options.value.length)
const overwrites=computed(()=>selected.value.filter(present))
function toggle(key,checked){
  selected.value=checked?[...selected.value,key]:selected.value.filter(k=>k!==key)
}
function reset(){
  result.value=null
  selected.value=[...requested.value]
}
async function generate(){
  if(busy.value || !selected.value.length)return
  error.value=''
  busy.value=true
  requested.value=keys.filter(k=>selected.value.includes(k))
  try{
    const {data}=await previewProductFields(props.record.id,{
      binding_id:binding.value,revision:props.record.revision,fields:requested.value
    })
    result.value=data.data.values
    selected.value=options.value.filter(k=>!present(k))
  }catch(e){
    error.value=e.response?.data?.message || '生成失败，当前表单已保留，请稍后重试。'
  }finally{busy.value=false}
}
function apply(){
  const picked=options.value.filter(k=>selected.value.includes(k))
  if(picked.length)emit('apply',Object.fromEntries(picked.map(k=>[k,result.value[k]])))
}
</script>
<style scoped>
.preview{max-height:66vh;overflow:auto;font-size:13px;line-height:1.6;color:var(--el-text-color-regular)}
.source{display:flex;align-items:center;gap:14px}
.source b{white-space:nowrap}
.fields{border:1px solid var(--el-border-color-light);border-radius:10px;overflow:hidden}
.row{display:grid;grid-template-columns:125px minmax(0,1fr) minmax(0,1fr);padding:6px 14px;gap:12px;align-items:center;overflow-wrap:anywhere}
.row+.row{border-top:1px solid var(--el-border-color-lighter)}
.header{background:var(--el-fill-color-light);font-weight:600}
.muted{color:var(--el-text-color-secondary)}
.warn{color:#a3580a}
.suggested{color:#087763}
.summary{background:var(--el-fill-color-light);border-radius:8px;padding:10px 14px;margin-top:14px}
@media(max-width:600px){.row{grid-template-columns:1fr 1fr}.row :deep(.el-checkbox){grid-column:1/-1}}
</style>
