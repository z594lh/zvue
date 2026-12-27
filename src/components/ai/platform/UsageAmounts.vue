<template>
  <span class="amounts" :class="{compact}" :title="money(amounts)">
    <span v-for="[currency,value] in lines" :key="currency">{{format(value)}} <em>{{currency}}</em></span>
    <span v-if="!lines.length">—</span>
  </span>
</template>
<script setup>
import {computed} from 'vue'
import {money} from './usageFormat'
const props=defineProps({amounts:Object,compact:Boolean})
const lines=computed(()=>Object.entries(props.amounts||{}).sort(([a],[b])=>a.localeCompare(b)))
function format(value){
  const n=Number(value)
  if(n!==0 && Math.abs(n)<0.0001)return n<0?'−'+Math.abs(n).toPrecision(2):'<0.0001'
  return n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:4})
}
</script>
<style scoped>
.amounts{display:flex;flex-direction:column;margin:5px 0 3px;font-size:21px;font-weight:600;color:#182130;line-height:1.3;overflow-wrap:anywhere}
em{font-size:.6em;font-style:normal;font-weight:500;opacity:.8}
.cost .amounts:not(.compact){color:#b44c0b;margin:10px 0 4px;font-size:clamp(19px,1.5vw,26px)}
.amounts.compact{display:inline-flex;flex-flow:row wrap;gap:8px;margin:0;font:inherit;color:inherit}
.compact em{font:inherit}
</style>
