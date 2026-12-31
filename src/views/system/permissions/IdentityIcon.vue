<template>
  <span class="identity" :class="{ large }" :style="{color: ink,background: ink + '14'}">
    <el-icon v-if="row.code"><Shop v-if="row.purpose === 'shop'" /><UserFilled v-else /></el-icon>
    <el-image v-else-if="row.avatar" :src="row.avatar" fit="cover">
      <template #error>{{ initial }}</template>
    </el-image>
    <template v-else>{{ initial }}</template>
  </span>
</template>
<script setup>
import { computed } from 'vue'
import { Shop, UserFilled } from '@element-plus/icons-vue'
const props = defineProps({ row: Object, large: Boolean })
const ink = computed(() => props.row.code ? (props.row.purpose === 'shop' ? '#087974' : '#315dec') : ['#315dec', '#087974', '#8552bf', '#bc5d26', '#3a669b'][props.row.id % 5])
const initial = computed(() => props.row.account_type === 'ai' ? 'AI' : (props.row.nickname || props.row.username || '?')[0].toUpperCase())
</script>
<style scoped>
.identity,.el-image {display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:12px;font-weight:650;font-size:15px}
.large,.large .el-image {width:46px;height:46px;font-size:19px;border-radius:15px}
</style>
