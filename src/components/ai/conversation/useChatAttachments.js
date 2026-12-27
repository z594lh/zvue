import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { uploadImage } from '@/services/ai/assistant'

export function useChatAttachments({ canEdit, currentModel, selectedProducts, attachments, chatMode, persistDraft, draft }) {
  const picker=ref(),files=ref()
  function setProducts(rows){
    if(!canEdit.value)return
    selectedProducts.value=rows
    if(rows.length!==1)chatMode.value='discussion'
    persistDraft()
  }
  function add(type){
    if(!canEdit.value)return
    if(type==='products')picker.value.open(selectedProducts.value)
    else if(currentModel.value?.images===false)ElMessage.warning('当前模型不支持图片')
    else files.value.click()
  }
  async function upload(entry){
    if(!entry.file || entry.busy)return
    entry.error='';entry.busy=true
    try{
      entry.id=await uploadImage(entry.file)
      entry.local=entry.file
      entry.file=null
    }catch(e){entry.error=e.response?.data?.message || (e.response?.status===413?'图片超出服务器上传限制':e.code==='ECONNABORTED'?'图片上传超时，请重试':e.isAxiosError?'无法连接 ERP 图片服务，请稍后重试':e.message || '上传失败');ElMessage.warning(entry.error)}
    finally{entry.busy=false}
  }
  function addImages(list){
    if(!canEdit.value)return
    if(currentModel.value?.images===false){ElMessage.warning('当前模型不支持图片');return}
    for(const file of [...list].filter(f=>f.type.startsWith('image/'))){
      if(attachments.value.length>=6){ElMessage.warning('一次最多 6 张图片');break}
      attachments.value.push({key:crypto.randomUUID(),file})
      upload(attachments.value.at(-1))
    }
    persistDraft()
  }
  function onFiles(e){addImages(e.target.files);e.target.value=''}
  function paste(e){if(e.clipboardData?.files.length){e.preventDefault();addImages(e.clipboardData.files)}}
  function drop(e){addImages(e.dataTransfer.files)}
  function removeImage(i){attachments.value.splice(i,1);persistDraft()}
  function quote(item){draft.value=(draft.value+'\n> '+item.text.slice(0,1500)+'\n').slice(0,4000);persistDraft()}
  function reuse(item){
    setProducts(item.products || [])
    attachments.value=(item.images || []).map(id=>({key:id,id}))
    draft.value=item.text
    chatMode.value='discussion'
    persistDraft()
  }
  return { picker, files, setProducts, add, upload, onFiles, paste, drop, removeImage, quote, reuse }
}
