<template>
  <el-dialog v-model="visible" width="min(760px,95vw)" align-center :close-on-click-modal="false"
    :before-close="leave" @closed="emit('close')" append-to-body>
    <template #header><div class="heading">税务与清关资料 <el-tag effect="plain">{{shop.shop_name}}</el-tag></div></template>
    <div v-loading="loading" class="body">
      <p class="note">按货件目的国维护实际申报主体。VAT 是增值税登记号，EORI 用于海关识别主体。没有适用登记号时，无需新增。</p>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <template v-if="!form">
        <div class="bar"><b>登记资料 · {{rows.length}}</b><el-button type="primary" plain @click="edit()">＋ 新增主体</el-button></div>
        <el-empty v-if="!loading && !rows.length" :image-size="74" description="尚未配置，发票税号留空"/>
        <div v-for="row in rows" :key="row.id" class="card">
          <el-tag :type="row.active?'primary':'info'">{{row.country}}</el-tag>
          <div><b>{{row.entity}}</b> <small v-if="!row.active">已停用</small>
            <p>VAT {{mask(row.vat_number)}}  ·  EORI {{mask(row.eori_number)}}</p>
          </div>
          <el-button link type="primary" @click="edit(row)">查看与编辑</el-button>
        </div>
      </template>
      <el-form v-else label-position="top" :disabled="loading" @submit.prevent>
        <div class="grid">
          <el-form-item label="申报主体全称" required><el-input v-model.trim="form.entity" maxlength="160" placeholder="与登记资料一致"/></el-form-item>
          <el-form-item label="适用目的国" required><el-input v-model.trim="form.country" maxlength="2" placeholder="两位代码，如 DE"/></el-form-item>
          <el-form-item label="VAT 增值税登记号"><el-input v-model.trim="form.vat_number" maxlength="50"/></el-form-item>
          <el-form-item label="EORI 海关登记号"><el-input v-model.trim="form.eori_number" maxlength="50"/></el-form-item>
        </div>
        <el-switch v-model="form.active" :active-value="1" :inactive-value="0" active-text="用于发票导出"/>
        <p>登记号至少填写一项。请按实际资料核对，系统不验证登记有效性。</p>
      </el-form>
    </div>
    <template #footer>
      <el-button :disabled="loading" @click="form?cancel():visible=false">{{form?'取消编辑':'关闭'}}</el-button>
      <el-button v-if="form" type="primary" :loading="loading" @click="save">保存资料</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage,ElMessageBox } from 'element-plus'
import { getShopCustoms,saveShopCustoms } from '@/services/api'
const props=defineProps({shop:{type:Object,required:true}})
const emit=defineEmits(['close'])
const visible=ref(true),loading=ref(false),error=ref(''),rows=ref([]),form=ref(null)
let original=''
const mask=v=>v?'•••• '+v.slice(-4):'未填写'
function edit(row){
  form.value=row?{...row}:{country:'',entity:'',vat_number:'',eori_number:'',active:1}
  original=JSON.stringify(form.value)
}
async function cancel(){
  if(form.value && original!==JSON.stringify(form.value)){
    try{await ElMessageBox.confirm('尚有修改未保存，确定放弃吗？','放弃修改',{confirmButtonText:'放弃',cancelButtonText:'继续编辑'})}
    catch{return false}
  }
  form.value=null
  return true
}
async function leave(done){if(!loading.value && await cancel())done()}
async function load(){
  loading.value=true
  error.value=''
  try{rows.value=(await getShopCustoms(props.shop.id)).data.data}
  catch{rows.value=[];error.value='未能读取清关资料，请关闭后重试'}
  finally{loading.value=false}
}
async function save(){
  loading.value=true
  try{
    await saveShopCustoms(props.shop.id,form.value)
    form.value=null
    ElMessage.success('清关资料已保存')
    await load()
  }catch(e){ElMessage.error(e.response?.data?.message || '保存失败，请重试')}
  finally{loading.value=false}
}
onMounted(load)
</script>
<style scoped>
.heading,.bar,.card{display:flex;align-items:center;gap:14px;color:#203955}
.heading{font-size:18px;font-weight:650}.body{max-height:64vh;overflow:auto;padding:0 6px}
.note{padding:12px 16px;border-radius:10px;background:#f0f5ff;color:#385788;margin:0 0 18px}
.bar,.card{justify-content:space-between}.card{padding:16px 4px;border-bottom:1px solid #e4eaf4}
.card div{flex:1;overflow-wrap:anywhere}p,small{color:#637891;line-height:1.65;margin:6px 0 0}
.grid{display:grid;grid-template-columns:1fr 1fr;column-gap:20px}
@media(max-width:600px){.grid{grid-template-columns:1fr}}
</style>
