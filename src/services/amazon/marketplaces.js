// Listing 站点显示沿用 Amazon Store Identifiers，未知站点不猜测国家。
const markets = {
  ATVPDKIKX0DER: '美国', A2EUQ1WTGCTBG2: '加拿大', A1AM78C64UM0Y8: '墨西哥', A2Q3Y263D00KWC: '巴西',
  A1F83G8C2ARO7P: '英国', A1PA6795UKMFR9: '德国', A1RKKUPIHCS9HS: '西班牙', APJ6JRA9NG5V4: '意大利',
  A13V1IB3VIYZZH: '法国', A1C3SOZRARQ6R3: '波兰', A2NODRKZP88ZB9: '瑞典', A28R8C7NBKEWEA: '爱尔兰',
  AMEN7PMS3EDWL: '比利时', A1805IZSGTT6HS: '荷兰', AE08WJ6YKNBMC: '南非', ARBP9OOSHTCHU: '埃及',
  A33AVAJ2PDY3EV: '土耳其', A17E79C6D8DWNP: '沙特', A2VIGQ35RCS4UG: '阿联酋', A21TJRUUN4KGV: '印度',
  A1VC38T7YXB528: '日本', A19VAU5U5O7RUS: '新加坡', A39IBJ37TRP1C6: '澳大利亚'
}
export const marketLabel = id => Object.hasOwn(markets, id) ? markets[id] + '站' : '未知站点'
