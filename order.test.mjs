import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrderRouter,demoResolver} from './order.mjs';
test('known complete order stays local and adds integer cents',async()=>{
  const r=createOrderRouter(()=>{throw Error('unexpected request')});
  assert.deepEqual(await r.submit('二杯桃子茶少冰，1份蜂蜜饼，12.50元果干'),{
    status:'ok',mode:'local',items:[
      {id:'tea',name:'桃子茶',cents:1100,note:'少冰'},{id:'cake',name:'蜂蜜饼',cents:425,note:''},{id:'fruit',name:'果干',cents:1250,note:''}
    ],totalCents:2775});
});
test('unknown name sends untouched whole input exactly once and retains original price and note',async()=>{
  const text=' 一杯桃子查少冰，７０元果干 ';
  let calls=0;
  const r=createOrderRouter(async received=>{calls++;assert.equal(received,text);return [{row:0,id:'tea'}];});
  const o=await r.submit(text);
  assert.equal(o.totalCents,7550);assert.equal(o.items[0].note,'少冰');assert.equal(calls,1);
});
test('cannot overwrite known name, insert price, or resolve unknown units',async()=>{
  for(const output of [[{row:1,id:'cake'}],[{row:0,id:'tea',cents:700}],[{row:0,id:'fruit'}],[{row:0,id:'tea'},{row:0,id:'tea'}]]) {
    const r=createOrderRouter(()=>output);
    assert.equal((await r.submit('一杯桃子查，1份蜂蜜饼')).totalCents,null);
  }
});
test('does not guess unsupported speech or prices',async()=>{
  const r=createOrderRouter(demoResolver);
  for(const text of ['一杯果干','桃子茶','一杯桃子茶，改成两杯','一杯桃子茶，70元的果干']) {
    assert.equal((await r.submit(text)).status,'review');
  }
});
test('simple privacy filter prevents requests',async()=>{
  const r=createOrderRouter(()=>{throw Error('unexpected request')});
  assert.equal((await r.submit('一杯桃子茶，电话00000000000')).status,'blocked');
});
test('late fallback cannot overwrite a newer order',async()=>{
  let release;
  const r=createOrderRouter(()=>new Promise(resolve=>{release=resolve;}));
  const old=r.submit('一杯桃子查，70元果干');
  await Promise.resolve();
  const newer=await r.submit('一杯桃子茶');
  release([{row:0,id:'tea'}]);
  assert.equal(newer.totalCents,550);
  assert.equal((await old).status,'stale');
});
test('adapter failure leads to review instead of a plausible total',async()=>{
  const r=createOrderRouter(()=>{throw Error('offline')});
  assert.equal((await r.submit('一杯桃子查，70元果干')).totalCents,null);
});
