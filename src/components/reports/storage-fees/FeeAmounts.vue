<template>
  <span v-if="!fees.length">—</span>
  <div v-for="fee in fees" :key="fee.currency" class="fee-amount">{{ formatAmount(fee[field]) }} <small>{{ fee.currency || '币种未知' }}</small></div>
</template>
<script setup>
defineProps({ fees: { type: Array, default: () => [] }, field: { type: String, default: 'net_fee' } })
const formatAmount = value => value == null ? '—' : Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
</script>
<style scoped>
.fee-amount{font-variant-numeric:tabular-nums;line-height:1.8;white-space:nowrap}.fee-amount small{font-size:11px;color:#909399;margin-left:4px}
</style>
