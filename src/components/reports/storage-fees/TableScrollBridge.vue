<template><div ref="bar" v-show="overflow" class="table-scroll-bridge" tabindex="0" role="scrollbar" aria-label="表格顶部横向滚动条" aria-orientation="horizontal" :aria-valuemin="0" :aria-valuemax="maximum" :aria-valuenow="position" @pointerdown="startDrag" @pointermove="drag" @pointerup="endDrag" @pointercancel="endDrag" @keydown="keyboard"><div class="scroll-thumb" :style="{width: `${thumbPercent}%`, left: `${maximum ? position / maximum * (100 - thumbPercent) : 0}%`}" /></div></template>
<script setup>
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
const props = defineProps({ table: Object, refreshKey: [String, Number] })
const bar = ref(null), width = ref(0), viewport = ref(0), overflow = ref(false), position = ref(0)
const maximum = computed(() => Math.max(0, width.value - viewport.value))
const thumbPercent = computed(() => width.value ? Math.max(10, Math.min(100, viewport.value / width.value * 100)) : 100)
let wrap = null, observer = null, revision = 0
let dragging = false, dragStart = 0, scrollStart = 0
function setPosition(value) { if (wrap) { wrap.scrollLeft = Math.max(0, Math.min(maximum.value, value)); position.value = wrap.scrollLeft } }
function fromTable() { if (wrap) position.value = wrap.scrollLeft }
function measure() { if (!wrap) return; width.value = wrap.scrollWidth; viewport.value = wrap.clientWidth; overflow.value = maximum.value > 1; fromTable() }
function startDrag(event) { if (event.button !== 0 || !bar.value) return; event.preventDefault(); const rect = bar.value.getBoundingClientRect(); const travel = rect.width * (1 - thumbPercent.value / 100); if (!event.target.classList.contains('scroll-thumb')) setPosition((event.clientX - rect.left - rect.width * thumbPercent.value / 200) / Math.max(1, travel) * maximum.value); dragging = true; dragStart = event.clientX; scrollStart = position.value; bar.value.setPointerCapture(event.pointerId) }
function drag(event) { if (dragging && bar.value) setPosition(scrollStart + (event.clientX - dragStart) / Math.max(1, bar.value.clientWidth * (1 - thumbPercent.value / 100)) * maximum.value) }
function endDrag() { dragging = false }
function keyboard(event) { const step = {ArrowLeft: -80, ArrowRight: 80, PageUp: -viewport.value, PageDown: viewport.value}[event.key]; if (step != null) { event.preventDefault(); setPosition(position.value + step) } else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); setPosition(event.key === 'Home' ? 0 : maximum.value) } }
function dispose() { wrap?.removeEventListener('scroll', fromTable); observer?.disconnect(); wrap = null; observer = null }
async function bind() { const ticket = ++revision; dispose(); await nextTick(); if (ticket !== revision) return; wrap = props.table?.$el?.querySelector('.el-scrollbar__wrap'); if (!wrap) return; wrap.addEventListener('scroll', fromTable, {passive: true}); observer = new ResizeObserver(measure); observer.observe(wrap); const content = wrap.querySelector('.el-scrollbar__view'); if (content) observer.observe(content); measure() }
watch(() => [props.table, props.refreshKey], bind, {flush: 'post', immediate: true})
onBeforeUnmount(() => { revision++; dispose() })
</script>
<style scoped>
.table-scroll-bridge{position:relative;overflow:hidden;height:18px;background:#eef3fb;border:1px solid #dce5f2;border-radius:6px;margin:10px 0;touch-action:none;cursor:pointer}.scroll-thumb{position:absolute;top:3px;bottom:3px;border-radius:5px;background:#8ca3c8;cursor:grab}.scroll-thumb:active{cursor:grabbing;background:#6688bf}.table-scroll-bridge:focus-visible{outline:2px solid #8baaf0;outline-offset:2px}
</style>
