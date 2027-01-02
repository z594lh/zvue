<template>
  <div class="bulletin-text" :class="{brief}" @click="visit" v-html="html" />
</template>
<script setup>
import { computed } from 'vue'
import { renderMarkdown } from './announcementMarkdown'
const props = defineProps({ text:String, brief:Boolean, menus:Array, preview:Boolean })
const emit = defineEmits(['visit'])
const html = computed(() => renderMarkdown(props.text,props.menus))
function visit(e) {
  const link = e.target.closest('a')
  if (!link) return
  if (props.preview) { e.preventDefault(); return }
  if (link.dataset.route) {
    e.preventDefault()
    emit('visit',link.getAttribute('href'))
  }
}
</script>
<style scoped>
.bulletin-text{font-size:14px;color:#415571;line-height:1.85;overflow-wrap:anywhere}
.bulletin-text :deep(h2),.bulletin-text :deep(h1){font-size:18px;color:#172f55;margin:22px 0 10px;padding-bottom:7px;border-bottom:1px solid #e9eef8}
.bulletin-text :deep(h3){font-size:15px;margin:18px 0 6px;color:#243d61}
.bulletin-text :deep(p){margin:0 0 10px}
.bulletin-text :deep(strong){color:#203756}
.bulletin-text :deep(a){color:#315dd9;text-decoration:none;font-weight:500}
.bulletin-text :deep(.restricted){color:#78879e;font-size:12px;cursor:help}
.bulletin-text :deep(a:hover){text-decoration:underline}
.bulletin-text :deep(img){max-width:100%;display:block;border-radius:9px;margin:12px 0}
.bulletin-text :deep(ul),.bulletin-text :deep(ol){padding-left:20px;margin:8px 0}
.bulletin-text :deep(li){margin:6px 0}
.bulletin-text :deep(li::marker){color:#5377d8}
.bulletin-text :deep(.scroll-table),.bulletin-text :deep(pre){overflow:auto}
.bulletin-text :deep(table){border-collapse:collapse;width:100%;font-size:13px}
.bulletin-text :deep(th),.bulletin-text :deep(td){padding:8px;border:1px solid #e1e8f4;text-align:left}
.bulletin-text :deep(th),.bulletin-text :deep(pre),.bulletin-text :deep(blockquote){background:#f4f7fd;padding:10px}
.bulletin-text :deep(>:first-child){margin-top:0}
.brief :deep(>ul){padding:0;list-style:none;margin:16px 0 0}
.brief :deep(>ul>li){position:relative;background:#f6f8fd;padding:12px 16px 12px 32px;border-radius:10px;margin:8px 0}
.brief :deep(>ul>li:before){content:'';position:absolute;top:22px;left:14px;width:7px;height:7px;border-radius:2px;background:#5476eb}
.brief :deep(>ul>li:nth-child(even):before){background:#10a893}
.brief :deep(>ul>li a){white-space:normal;font-size:13px}
.brief :deep(>ul>li a[data-route]:after){content:' ↗'}
</style>
