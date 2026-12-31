<template>
  <section>
    <el-select v-model="kind" placeholder="报表类型" clearable @change="load(1)"><el-option v-for="(label,key) in kinds" :key="key" :value="key" :label="label"/></el-select>
    <el-select v-model="status" placeholder="生成状态" clearable @change="load(1)"><el-option v-for="(label,key) in states" :key="key" :value="key" :label="label"/></el-select>
    <el-button @click="load(1)">刷新</el-button>
    <el-alert v-if="error" type="error" :closable="false" title="无法读取生成记录"/>
    <el-table :data="rows" v-loading="busy" stripe>
      <el-table-column label="报表类型" width="140"><template #default="{row}">{{kinds[row.report_type] || row.report_type}}</template></el-table-column>
      <el-table-column prop="period" label="周期" width="140"/>
      <el-table-column label="店铺" width="234"><template #default="{row}"><ShopLabel v-if="row.shop_id" :row="row"/><span v-else>全局</span></template></el-table-column>
      <el-table-column label="状态" width="96"><template #default="{row}">{{states[row.status] || row.status}}</template></el-table-column>
      <el-table-column prop="started_at" label="开始时间" width="172"/>
      <el-table-column prop="completed_at" label="完成时间" width="172"/>
      <el-table-column prop="affected_rows" label="影响行数" width="90"/>
      <el-table-column prop="error_message" label="错误信息" min-width="200" show-overflow-tooltip/>
    </el-table>
    <el-pagination layout="total, sizes, prev, pager, next" :current-page="page" :page-size="size" :page-sizes="[10,20,50]" :total="total" @current-change="load" @size-change="size=$event;load(1)"/>
  </section>
</template>
<script setup>
import {ref,onBeforeUnmount} from 'vue'
import {useReportTab} from './useReportTab'
import {getGenerationLogs} from '@/services/api'
import ShopLabel from './ShopLabel.vue'
const kinds={business_daily:'经营日报',business_weekly:'经营周报',business_monthly:'经营月报',sku_profit:'SKU 利润',sku_sales:'SKU 销售',inventory_turnover:'库存周转',advertising_daily:'广告日报',advertising_weekly:'广告周报',advertising_monthly:'广告月报'}
const states={running:'运行中',failed:'失败',success:'成功'}
const kind=ref(''),status=ref(''),rows=ref([]),busy=ref(false),error=ref(false),total=ref(0),page=ref(1),size=ref(20)
let seq=0
async function load(n){
  const id=++seq
  page.value=n;busy.value=true;error.value=false;rows.value=[]
  try{
    const res=await getGenerationLogs({page:n,page_size:size.value,report_type:kind.value,status:status.value})
    if(id===seq){rows.value=res.data.data.list;total.value=res.data.data.total}
  }catch{if(id===seq){error.value=true;total.value=0}}
  finally{if(id===seq)busy.value=false}
}
useReportTab(()=>load(1),()=>{
  seq++;rows.value=[];total.value=0;kind.value='';status.value=''
})
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
section{background:white;border:1px solid #e2e9f4;padding:18px;border-radius:14px}
.el-select{width:165px;margin-right:10px}.el-table,.el-pagination{margin-top:18px}.el-pagination{justify-content:end}
</style>
