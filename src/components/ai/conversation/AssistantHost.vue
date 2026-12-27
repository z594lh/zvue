<template>
  <Teleport to="body">
    <button v-if="allowed && !panel.visible" class="assistant-launcher" :class="{busy:panel.busy}" :style="position" aria-label="打开 AI 助手" title="AI 助手 · Alt + A" @pointerdown="startDrag" @pointermove="drag" @pointerup="endDrag" @click="launch">
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 16C5 8 11 5 17 5s11 4 11 11-6 11-12 11c-2 0-4-.5-5-1l-6 2 1.5-6A11 11 0 0 1 5 16Z" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M16 9c.9 5.2 2 6.2 7 7-5 .8-6.1 2-7 7-.8-5-2-6.2-7-7 5-.8 6.2-1.8 7-7Z"/></svg>
      <b v-if="panel.unread || panel.failed">{{ panel.unread || '!' }}</b>
    </button>
    <AiConversation v-if="allowed && panel.started" />
  </Teleport>
</template>
<script setup>
import {ref,watch,defineAsyncComponent,onMounted,onBeforeUnmount} from 'vue'
import {useRoute} from 'vue-router'
import {getUserPermissions} from '@/services/api'
import {panel,show,minimize,reset} from './assistant'
const AiConversation=defineAsyncComponent(()=>import('./AiConversation.vue'))
const route=useRoute()
const allowed=ref(false),position=ref({})
let moved=false,dragStart,token
function startDrag(e){
  moved=false
  const box=e.currentTarget.getBoundingClientRect()
  dragStart={x:e.clientX,y:e.clientY,left:box.left,top:box.top}
  e.currentTarget.setPointerCapture(e.pointerId)
}
function drag(e){
  if(!dragStart)return
  const x=e.clientX-dragStart.x,y=e.clientY-dragStart.y
  if(Math.hypot(x,y)<5 && !moved)return
  moved=true
  position.value={right:Math.max(8,Math.min(innerWidth-62,innerWidth-54-dragStart.left-x))+'px',bottom:Math.max(8,Math.min(innerHeight-62,innerHeight-54-dragStart.top-y))+'px'}
}
function endDrag(){dragStart=null}
function launch(e){if(!moved || !e.detail)show(panel.mode)}
function shortcut(e){
  if(allowed.value && e.altKey && e.code==='KeyA' && !e.repeat){
    e.preventDefault()
    if(panel.visible)minimize()
    else show(panel.mode)
  }
}
function check(){
  const next=localStorage.getItem('auth_token')
  if(next!==token){reset();token=next}
  allowed.value=!!token && getUserPermissions().includes('ai_chat:use')
  if(!allowed.value)reset()
}
function storage(e){if(e.key==='auth_token'){reset();location.reload()}else check()}
watch(()=>route.path,path=>{
  check()
  if(path==='/ai/chat' && allowed.value)show('center')
},{immediate:true})
onMounted(()=>{
  window.addEventListener('storage',storage)
  window.addEventListener('keydown',shortcut)
  window.addEventListener('erp-auth-change',check)
})
onBeforeUnmount(()=>{
  window.removeEventListener('storage',storage)
  window.removeEventListener('keydown',shortcut)
  window.removeEventListener('erp-auth-change',check)
  reset()
})
</script>
<style>
.assistant-launcher{position:fixed;bottom:30px;right:24px;z-index:1950;display:grid;place-items:center;width:54px;height:54px;background:linear-gradient(135deg,#4289ff,#6245d6);border:1px solid #ffffff80;color:white;border-radius:19px;box-shadow:0 6px 20px #3c46ae4d;touch-action:none;cursor:pointer}
.assistant-launcher:hover{filter:brightness(1.1)}
.assistant-launcher b{position:absolute;right:-4px;top:-5px;border-radius:20px;min-width:21px;padding:2px;background:#e24e69;border:2px solid white}
.assistant-launcher.busy{animation:assistantPulse 1.5s ease-in-out infinite alternate}
@keyframes assistantPulse{to{box-shadow:0 0 0 7px #6d6aef29}}
</style>
