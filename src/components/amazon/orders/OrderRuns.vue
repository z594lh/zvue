<template>
  <el-table :data="rows" size="small" empty-text="暂无同步记录" max-height="480">
    <el-table-column v-if="!single" label="店铺" prop="shop_name" min-width="92" />
    <el-table-column label="开始时间 · 北京" min-width="152">
      <template #default="{ row }"><span :title="'结束 ' + (row.finished_at || '—')">{{ row.started_at }}</span></template>
    </el-table-column>
    <el-table-column label="任务" width="100">
      <template #default="{row}"><span :title="row.from_utc ? row.from_utc + ' 至 ' + row.to_utc + ' 北京时间' : ''">{{ modes[row.mode] }}</span></template>
    </el-table-column>
    <el-table-column label="结果" width="94">
      <template #default="{row}"><el-tag size="small" :type="({success:'success',failed:'danger',partial:'warning',unchanged:'info'})[row.status] || 'primary'">{{ results[row.status] }}</el-tag></template>
    </el-table-column>
    <el-table-column v-for="(label, key) in {fetched:'获取', saved:'更新', failed:'失败'}" :key="key" :prop="key" :label="label" width="68" align="right" />
  </el-table>
</template>
<script setup>
import { modes, results } from './orders'
defineProps({ rows: Array, single: Boolean })
</script>
