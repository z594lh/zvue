<template>
  <el-form-item v-if="rows.length || error" label="清关主体" style="min-width:270px;margin-bottom:6px">
    <el-button v-if="error" type="danger" link @click="load">资料读取失败，点击重试</el-button>
    <el-select v-else :model-value="modelValue" clearable placeholder="按目的国匹配唯一主体" @update:model-value="v=>emit('update:modelValue',v || null)">
      <el-option v-for="r in rows" :key="r.choice" :value="r.choice" :label="r.country+' · '+r.entity"/>
    </el-select>
    <small v-if="rows.length">同一目的国有多个主体时，请指定本次申报主体。</small>
  </el-form-item>
</template>
<script setup>
import {ref,watch} from 'vue'
import {getCustomsOptions} from '@/services/api'
const props=defineProps({shop:[Number,String],modelValue:String})
const emit=defineEmits(['update:modelValue'])
const rows=ref([]),error=ref(false)
let seq=0
async function load(){
  const token=++seq
  rows.value=[]
  error.value=false
  emit('update:modelValue',null)
  if(!Number(props.shop))return
  try{
    const {data}=await getCustomsOptions(props.shop)
    if(token===seq)rows.value=data.data
  }catch{if(token===seq)error.value=true}
}
watch(()=>props.shop,load,{immediate:true})
</script>
<style scoped>small{font-size:12px;line-height:1.5;color:#667897}</style>
