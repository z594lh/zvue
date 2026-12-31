<template>
  <main class="report-page">
    <h1><el-icon><DataAnalysis/></el-icon>店铺报表</h1>
    <nav><button v-for="(label,key) in tabs" :key="key" :class="{active:tab===key}" @click="tab=key">{{label}}</button></nav>
    <ReportWorkspace v-if="tab==='business'"/>
    <TurnoverReport v-else-if="tab==='inventory'"/>
    <GenerationLogs v-else/>
  </main>
</template>
<script setup>
import {ref} from 'vue'
import {DataAnalysis} from '@element-plus/icons-vue'
import ReportWorkspace from '@/components/reports/ReportWorkspace.vue'
import GenerationLogs from '@/components/reports/GenerationLogs.vue'
import TurnoverReport from './amazon/inventory/TurnoverReport.vue'
const tabs={business:'经营报表',inventory:'库存周转',logs:'生成日志'}
const tab=ref('business')
</script>
<style scoped src="../components/reports/report-page.css"></style>
