const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
function event(){
 const set=new Set();
 return {addListener:f=>set.add(f),removeListener:f=>set.delete(f),fire:(...a)=>set.forEach(f=>f(...a))};
}
const mutations=[];const data={},local={autoGroup:true}, list=[];
const tabs={onMoved:event(),onRemoved:event(),onDetached:event(),onActivated:event(),onUpdated:event(),onCreated:event(),
 get:async id=>({...list.find(t=>t.id===id)}),
 query:async filter=>list.filter(t=>Object.keys(filter).every(k=>t[k]===filter[k])).map(t=>({...t})),
 group:async ({tabIds:[id],groupId})=>{mutations.push(id);list.find(t=>t.id===id).groupId=groupId},
 move:async(id,{index})=>{
 mutations.push(id);const t=list.find(t=>t.id===id);
 for(const a of list)if(a.windowId===t.windowId&&a.index>t.index&&a.index<=index)a.index--;
 for(const a of list)if(a.windowId===t.windowId&&a.index>=index&&a.index<t.index)a.index++;
 t.index=index;
 }};
const chrome={tabs,storage:{onChanged:event(),session:{get:async()=>({...data}),set:async o=>Object.assign(data,o)},local:{get:async()=>local}},webNavigation:{onCreatedNavigationTarget:event()},runtime:{onInstalled:event(),onStartup:event()},windows:{onRemoved:event()}};
const ctx={chrome,console,setTimeout:(fn,ms)=>ms>3000?0:setTimeout(fn,ms),clearTimeout};
vm.runInNewContext(fs.readFileSync(__dirname+'/../GroupGesture/links.js','utf8')+';globalThis.q=queueByWindow',ctx);
const flush=()=>Promise.all([...ctx.q.values()]);
function create(id,windowId,groupId,active=true,url='https://example.org/',index=100){
 const peers=list.filter(t=>t.windowId===windowId);
 index=Math.min(peers.length,index);
 for(const t of peers){if(active)t.active=false;if(t.index>=index)t.index++}
 const t={id,windowId,groupId,active,url,index};
 list.push(t);tabs.onCreated.fire({...t});if(active)tabs.onActivated.fire({windowId,tabId:id});return t;
}
const members=id=>list.filter(t=>t.groupId===id).sort((a,b)=>a.index-b.index).map(t=>t.id);
(async()=>{
 local.lastBlank={shape:[0,0],grouped:true};
 chrome.storage.local.remove=async key=>delete local[key];
 chrome.runtime.onInstalled.fire();
 assert.equal(local.lastBlank,undefined);
 const a=create(1,1,7);
 create(2,1,-1,true,'chrome://newtab/');
 chrome.runtime.onStartup.fire();
 create(3,1,7,false,'https://example.net/',1);
 create(4,2,9);
 create(5,2,-1);
 await flush();
 ctx.Date={now:()=>Date.now()+3600000};
 create(6,1,-1,true,'chrome-extension://dlnejlppicbjfcfcedcflplfjajinajd/index.html');
 create(7,2,-1,true,'https://example.net/');
 await flush();
 assert.deepEqual(mutations,[]);
 // Activation is local to one window and must not unlock an earlier pending event.
 create(8,1,-1,true,'');
 ctx.enablePlacement(a);
 create(9,1,-1,true,'brave://newtab/');
 create(10,2,-1);
 await flush();
 assert.deepEqual(mutations,[9]);
 assert.equal(list.at(-1).groupId,-1);
 // A sleeping worker can resume safely in the same browser session.
 const next={...ctx,chrome:{...chrome,tabs:{...tabs,onCreated:event(),onActivated:event()}}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../GroupGesture/links.js','utf8')+';globalThis.q=queueByWindow',next);
 function send(id){
   const t={id,windowId:1,groupId:-1,index:20,active:true,url:'chrome://newtab/'};
   list.push(t);next.chrome.tabs.onCreated.fire(t);
   return Promise.all([...next.q.values()]);
 }
 await send(11);assert.deepEqual(mutations,[9,11]);
 for(const k in data)delete data[k];
 await send(12);assert.deepEqual(mutations,[9,11]);
 console.log('Restart PASS');
})();
