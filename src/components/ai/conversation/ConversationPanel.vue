<template>
  <div v-if="visible && mode!=='floating'" class="assistant-shade" :style="{zIndex:level-1}" @click.self="emit('minimize')"></div>
  <section v-show="visible" class="assistant-panel" :class="mode" :style="{zIndex:level}" role="dialog" :aria-label="title">
    <section class="managed-chat" v-loading="loading" v-bind="$attrs">
      <header class="assistant-head">
        <button title="历史对话" aria-label="历史对话" :aria-expanded="historyOpen" @click="emit('update:historyOpen',!historyOpen)"><el-icon><Fold/></el-icon></button>
        <strong>{{ title }}</strong>
        <span class="personal">{{ audience }}</span>
        <div v-if="!historyOpen" class="compact-actions">
          <slot name="actions"/>
          <button type="button" title="刷新" aria-label="刷新" @click="emit('refresh')"><el-icon><Refresh/></el-icon></button>
        </div>
        <div class="head-actions">
          <div class="window-controls" role="group" aria-label="窗口控制">
            <button type="button" title="最小化" aria-label="最小化" @click="shrink">
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 6.5H11"/></svg>
            </button>
            <button type="button" :title="sizeLabel" :aria-label="sizeLabel"
              @click="emit('update:mode',mode==='center'?'maximized':'center')">
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <rect v-if="mode==='center'" x="1.5" y="1.5" width="9" height="9" rx="1"/>
                <g v-else><rect x="1.5" y="3.5" width="7" height="7" rx="1"/><path d="M3.5 3.5v-1a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1"/></g>
              </svg>
            </button>
            <button type="button" class="window-close" title="关闭" aria-label="关闭" @click="emit('minimize')">
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9m0-9-9 9"/></svg>
            </button>
          </div>
        </div>
      </header>
      <el-alert v-if="error" :title="error" type="error" @close="emit('update:error','')"/>
      <div class="chat-layout">
        <aside v-show="historyOpen" class="chat-sessions">
          <div v-if="historyOpen" class="session-actions">
            <slot name="actions"/>
            <button type="button" title="刷新" aria-label="刷新" @click="emit('refresh')">
              <el-icon><Refresh/></el-icon><span v-if="!$slots.actions">刷新托管对话</span>
            </button>
          </div>
          <slot name="history"/>
        </aside>
        <main class="chat-main"><slot/></main>
      </div>
      <slot name="dialogs"/>
    </section>
  </section>
</template>
<script>
export default {inheritAttrs:false}
</script>
<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import {useZIndex} from 'element-plus'
import {Fold,Refresh} from '@element-plus/icons-vue'

const props=defineProps({
  title:String,audience:String,visible:Boolean,mode:String,historyOpen:Boolean,
  loading:Boolean,error:String,serial:Number
})
const emit=defineEmits(['update:historyOpen','update:mode','update:error','refresh','minimize'])
const {nextZIndex}=useZIndex()
const level=ref(1999)
watch(()=>[props.visible,props.serial],()=>{if(props.visible)level.value=nextZIndex()},{immediate:true})
const desktop=window.matchMedia('(min-width:855px)')
function syncSidebar(){
  emit('update:historyOpen',props.mode!=='floating' && desktop.matches)
}
watch(()=>props.mode,(mode,previous)=>{
  if(mode==='floating' || previous==='floating')syncSidebar()
})
desktop.addEventListener('change',syncSidebar)
onBeforeUnmount(()=>desktop.removeEventListener('change',syncSidebar))
// 右下角小窗再次最小化时收回入口，关闭也只隐藏，不结束任务。
function shrink(){
  if(props.mode==='floating')emit('minimize')
  else emit('update:mode','floating')
}
const sizeLabel=computed(()=>props.mode==='center'?'最大化':'还原')
</script>

<style src="./conversation.css"></style>
