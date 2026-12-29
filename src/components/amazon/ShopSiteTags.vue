<template>
  <span class="shop-site">
    <span>{{ marketLabel(row.marketplace_id) }}</span>
    <span class="shop" :title="row.shop_name">{{ row.shop_name || '未命名店铺' }}</span>
  </span>
</template>

<script setup>
import { marketLabel } from '@/services/amazon/marketplaces'
defineProps({ row: { type: Object, required: true } })
</script>

<style scoped>
.shop-site { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; vertical-align: middle; line-height: 18px; font-size: 11px; font-weight: 500; }
.shop-site > span { flex: none; background: #eef4ff; color: #365eb5; padding: 0 6px; border-radius: 4px; white-space: nowrap; }
.shop-site .shop { flex: 0 1 auto; max-width: 130px; overflow: hidden; text-overflow: ellipsis; color: #117567; background: #eaf7f3; }
</style>
