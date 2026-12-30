<template>
  <div class="goods">
    <div class="good" v-for="item in visible" :key="item.order_item_id">
      <el-image v-if="item.local_image_url" :src="item.local_image_url" fit="contain" lazy
        :preview-src-list="[item.local_image_url]" preview-teleported hide-on-click-modal>
        <template #error><el-icon><Box /></el-icon></template>
      </el-image>
      <el-icon v-else class="placeholder"><Box /></el-icon>
      <div class="info">
        <div class="name" :title="item.title">{{ item.name_cn || item.title || item.seller_sku }}</div>
        <div class="ids"><span>{{ item.seller_sku }}</span><span>{{ item.asin }}</span></div>
      </div>
      <span v-if="full || items.length > 1" class="qty">× {{ item.quantity_ordered }}</span>
    </div>
    <el-button v-if="items.length > 2 && !full" link type="primary" @click="expanded = !expanded">{{ expanded ? '收起' : '还有 ' + (items.length - 2) + ' 种商品' }}</el-button>
    <span v-if="!items.length">暂无明细</span>
  </div>
</template>
<script setup>
import { Box } from '@element-plus/icons-vue'
import { computed, ref } from 'vue'
const props = defineProps({ items: { type: Array, required: true }, full: Boolean })
const expanded = ref(false)
const visible = computed(() => expanded.value || props.full ? props.items : props.items.slice(0, 2))
</script>
<style scoped>
.good,.ids{display:flex;align-items:center;gap:12px}
.good+.good{margin-top:10px}
.good .el-image,.placeholder{flex:none;width:48px;height:48px;border:1px solid #e6ecf5;border-radius:8px;background:white;color:#8797b1;display:grid;place-items:center}
.info{flex:1;min-width:0;line-height:1.6}
.name{font-weight:600;color:#182f50;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ids{flex-wrap:wrap;gap:2px 10px;color:#72839c;font-size:12px;overflow-wrap:anywhere}
.qty{font-size:13px;color:#425875;font-variant-numeric:tabular-nums}
</style>
