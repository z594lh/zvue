<template>
  <div class="conversation-progress">
    <span role="status" aria-live="polite">
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2"/>
        <path d="M10 1.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>
        <path fill="currentColor" d="M10 4.5Q10.7 9.3 15.5 10Q10.7 10.7 10 15.5Q9.3 10.7 4.5 10Q9.3 9.3 10 4.5Z"/>
      </svg>
      {{label}}
    </span>
    <slot/>
  </div>
</template>
<script setup>
import {computed} from 'vue'
const props=defineProps({task:Object,writing:Boolean})
// 只显示接口实际阶段，流式文本到达后优先显示正在回复。
const phases={
  preparing:'正在准备资料',analyzing:'正在分析',processing_reply:'正在核对回答',
  supplementing:'正在补充资料',correcting:'正在修正方案',executing:'正在执行并核对结果'
}
const label=computed(()=>{
  if(!props.task)return '正在发送'
  if(props.task.status==='queued')return '正在排队'
  if(props.writing && props.task.phase==='analyzing')return '正在回复'
  return phases[props.task.phase] || (props.writing?'正在回复':'正在处理')
})
</script>
<style scoped>
.conversation-progress,.conversation-progress span{display:flex;align-items:center;gap:9px}
.conversation-progress{color:#737780;font-size:13px;line-height:24px;margin:12px 0 18px;justify-content:space-between;flex-wrap:wrap}
svg{color:#187869}
svg path:first-of-type{transform-origin:center;animation:chat-spin .88s linear infinite}
@keyframes chat-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){svg path{animation:none}}
</style>
