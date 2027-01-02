// 0 是真实观测值，无法计算的比率保留为空。
export const formatNum = value => value == null ? '--' : Number(value).toFixed(2)
export const fmtInt = value => value == null ? '--' : Number(value).toLocaleString('en-US')
export const fmtPct = value => value == null ? '--' : formatNum(value) + '%'
