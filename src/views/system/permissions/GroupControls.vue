<template>
  <el-button class="fold-all" :icon="allClosed ? Expand : Fold" :disabled="!groups.length" @click="toggle">
    {{ allClosed ? '全部展开' : '全部折叠' }}
  </el-button>
  <el-select :model-value="moduleId" aria-label="选择模块" placeholder="全部模块" clearable filterable
             style="width:150px" @update:model-value="select">
    <el-option v-for="group in options" :key="group.id" :label="group.label" :value="group.id" />
  </el-select>
</template>
<script setup>
import { computed } from 'vue'
import { Fold, Expand } from '@element-plus/icons-vue'
const props = defineProps({ groups: Array, options: Array, folded: Array, moduleId: [Number, String] })
const emit = defineEmits(['update:moduleId', 'update:folded'])
const allClosed = computed(() => props.groups.length > 0 && props.groups.every(g => props.folded.includes(g.id)))
function toggle () {
  emit('update:folded', allClosed.value ? [] : props.groups.map(g => g.id))
}
function select (value) {
  emit('update:moduleId', value ?? null)
}
</script>
<style scoped>
.fold-all {color:var(--ac-blue);background:#f5f8ff;border-color:#dbe4ff}
</style>
