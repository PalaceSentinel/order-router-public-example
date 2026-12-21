import {createOrderRouter,demoResolver} from './order.mjs';
const r=createOrderRouter(demoResolver);
for (const text of process.argv.slice(2).length ? process.argv.slice(2) : ['二杯桃子茶','一杯桃子查少冰，12元果干','一杯果干']) {
  const got = await r.submit(text);
  console.log(JSON.stringify({text,result:got},null,2));
}
