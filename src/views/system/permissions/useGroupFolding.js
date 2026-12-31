import { computed, ref, watch } from 'vue'

// 默认按当前分组收起，异步取回的分组也遵循同一规则。检索时展开匹配项，手动操作优先。
export function useGroupFolding (groups, keyword, moduleId, scroll, mode = ref(0)) {
  const manual = ref(null)
  const folded = computed({
    get: () => manual.value ?? (keyword.value.trim() || moduleId.value != null ? [] : groups.value.map(g => g.id)),
    set: ids => { manual.value = ids }
  })
  watch([mode, moduleId, keyword], () => {
    manual.value = null
    if (scroll.value) scroll.value.scrollTop = 0
  })
  return folded
}
