<template>
  <span class="shop-label"><span :title="row.shop_name">{{row.shop_name || '店铺 '+row.shop_id}}</span><span>{{marketLabel(row.marketplace_id)}}</span></span>
</template>
<script setup>
import { marketLabel } from '@/services/amazon/marketplaces'
defineProps({row:{type:Object,required:true}})
</script>
<style scoped>
.shop-label{display:inline-flex;align-items:center;gap:5px;vertical-align:middle;font-size:12px;font-weight:500}
.shop-label span{color:#107568;background:#e5f7f3;padding:1px 6px;line-height:19px;border-radius:5px;white-space:nowrap;max-width:132px;overflow:hidden;text-overflow:ellipsis}
.shop-label span+span{color:#4565aa;background:#edf2ff}
</style>
