<template>
  <section v-loading="busy">
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <template v-if="state">
      <div class="box">
        <el-alert v-if="state.unbound?.length" type="warning" :closable="false"
          :title="'请重新选择模型并发布，以下场景暂无可用绑定 · '+state.unbound.map(k=>scenes[k]||k).join('、')"/>
        <div class="strip"><h3>调用场景</h3><span class="hint">{{ state.revision?'已发布 v'+state.revision:'使用系统默认配置' }}</span></div>
        <div class="fields">
          <label v-for="(label,scene) in scenes" :key="scene">{{ label }}
            <el-select v-model="config.scenes[scene]" :disabled="!state.editable">
              <el-option v-for="a in state.adapters" :key="a.id" :value="a.id" :label="a.model"
                :disabled="!config.models[a.id].enabled || missingKey(a) || !a.scenes?.includes(scene)"/>
            </el-select>
          </label>
        </div>
        <p class="hint">仅显示服务端已登记的模型。凭证在服务器配置，页面只选择名称。个人对话可单独选模型，托管和摘要使用各自的配置。调用失败不会自动切换供应商。</p>
      </div>
      <div v-for="a in state.adapters" :key="a.id" class="box">
        <div class="strip"><h3>{{ a.model }} <el-tag v-if="a.scenes?.length===1" size="small">{{scenes[a.scenes[0]]}}专用</el-tag> <el-tag v-if="missingKey(a)" type="warning" size="small">服务端未配置凭证</el-tag></h3>
          <el-switch v-model="config.models[a.id].enabled" active-text="启用" :disabled="!state.editable || Object.values(config.scenes).includes(a.id) || (!config.models[a.id].enabled && missingKey(a))"/>
        </div>
        <p class="hint">{{ a.provider || a.id }} · {{ a.protocol }} · {{ a.tools?'支持工具调用':'仅文本' }} · {{a.images?'支持图片':'不支持图片'}} · 密钥由服务器管理</p>
        <div class="fields">
          <label v-if="a.credentials">服务端凭证
            <el-select v-model="config.models[a.id].credential" :disabled="!state.editable">
              <el-option v-for="slot in a.credentials" :key="slot" :value="slot" :label="slot==='default'?'默认凭证':slot"/>
            </el-select>
          </label>
          <label>超时（秒）<el-input-number v-model="config.models[a.id].timeout" :disabled="!state.editable" :min="30" :max="180" :precision="0"/></label>
          <label>单轮输出上限{{ a.summary_limit?'（含摘要）':'（不含摘要）' }}<el-input-number v-model="config.models[a.id].output_limit" :disabled="!state.editable" :min="1024" :max="a.max_output" :precision="0"/></label>
          <label>对话流式回复<el-switch v-model="config.models[a.id].stream" :disabled="!state.editable || !a.streaming"/></label>
        </div>
        <h4>每百万 Token 参考费率</h4>
        <template v-if="a.peak_hint">
          <el-switch :model-value="!!config.models[a.id].peak_rates" :disabled="!state.editable"
            active-text="分时计价" @change="value=>togglePeak(config.models[a.id],value)"/>
          <p v-if="config.models[a.id].peak_rates" class="hint">{{a.peak_hint}}</p>
        </template>
        <div class="fields">
          <label>计费币种<el-select v-model="config.models[a.id].currency" :disabled="!state.editable">
            <el-option label="人民币 CNY" value="CNY"/><el-option label="美元 USD" value="USD"/>
          </el-select></label>
          <label v-for="k in Object.keys(config.models[a.id].rates)" :key="k">{{ config.models[a.id].peak_rates?'空闲 · ':'' }}{{ priceLabels[k]||k }}
            <el-input v-model.trim="config.models[a.id].rates[k]" placeholder="未定价" :disabled="!state.editable" maxlength="13"/>
          </label>
        </div>
        <div v-if="config.models[a.id].peak_rates" class="fields peak">
          <label v-for="k in Object.keys(config.models[a.id].rates)" :key="k">高峰 · {{ priceLabels[k]||k }}
            <el-input v-model.trim="config.models[a.id].peak_rates[k]" placeholder="未定价" :disabled="!state.editable" maxlength="13"/>
          </label>
        </div>
        <p class="hint">按该模型每百万 Token 的实际报价填写。未发生的项目可留空，0 表示免费。更改币种不会自动换汇。</p>
      </div>
    </template>
    <div class="strip">
      <span class="hint">{{state?.editable?'发布后从下一次准备模型请求的任务起生效，历史费用保留原费率。':'当前仅可查看，发布需要「模型配置 · 修改」权限。'}}</span>
      <div><el-button @click="refresh">重新读取</el-button><el-button type="primary" :disabled="!state?.editable || !dirty" @click="save">发布配置</el-button></div>
    </div>
  </section>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getModels, publishModels } from '@/services/ai/platform'
import { scenes } from './labels'
import { priceLabels } from './usageFormat'
const state=ref(null),busy=ref(false),error=ref(''),initial=ref('')
const peakDrafts=new WeakMap()
function togglePeak(row,enabled){
  if(row.peak_rates)peakDrafts.set(row,row.peak_rates)
  row.peak_rates=enabled?(peakDrafts.get(row)||Object.fromEntries(Object.keys(row.rates).map(k=>[k,'']))):null
}
const config=computed(()=>state.value?.config)
const missingKey=a=>a.available && !a.available.includes(config.value.models[a.id].credential)
const dirty=computed(()=>initial.value!==JSON.stringify(config.value))
async function request(publish=false){
  busy.value=true
  error.value=''
  try{
    const res=publish?await publishModels({revision:state.value.revision,config:config.value}):await getModels()
    state.value=res.data.data
    initial.value=JSON.stringify(config.value)
    if(publish)ElMessage.success('模型配置已发布')
  }catch(e){error.value=e.response?.data?.message||'请求失败，请重试'}
  finally{busy.value=false}
}
async function refresh(){
  if(state.value && dirty.value)try{await ElMessageBox.confirm('放弃当前未发布的修改？')}catch{return}
  await request()
}
async function save(){
  try{await ElMessageBox.confirm('本次变更会影响后续个人对话及托管任务，确认发布？','发布模型配置')}catch{return}
  await request(true)
}
onMounted(()=>request())
</script>
<style scoped>
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(188px,1fr));gap:16px}
.fields.peak{margin-top:14px}
.fields label{font-size:13px;display:flex;flex-direction:column;gap:9px}
.fields .el-input-number{width:100%}
h4{margin:24px 0 15px;border-top:1px solid #eef1f4;padding-top:18px}
</style>
