import { inject, onBeforeUnmount, onMounted, provide, reactive, shallowRef } from 'vue'
import '@/styles/visit-marks.css'

const scope = Symbol('visitMarks')
const key = parts => JSON.stringify(parts.map(String))

// 每个工作区页签各自保存，子组件和弹层共用。仅传业务标识，不保存链接或正文。
export function provideVisitMarks() {
  const marks = reactive(new Map())
  const latestRow = shallowRef(null)
  let last = []

  function reset() {
    marks.clear()
    last = []
    latestRow.value = null
  }
  onMounted(() => window.addEventListener('erp-auth-change', reset))
  onBeforeUnmount(() => window.removeEventListener('erp-auth-change', reset))

  function mark(parts, { group, row } = {}) {
    for (const id of last) marks.set(id, 'seen')
    last = group ? [key(parts), key(group)] : [key(parts)]
    for (const id of last) marks.set(id, 'latest')
    latestRow.value = row
  }

  // 外层入口只展示子项访问状态，展开弹层本身不算访问。
  function indicator(parts) {
    const status = marks.get(key(parts))
    if (!status) return {}
    const latest = status === 'latest'
    return {
      class: { 'visit-seen': true, 'visit-latest': latest },
      'aria-description': latest ? '最近查看' : '已查看'
    }
  }

  function visit(parts, options) {
    const record = () => mark(parts, options)
    return {
      ...indicator(parts),
      onClick: record,
      onAuxclick: event => { if (event.button === 1) record() }
    }
  }

  const api = { visit, indicator, mark, latestRow }
  provide(scope, api)
  return api
}

export function useVisitMarks() {
  return inject(scope, null) || provideVisitMarks()
}
