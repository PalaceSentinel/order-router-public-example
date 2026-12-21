// Fictional menu for the public example. Prices are integer cents.
const menu = Object.freeze({
  tea: Object.freeze({name:'桃子茶', unit:'杯', price:550}),
  cake: Object.freeze({name:'蜂蜜饼', unit:'份', price:425}),
  fruit: Object.freeze({name:'果干', unit:null, price:null})
});
const byName = new Map(Object.entries(menu).map(([id,m])=>[m.name,id]));
const cn = new Map([...'一二三四五六七八九十'].map((n,i)=>[n,i+1]));
const form = /^(\d{1,4}(?:\.\d{1,2})?|[一二三四五六七八九十])(元|块钱|杯|份)([\p{Script=Han}]{1,20}?)(?:\s*(少冰|去冰|分开装))?$/u;
const fail = status => ({status, items:[], totalCents:null});
function parse(fragment) {
  const match = form.exec(fragment);
  if (!match) return null;
  const [,value,kind,spoken,note=''] = match;
  const amount = kind==='元'||kind==='块钱';
  const [major,minor=''] = value.split('.');
  const n = cn.get(major) ?? Number(major);
  const cents = n*100+Number(minor.padEnd(2,'0'));
  if (!Number.isSafeInteger(cents)||cents<=0||(!amount&&minor)) return null;
  return {kind,spoken,note,amount,n,cents};
}
function price(row,id) {
  if (typeof id!=='string'||!Object.hasOwn(menu,id)) return null;
  const dish = menu[id];
  if (row.amount ? dish.unit!==null : dish.unit!==row.kind) return null;
  const cents = row.amount ? row.cents : row.n*dish.price;
  return {id,name:dish.name,cents,note:row.note};
}
// submit() takes final text, not a live microphone feed.
// resolveWhole(original, {menu, signal}) -> [{row: 0, id: 'tea'}, ...]
// The resolver supplies only menu IDs for unknown names. It never supplies amounts.
export function createOrderRouter(resolveWhole) {
  let revision = 0, controller;
  function cancel() { revision++; controller?.abort(); controller = undefined; }
  async function submit(original) {
    cancel();
    const current = revision;
    if (typeof original!=='string'||!original.trim()) return fail('empty');
    if (original.length>240||/[0-9０-９]{6,}|电话|地址|微信|验证码|https?:|身份证|[A-Za-z@]/i.test(original)) return fail('blocked');
    const rows = original.normalize('NFKC').split(/[，,、;；。\n]+/u).map(s=>s.trim()).filter(Boolean).map(parse);
    if (!rows.length||rows.length>24) return fail('review');
    const local = rows.map(r=>r&&price(r,byName.get(r.spoken)));
    const done = (items,mode)=>({status:'ok',mode,items,totalCents:items.reduce((n,r)=>n+r.cents,0)});
    if (local.every(Boolean)) return done(local,'local');
    if (typeof resolveWhole!=='function') return fail('review');
    const own = new AbortController(); controller=own;
    const timer = setTimeout(()=>own.abort(),4000);
    let answer;
    try {
      const request = Promise.resolve().then(()=>resolveWhole(original,{menu,signal:own.signal}));
      const expiry = new Promise((_,reject)=>own.signal.addEventListener('abort',()=>reject(Error('stopped')),{once:true}));
      answer = await Promise.race([request,expiry]);
    } catch {
      return fail(current===revision?'review':'stale');
    } finally {
      clearTimeout(timer);
      if (controller===own) controller=undefined;
    }
    if (current!==revision) return fail('stale');
    if (own.signal.aborted||!Array.isArray(answer)||answer.length>rows.length) return fail('review');
    const seen = new Set();
    for (const entry of answer) {
      if (!entry||Object.keys(entry).sort().join(',')!=='id,row') return fail('review');
      const {row,id} = entry;
      if (!Number.isInteger(row)||row<0||row>=rows.length||seen.has(row)||!rows[row]||local[row]||
          byName.has(rows[row].spoken)) return fail('review');
      const resolved=price(rows[row],id);
      if (!resolved) return fail('review');
      seen.add(row); local[row]=resolved;
    }
    return local.every(Boolean) ? done(local,'whole-fallback') : fail('review');
  }
  return {submit,cancel};
}
// No network calls, no credentials. A fixed response just exercises the adapter.
export async function demoResolver(original) {
  if (original==='一杯桃子查少冰，12元果干') return [{row:0,id:'tea'}];
  return [];
}
