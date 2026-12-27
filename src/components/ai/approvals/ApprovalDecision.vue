<template>
  <el-dialog v-model="visible" append-to-body destroy-on-close :close-on-click-modal="false"
    width="min(680px,94vw)" :title="reject?'拒绝所选行动':'确认执行所选行动'">
    <el-alert :type="reject?'info':'warning'" :closable="false"
      :title="reject?'拒绝会留痕，不修改平台。':'将真实修改 Amazon，执行人记为 AI 运营，您是确认人。关闭页面不会取消队列。'" />
    <p>共 {{ plans.length }} 个方案，{{ count }} 项行动。仅处理以下选中项。</p>
    <section class="selection">
      <div v-for="plan in plans" :key="plan.plan_id">
        <strong>#{{ plan.plan_id }} · {{ plan.product?.shop_name }} {{ plan.product?.asin }} {{ plan.product?.product_name }}</strong>
        <article v-for="a in plan.actions" :key="a.action_id">
          <b>{{ a.label }}</b> <small>{{ actionScope(a) }}</small>
          <div>{{ (a.params && actionParameters(a)) || change(a) }}</div>
        </article>
      </div>
    </section>
    <template v-if="reject">
      <p>拒绝原因将提供给同一商品后续 7 天内的方案分析。个人反馈仅自己可见，托管反馈由托管人员共享。</p>
      <el-select v-model="choice" placeholder="选择常用原因（可选）" clearable @change="value=>reason=value || ''">
        <el-option v-for="r in refusalReasons" :key="r" :value="r" :label="r"/>
      </el-select>
      <el-input v-model="reason" type="textarea" :rows="2" maxlength="300" show-word-limit placeholder="可补充或修改原因" style="margin-top:8px"/>
    </template>
    <template #footer>
      <el-button @click="visible=false">返回</el-button>
      <el-button :type="reject?'danger':'primary'" @click="finish">{{ reject?'确认拒绝':'确认真实执行' }}</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import {computed,ref} from 'vue'
import {actionScope, actionParameters} from '@/utils/aiActions'
import {refusalReasons} from '@/services/ai/approvals'
const visible=ref(false),plans=ref([]),reason=ref(''),choice=ref(''),reject=ref(false)
const count=computed(()=>plans.value.reduce((n,p)=>n+p.actions.length,0))
let confirm
function change(a){
  const display=v=>Array.isArray(v)?v.join('\n'):String(v??'—')
  return display(a.before)+' → '+display(a.after)+' '+(a.unit || '')
}
function open(items,decision,callback){
  plans.value=items
  reason.value=choice.value=''
  reject.value=decision==='reject'
  confirm=callback
  visible.value=true
}
function finish(){
  visible.value=false
  confirm(reason.value.trim())
}
defineExpose({open,close:()=>{visible.value=false}})
</script>
<style scoped>
.selection{max-height:40vh;overflow:auto;background:#f5f7fb;border-radius:10px;padding:14px;color:#25395a}
.selection>div+div{border-top:1px solid #dae2ef;margin-top:12px;padding-top:12px}
article{padding-top:10px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7}
small,p{color:#65748b;line-height:1.65}
</style>
