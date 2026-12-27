<template>
  <article class="shared-message" :class="[role,{'technical-message':auxiliary}]">
    <div class="shared-content">
      <div v-if="!auxiliary" class="message-meta">
        <strong>{{ title }}</strong>
        <time v-if="time">{{ time }} 北京时间</time>
        <slot name="meta"/>
      </div>
      <div class="shared-bubble">
        <slot name="before"/>
        <div v-if="formatted" class="message-body answer-markdown" :class="{collapsed}" v-html="formatted"></div>
        <div v-else-if="text" class="message-body" :class="{collapsed,streaming}">{{ text }}</div>
        <el-button v-if="text && text.length>500" link type="primary" @click="collapsed=!collapsed">{{ collapsed?'… 展开完整内容':'收起' }}</el-button>
        <div v-if="text && !auxiliary" class="message-actions">
          <button @click="copy(text)"><el-icon><DocumentCopy/></el-icon>复制</button>
          <slot name="actions"/>
        </div>
        <slot/>
      </div>
    </div>
  </article>
</template>
<script setup>
import {DocumentCopy} from '@element-plus/icons-vue'
import {computed,ref} from 'vue'
import {renderAnswer} from './answerMarkdown'
import {ElMessage} from 'element-plus'
const props=defineProps({role:String,title:String,time:String,text:String,auxiliary:Boolean,streaming:Boolean})
const collapsed=ref(false)
// 流式阶段不逐片重排长文，完成后一次排版。复制与引用仍读原始 text。
const formatted=computed(()=>props.role==='assistant' && props.text && !props.streaming
  ? renderAnswer(props.text) : '')

async function copy(text){try{await navigator.clipboard.writeText(text);ElMessage.success('已复制')}catch{ElMessage.warning('请手动选择文字复制')}}
</script>

<style scoped>
.assistant-panel .answer-markdown{white-space:normal}
.answer-markdown :deep(p){margin:.7em 0}
.answer-markdown :deep(:is(h1,h2,h3,h4,h5,h6)){margin:1.35em 0 .55em;line-height:1.48;font-weight:650;font-size:1.08em}
.answer-markdown :deep(:is(h1,h2)){font-size:1.22em}
.answer-markdown :deep(strong){font-weight:650}
.answer-markdown :deep(:is(ol,ul)){margin:.65em 0;padding-left:1.6em}
.answer-markdown :deep(ol){list-style:decimal}
.answer-markdown :deep(ul){list-style:disc}
.answer-markdown :deep(li){margin:.3em 0;padding-left:.2em}
.answer-markdown :deep(blockquote){margin:.9em 0;border-left:3px solid #cbd5e1;padding-left:1em;color:#526071}
.answer-markdown :deep(hr){border:none;border-top:1px solid var(--edge);margin:1.25em 0}
.answer-markdown :deep(code){background:#f2f4f7;border-radius:4px;padding:.12em .32em;font-size:.92em}
.answer-markdown :deep(pre){background:#f2f4f7;border-radius:10px;padding:.8em 1em;overflow:auto}
.answer-markdown :deep(pre code){padding:0;white-space:pre}
.answer-markdown :deep(.answer-table){margin:1em 0;overflow-x:auto;border:1px solid #dfe4ea;border-radius:10px}
.answer-markdown :deep(table){width:100%;font-size:.94em;line-height:1.55;border-collapse:collapse;font-variant-numeric:tabular-nums}
.answer-markdown :deep(:is(th,td)){padding:.64em .9em;text-align:left;overflow-wrap:normal;min-width:4em}
.answer-markdown :deep(th){font-weight:600;background:#f4f6f9;color:#354359;white-space:nowrap}
.answer-markdown :deep(td){border-top:1px solid #e7ebf0}
.answer-markdown :deep(tr:hover td){background:#f8faff}
.answer-markdown :deep(> :first-child){margin-top:0}
.answer-markdown :deep(> :last-child){margin-bottom:0}
</style>
