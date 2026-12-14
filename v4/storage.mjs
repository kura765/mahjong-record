// Keep the owner fixed for the lifetime of each mounted game.
export function accountStorage(raw, uid) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uid)) throw Error('ユーザーIDが不正です')
  const prefix = 'mahjong:v4:' + uid.toLowerCase() + ':'
  let live = true
  function check() { if (!live) throw Error('切替済みの画面です') }
  function keys() {
    check()
    const result = []
    for (let i=0;i<raw.length;i++) {
      const k=raw.key(i)
      if(k?.startsWith(prefix)) result.push(k.slice(prefix.length))
    }
    return result
  }
  return Object.freeze({
    prefix:(raw.prefix||"")+prefix,
    close(){live=false},
    get length(){return keys().length},
    key(i){return keys()[i]??null},
    getItem(k){check();return raw.getItem(prefix+k)},
    setItem(k,v){check();raw.setItem(prefix+k,v)},
    removeItem(k){check();raw.removeItem(prefix+k)}
  })
}
