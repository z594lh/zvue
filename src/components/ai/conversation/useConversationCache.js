import {watch, onBeforeUnmount} from 'vue'

// 只缓存当前登录者最近看过的阅读版，不落盘，不保留审计正文和图片。
export function useConversationCache(viewerId) {
  const entries=new Map()
  const clear=()=>entries.clear()
  watch(viewerId,clear,{flush:'sync'})
  onBeforeUnmount(clear)
  function save(id,rows,more,position){
    if(!id || !viewerId.value || !rows.length)return
    entries.delete(id)
    const recent=rows.slice(-60)
    const bytes=JSON.stringify(recent).length
    if(bytes>500000)return
    entries.set(id,{viewer:viewerId.value,rows:recent,more:more || rows.length>60,
      position:rows.length>60?null:position,expires:Date.now()+60000})
    if(entries.size>5)entries.delete(entries.keys().next().value)
  }
  function take(id){
    const entry=entries.get(id)
    entries.delete(id)
    if(entry?.viewer===viewerId.value && entry.expires>Date.now())return entry
  }
  return {save,take,clear}
}
