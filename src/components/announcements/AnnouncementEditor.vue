<template>
  <el-dialog :model-value="true" width="min(850px,95vw)" align-center append-to-body
    :before-close="cancel" :close-on-click-modal="false" class="announcement-edit"
    :title="form.id ? '编辑更新公告' : '新建更新公告'">
    <div class="fields">
      <label>公告标题<el-input v-model="form.title" maxlength="100" placeholder="一句话概括本次更新" show-word-limit /></label>
      <label>版本号<el-input v-model="form.version" maxlength="40" :disabled="!!form.published_at" placeholder="例如 2027.01.02" /></label>
    </div>
    <div class="toolbar">
      <el-radio-group v-model="field">
        <el-radio-button value="summary">弹窗摘要</el-radio-button>
        <el-radio-button value="content">完整内容</el-radio-button>
      </el-radio-group>
      <div>
        <el-button v-for="tool in tools" :key="tool.label" text size="small" @click="insert(tool)">{{ tool.label }}</el-button>
      </div>
    </div>
    <el-input ref="editor" v-model="form[field]" :key="field" type="textarea" resize="none"
      :placeholder="field==='summary' ? '建议用 3 至 5 个要点，介绍最值得关注的变化。' : '说明更新了什么、如何使用、需要注意什么。'"
      :maxlength="field==='summary' ? 2000 : 50000" show-word-limit />
    <p class="tips">支持 Markdown。站内链接填写菜单路径，仅向有该菜单的用户提供跳转。图片和外链请使用可信的 HTTPS 地址。</p>
    <p class="scope">所有登录人员均可查看发布的公告。请勿包含店铺经营数据、客户信息或密钥。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template #footer>
      <div class="foot">
        <el-button :icon="View" :disabled="saving" @click="preview">预览公告</el-button>
        <div>
          <el-button :disabled="saving" @click="cancel">取消</el-button>
          <el-button type="primary" :loading="saving" @click="submit">
            {{ form.state==='published' ? '更新已发布内容' : form.state==='withdrawn' ? '保存修改' : '保存草稿' }}
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>
<script setup>
import { ref, nextTick } from 'vue'
import { ElMessageBox } from 'element-plus'
import { View } from '@element-plus/icons-vue'
import { save, failure } from '@/services/announcements'

const props=defineProps({ row:Object })
const emit=defineEmits(['close','saved','preview'])
const form=ref({...props.row}), field=ref('summary'), editor=ref()
const saving=ref(false), error=ref('')
const tools=[
  {label:'标题',start:'\n## ',text:'小标题',end:'\n'},
  {label:'加粗',start:'**',text:'重点',end:'**'},
  {label:'列表',start:'\n- ',text:'更新说明',end:'\n'},
  {label:'链接',start:'[',text:'前往使用',end:'](/reports/sku-sales)'},
  {label:'图片',start:'![',text:'功能截图',end:'](https://)'}
]
async function insert(tool) {
  const el=editor.value.textarea
  const a=el.selectionStart,b=el.selectionEnd,k=field.value
  const original=form.value[k], text=original.slice(a,b) || tool.text
  const next=original.slice(0,a)+tool.start+text+tool.end+original.slice(b)
  if (next.length>el.maxLength) { error.value='已超过字数上限'; return }
  form.value[k]=next
  await nextTick()
  el.focus()
  el.setSelectionRange(a+tool.start.length,a+tool.start.length+text.length)
}
async function cancel() {
  if(saving.value) return
  if(JSON.stringify(props.row)!==JSON.stringify(form.value)) {
    try { await ElMessageBox.confirm('放弃尚未保存的修改？','关闭编辑',{confirmButtonText:'放弃修改',cancelButtonText:'继续编辑'}) }
    catch { return }
  }
  emit('close')
}
function valid() {
  error.value=''
  for(const [key,name] of Object.entries({title:'标题',version:'版本号',summary:'弹窗摘要',content:'完整内容'})) {
    if(!form.value[key]?.trim()){
      error.value='请填写'+name
      if(['summary','content'].includes(key)) field.value=key
      return false
    }
  }
  return true
}
function preview(){ if(valid()) emit('preview',{...form.value}) }
async function submit() {
  if(!valid() || saving.value) return
  if(form.value.state==='published'){
    try { await ElMessageBox.confirm('保存后内容立即更新，已读人员不会收到新提醒。需要再次提醒请另建新版本。','更新已发布公告',{confirmButtonText:'确认更新',cancelButtonText:'返回编辑'}) }
    catch { return }
  }
  saving.value=true
  try {
    const {id,revision,version,title,summary,content}=form.value
    const item=await save({id,revision,version,title,summary,content})
    emit('saved',item)
  } catch(e) { error.value=failure(e) }
  finally { saving.value=false }
}
</script>
<style scoped>
.fields{display:grid;grid-template-columns:2fr 1fr;gap:14px;color:#314361}
.fields .el-input{margin-top:7px}
.toolbar,.foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.toolbar{margin:20px 0 12px}
.toolbar .el-button{margin:0;color:#456186}
:deep(.el-textarea__inner){height:clamp(155px,36vh,410px);padding:14px 16px 24px;line-height:1.75;background:#fafbfe}
.tips,.scope{font-size:12px;color:#718099;line-height:1.65;margin-top:9px}
.scope{color:#95611c;margin-top:3px}
:global(.announcement-edit.el-dialog){border-radius:14px;padding:22px;max-height:94vh;overflow:auto}
@media(max-width:560px){.fields{grid-template-columns:1fr}.toolbar{margin-top:12px}}
</style>
