import { nextTick, ref, watch } from 'vue'

// 只有用户向上浏览时才请求历史，程序定位和折叠不继续翻页。
export function useChatScroll(viewport, visible, canLoad, loadEarlier, layout) {
  const armed = ref(false)
  const away = ref(false)
  let previous = 0

  function resetScroll(){
    previous = 0
    armed.value = false
    away.value = false
  }
  function onScroll(){
    const el = viewport.value
    if (!el || !visible()) return
    const top = el.scrollTop
    away.value = el.scrollHeight - top - el.clientHeight > 90
    if (armed.value && top < previous && top < 72 && canLoad()) {
      armed.value = false
      loadEarlier()
    }
    previous = top
  }
  function bottom(){
    armed.value = false
    away.value = false
    const el = viewport.value
    if (el) {
      el.scrollTop = el.scrollHeight
      previous = el.scrollTop
    }
  }
  // 切换窗口时让正在读的段落留在视野中，原本跟随新消息则继续跟随。
  watch(layout, async () => {
    const el=viewport.value
    if(!el || !visible())return
    armed.value=false
    if(!away.value){
      await nextTick()
      if(el===viewport.value && visible())bottom()
      return
    }
    const rect=el.getBoundingClientRect()
    const point=document.elementFromPoint(rect.left+rect.width/2,rect.top+12)
    const anchor=point?.closest('li,tr,p,pre,h1,h2,h3,h4,h5,h6,.message-body,.shared-message')
    if(!anchor || !el.contains(anchor))return
    const before=anchor.getBoundingClientRect()
    const fraction=Math.max(0,(rect.top-before.top)/Math.max(1,before.height))
    const offset=Math.max(0,before.top-rect.top)
    await nextTick()
    if(!visible() || !el.contains(anchor))return
    const after=anchor.getBoundingClientRect()
    el.scrollTop+=after.top-el.getBoundingClientRect().top+after.height*fraction-offset
    previous=el.scrollTop
  })
  async function collapseDetails(event){
    const section = event.currentTarget.closest('details')
    if (!section) return
    armed.value = false
    section.open = false
    await nextTick()
    if (!section.isConnected) return
    const summary = section.querySelector(':scope > summary')
    summary?.focus({ preventScroll:true })
    summary?.scrollIntoView({ block:'nearest', inline:'nearest' })
  }
  return { armed, away, onScroll, bottom, resetScroll, collapseDetails }
}
