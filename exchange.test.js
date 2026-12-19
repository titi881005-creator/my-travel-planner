import {test} from 'node:test';
import assert from 'node:assert/strict';
import {convert,fetchRates} from './exchange.js';
const twd={twd:1,vnd:800,jpy:4.8,usd:.03,eur:.028,krw:43,thb:1,hkd:.24,cny:.22,sgd:.04,gbp:.024,aud:.05,myr:.14,idr:490};
test('台幣與越南盾雙向換算，支援小數、零及相同幣別',()=>{
 assert.equal(convert(1000,'TWD','VND',{TWD:1,VND:800}),800000);
 assert.equal(convert(800000,'VND','TWD',{TWD:1,VND:800}),1000);
 assert.equal(convert(1.5,'TWD','VND',{TWD:1,VND:800}),1200);
 assert.equal(convert(0,'TWD','VND',{TWD:1,VND:800}),0);
 assert.equal(convert(100,'TWD','TWD',{}),100);
 for(const n of [-1,NaN,Infinity])assert.throws(()=>convert(n,'TWD','TWD',{}));
 assert.throws(()=>convert(1,'TWD','VND',{}));
});
test('第一來源失敗時改用備援，驗證資料後才採用',async()=>{
 const calls=[];const data=await fetchRates(async url=>{calls.push(url);if(calls.length===1)throw Error('offline');return {ok:true,json:async()=>({date:'2026-12-19',twd})};});
 assert.equal(calls.length,2);assert.match(calls[1],/pages.dev/);assert.equal(data.rates.VND,800);
});
test('拒絕殘缺或失敗的匯率，避免顯示錯誤換算',async()=>{
 await assert.rejects(fetchRates(async()=>({ok:true,json:async()=>({date:'2026-12-19',twd:{twd:1}})})));
 await assert.rejects(fetchRates(async()=>({ok:false})));
});
