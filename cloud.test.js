import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=(await readFile(new URL('./cloud.js',import.meta.url),'utf8')).replace("import {firebaseConfig} from './firebase-config.js';",'const firebaseConfig={};');
async function setup(){
 let data={v:2,trips:[{id:'guest',name:'guest'}]},remote=null,listener;const memory=new Map(),writes=[];
 const node=()=>({replaceChildren(){},close(){},append(){}});
 const mock={
  doc:(_,__,id)=>id,getDocFromServer:async()=>snapshot(),serverTimestamp:()=>1,
  onSnapshot:(_,fn)=>{listener=fn;return()=>{};},signOut:async()=>{},
  runTransaction:async(_,fn)=>fn({get:async()=>snapshot(),set:(ref,value)=>{remote=JSON.parse(JSON.stringify(value));writes.push({ref,value});}})
 };
 const snapshot=()=>({exists:()=>!!remote,data:()=>remote});
 const context=vm.createContext({TextEncoder,crypto:globalThis.crypto,console,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)},document:{querySelector:s=>s==='dialog'?null:node(),querySelectorAll:()=>[]},window:{tripbook:{h:node,modal:node,toast(){},get:()=>JSON.parse(JSON.stringify(data)),set:d=>{data=JSON.parse(JSON.stringify(d));}},addEventListener(){}}});
 await vm.runInContext('(async()=>{'+source+'\nwindow.testing={changed,flush,applyRemote,setApi:value=>{api=value;store={};},state:()=>({dirty,conflict,revision,ready})};})()',context);
 const api=context.window.testing;api.setApi(mock);
 return {api,memory,writes,save:d=>{data=d;context.window.cloudSave(d);},get:()=>data,remote:d=>{remote=d;},emit:()=>listener(snapshot())};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('Google 帳號以獨立資料載入，不會自動上傳未登入行程；登出回到訪客資料',async()=>{
 const s=await setup();s.memory.set('tripbook.v2',JSON.stringify({v:2,trips:[{id:'guest'}]}));
 await s.api.changed({uid:'A'});assert.equal(s.get().trips.length,0);assert.equal(s.writes.length,0);
 s.save({v:2,trips:[{id:'A-only'}]});await tick();assert.equal(s.writes[0].ref,'A');
 s.remote(null);await s.api.changed({uid:'B'});assert.equal(s.get().trips.length,0);
 await s.api.changed(null);assert.equal(s.get().trips[0].id,'guest');
});
test('另一瀏覽器更新後，本機修改不會覆蓋遠端，會保留待同步資料並提示衝突',async()=>{
 const s=await setup();await s.api.changed({uid:'A'});
 s.remote({revision:1,payload:JSON.stringify({v:2,trips:[{id:'remote'}]})});
 s.save({v:2,trips:[{id:'local'}]});await tick();
 assert.equal(s.writes.length,0);assert.equal(s.api.state().conflict,true);assert.equal(s.api.state().dirty,true);assert.equal(s.get().trips[0].id,'local');
});
test('同步完成不套用過期快照；乾淨狀態會載入新的遠端版本',async()=>{
 const s=await setup();await s.api.changed({uid:'A'});s.save({v:2,trips:[{id:'local'}]});await tick();
 assert.equal(s.api.state().revision,1);assert.equal(s.api.state().dirty,false);
 s.api.applyRemote({exists:()=>true,data:()=>({revision:0,payload:JSON.stringify({v:2,trips:[]})})});assert.equal(s.get().trips[0].id,'local');
 s.remote({revision:2,payload:JSON.stringify({v:2,trips:[{id:'updated'}]})});s.emit();assert.equal(s.get().trips[0].id,'updated');
});
