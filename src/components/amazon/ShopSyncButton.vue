<template>
  <el-button v-if="shops.length <= 1" :type="type" :loading="loading" :disabled="!shops.length"
    :icon="RefreshRight" @click="emit('sync', shops[0].id)">{{ label }}</el-button>
  <el-dropdown v-else trigger="click" :disabled="loading" @command="id => emit('sync', id)">
    <el-button :type="type" :loading="loading" :icon="RefreshRight">
      {{ label }}<el-icon class="el-icon--right"><ArrowDown /></el-icon>
    </el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item disabled>选择本次同步的店铺</el-dropdown-item>
        <el-dropdown-item v-for="s in shops" :key="s.id" :command="s.id">
          {{ s.shop_name }} · {{ marketLabel(s.marketplace_id) }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
import { ArrowDown, RefreshRight } from '@element-plus/icons-vue'
import { marketLabel } from '@/services/amazon/marketplaces'
defineProps({
  shops: { type: Array, required: true }, label: { type: String, required: true },
  loading: Boolean, type: { type: String, default: 'primary' }
})
const emit = defineEmits(['sync'])
</script>
