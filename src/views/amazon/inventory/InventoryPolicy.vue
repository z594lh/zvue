<template>
  <el-dialog :model-value="true" width="590px" append-to-body :close-on-click-modal="false" :before-close="close" title="库存策略">
    <section v-loading="loading" class="policy">
      <div class="scope"><b>{{ sku || '店铺默认策略' }}</b><span>{{ inherited ? '使用上级设置' : '已单独配置' }}</span></div>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <template v-if="form">
        <h4>销售速度</h4>
        <el-radio-group v-model="form.speed">
          <el-radio-button value="weighted">加权平均</el-radio-button>
          <el-radio-button v-for="d in ['7','14','30']" :key="d" :value="d">近 {{ d }} 天</el-radio-button>
        </el-radio-group>
        <p>加权平均采用最近 7、14、30 个完整站点日的日均销量，权重依次为 50%、30%、20%。</p>
        <template v-for="group in groups" :key="group.title">
          <h4>{{ group.title }}</h4>
          <div class="fields">
            <label v-for="(label,key) in group.keys" :key="key">{{ label }}
              <el-input-number v-model="form[key]" :min="0" :max="365" :precision="0" controls-position="right"/>
            </label>
          </div>
        </template>
        <p>目标覆盖 <b>{{ target }} 天</b>，包括各环节周期与安全库存。保存后周转分析立即更新，定时预警从下次生成起采用新策略。</p>
      </template>
    </section>
    <template #footer>
      <el-button style="float:left" :disabled="inherited || loading || !form" @click="save(true)">{{ sku?'恢复店铺策略':'恢复系统默认' }}</el-button>
      <el-button @click="close">取消</el-button><el-button type="primary" :disabled="!form" :loading="loading" @click="save(false)">保存策略</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { read, writePolicy, message } from './workspace'
const props = defineProps({shop:Number,sku:String})
const emit = defineEmits(['close','saved'])
const groups = [
  {title:'预警阈值 · 天',keys:{urgent:'紧急缺货',low:'低库存',slow:'库存积压',idle:'无销量'}},
  {title:'补货周期 · 天',keys:{production:'采购生产',domestic:'国内备货',shipping:'国际运输',receiving:'接收上架',safety:'安全库存'}}
]
const form = ref(), loading = ref(false), inherited = ref(true), error = ref('')
const target = computed(()=>Object.keys(groups[1].keys).reduce((n,k)=>n+(form.value[k]||0),0))
function close(){ if(!loading.value) emit('close') }
const scope = {shop_id:props.shop,sku:props.sku}
onMounted(async()=>{
  loading.value=true
  try { const data=await read({...scope,part:'policy'}); form.value=data.settings; inherited.value=!data.custom }
  catch(e){ error.value=message(e) } finally {loading.value=false}
})
async function save(reset){
  loading.value=true
  try {
    await writePolicy({...scope,reset,settings:form.value})
    ElMessage.success(reset?'已恢复默认策略':'已保存库存策略')
    emit('saved')
  } catch(e){error.value=message(e)} finally {loading.value=false}
}
</script>
<style scoped>
.policy{padding:0 10px;min-height:120px;color:#334361}
.scope,.fields label{display:flex;align-items:center;justify-content:space-between}
.scope{background:#f1f5fd;padding:12px 16px;border-radius:8px;color:#28478a}
.fields{display:grid;grid-template-columns:1fr 1fr;gap:12px 32px}
.fields .el-input-number{width:118px}
h4{margin:20px 0 12px}
p{font-size:13px;color:#687892;line-height:1.7;margin:12px 0}
</style>
