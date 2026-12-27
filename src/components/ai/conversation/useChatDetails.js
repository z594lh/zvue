import { ref, onBeforeUnmount } from 'vue'
import { ElMessageBox } from 'element-plus'
import { getAiConversationOriginal, getAiConversationMemory, retryMemory } from '@/services/ai/assistant'

export function useChatDetails({ selectedId, canCompose, worker, sending, failure }) {
  let active=true,originalRevision=0,memoryRevision=0
  const originalVisible=ref(false),originalLoading=ref(false),originalTitle=ref(''),originalText=ref('')
  const downloadName=ref('原始消息.json')
  const memoryVisible=ref(false),memoryLoading=ref(false),memoryInfo=ref(null),memoryError=ref('')
  /** 点击附件才读取真实原文；会话切换/关闭不会将迟到内容显示成另一条消息。 */
  async function readOriginal(item){
    downloadName.value='原始消息.json'
    const revision=++originalRevision;originalVisible.value=true;originalLoading.value=true;originalTitle.value=item.attachment_name;originalText.value=''
    try{const {data}=await getAiConversationOriginal(selectedId.value,item.id);if(active && revision===originalRevision)originalText.value=JSON.stringify(data.data,null,2)}
    catch(e){if(active && revision===originalRevision)originalText.value=failure(e)}
    finally{if(active && revision===originalRevision)originalLoading.value=false}
  }
  /** 原文下载只在浏览器生成文件，不触发上传或模型请求。 */
  function download(){const url=URL.createObjectURL(new Blob([originalText.value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=downloadName.value;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  async function readMemory(){
    const sid=selectedId.value, current=++memoryRevision
    memoryVisible.value=true
    memoryLoading.value=true
    memoryError.value=''
    try {
      const {data}=await getAiConversationMemory(sid)
      if(current===memoryRevision)memoryInfo.value=data.data
    } catch(e) {
      if(current===memoryRevision)memoryError.value=failure(e)
    } finally {
      if(current===memoryRevision)memoryLoading.value=false
    }
  }
  /** 只补试记忆，不读取或清理草稿。 */
  async function retrySummary(){
    const sid=selectedId.value,attempt=memoryInfo.value?.last_attempt
    if(!attempt || !canCompose.value || !worker.value.online || sending.value)return
    try{await ElMessageBox.confirm('原摘要请求可能已计费。仅重新整理历史问答，保留当前草稿和附件。','重新生成会话摘要',{confirmButtonText:'确认重新请求（可能计费）',cancelButtonText:'取消',type:'warning'})}catch{return}
    if(!memoryVisible.value || !active || selectedId.value!==sid || !canCompose.value || memoryInfo.value?.last_attempt?.id!==attempt.id)return
    try{
      await retryMemory(sid,attempt.id)
      if(active && memoryVisible.value && selectedId.value===sid)await readMemory()
    }catch(e){if(active && selectedId.value===sid)memoryError.value=failure(e)}
  }
  function closeDetails(){
    originalRevision++
    memoryRevision++
    originalVisible.value=false
    originalText.value=''
    memoryVisible.value=false
    memoryInfo.value=null
  }
  onBeforeUnmount(()=>{active=false;closeDetails()})
  return { originalVisible, originalTitle, originalLoading, originalText, readOriginal, download, memoryVisible, memoryLoading, memoryInfo, memoryError, readMemory, retrySummary, closeDetails }
}
