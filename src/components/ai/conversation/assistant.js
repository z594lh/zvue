import {reactive} from 'vue'
import {ElMessage} from 'element-plus'
import {resolveAiProduct} from '@/services/ai/workspace'

export const panel=reactive({visible:false,started:false,mode:'center',entry:null,requestedSession:null,serial:0,unread:0,busy:false,failed:false})
let revision=0
export function show(mode=panel.mode){
  panel.mode=mode
  panel.started=true
  panel.visible=true
}
export function openSession(id){
  revision++
  panel.entry=null
  panel.requestedSession=String(id)
  panel.serial++
  show('center')
}
export function minimize(){revision++;panel.visible=false;panel.mode='center'}
export function reset(){
  minimize()
  Object.assign(panel,{entry:null,requestedSession:null,started:false,unread:0,busy:false,failed:false,mode:'center',serial:0})
}
export async function open(params){
  const version=++revision
  try {
    const {data}=await resolveAiProduct(params)
    if(version!==revision)return
    panel.entry=data.data
    panel.serial++
    show('center')
  }catch(e){if(version===revision)ElMessage.error(e.response?.data?.message || '无法读取商品')}
}
