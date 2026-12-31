const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
function event(){
 const set=new Set();
 return {addListener:f=>set.add(f),removeListener:f=>set.delete(f),fire:(...a)=>set.forEach(f=>f(...a))};
}
const data={},local={autoGroup:true}, list=[];
const tabs={onMoved:event(),onRemoved:event(),onDetached:event(),onActivated:event(),onUpdated:event(),onCreated:event(),
 get:async id=>({...list.find(t=>t.id===id)}),
 query:async filter=>list.filter(t=>Object.keys(filter).every(k=>t[k]===filter[k])).map(t=>({...t})),
 group:async ({tabIds:[id],groupId})=>{list.find(t=>t.id===id).groupId=groupId},
 move:async(id,{index})=>{
 const t=list.find(t=>t.id===id);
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
 create(1,1,7,true,'chrome://newtab/');create(2,1,7,false);create(3,2,9);
 await flush();
 ctx.enablePlacement(list[0]);ctx.enablePlacement(list[2]);
 create(4,1,-1);create(5,1,-1);create(6,2,-1);
 await flush();assert.deepEqual(members(7),[1,2,4,5]);assert.deepEqual(members(9),[3,6]);
 create(7,1,7,false,'https://example.com',1);
 await flush();assert.deepEqual(members(7),[1,7,2,4,5]);
 const delayed=create(8,1,-1,true,'');delayed.url='https://example.com';tabs.onUpdated.fire(8,{},delayed);await flush();
 assert.equal(members(7).at(-1),8);
 create(9,1,-1,true,'chrome://newtab/');create(10,1,-1);await flush();
 assert.equal(list.at(-1).groupId,7);
 local.autoGroup=false;create(11,2,-1);await flush();assert.deepEqual(members(9),[3,6]);
 local.autoGroup=true;
 create(20,3,33,true,'chrome://newtab/');create(21,3,33,false);await flush();
 ctx.enablePlacement(list.find(t=>t.id===20));
 const child=(id,active,group,index,opener=20)=>{
   const tab=create(id,3,group,active,'https://example.com',index);
   tab.openerTabId=opener;chrome.webNavigation.onCreatedNavigationTarget.fire({tabId:id,sourceTabId:opener});
 };
 child(22,false,33,2);await flush();assert.deepEqual(members(33),[20,22,21]);
 child(23,true,-1,3);await flush();assert.deepEqual(members(33),[20,23,22,21]);
 child(24,false,33,0,23);await flush();assert.deepEqual(members(33),[20,23,24,22,21]);
 create(25,3,-1,true);await flush();assert.deepEqual(members(33),[20,23,24,22,21,25]);
 local.autoGroup=false;child(26,false,33,6);await flush();assert.equal(members(33).at(-1),26);
 local.autoGroup=true;
 create(30,4,50);create(31,4,50,false);create(32,4,50,false);await flush();
 ctx.enablePlacement(list.find(t=>t.id===30));
 const external=create(33,4,-1,true,'https://example.net/',1);
 external.openerTabId=30;
 await flush();assert.deepEqual(members(50),[30,31,32,33]);
 for(const [id,url] of [[34,'chrome://newtab/'],[35,'brave://newtab/'],[36,'chrome-extension://dlnejlppicbjfcfcedcflplfjajinajd/index.html']]){
   tabs.onActivated.fire({windowId:4,tabId:30});
   create(id,4,-1,true,url,1);await flush();assert.equal(members(50).at(-1),id);
 }
 const independent=create(37,4,-1,true,'chrome://newtab/');
 await ctx.ownTab(Promise.resolve(independent));await flush();assert.equal(independent.groupId,-1);
 chrome.runtime.onStartup.fire();
 create(40,5,60,false);create(41,5,60,false);create(42,5,60,true,'chrome://newtab/');
 create(43,5,-1,false);await flush();
 assert.deepEqual(members(60),[40,41,42]);assert.equal(list.at(-1).groupId,-1);
 const restored=create(44,4,50,true,'https://restored.example/',1);
 await flush();assert.equal(restored.index,1);
 const background=create(45,4,50,false,'https://restored.example/',2);background.openerTabId=30;
 await flush();assert.equal(background.index,2);
 const slow=create(46,4,-1,true);
 setTimeout(()=>chrome.webNavigation.onCreatedNavigationTarget.fire({tabId:46,sourceTabId:30}),280);
 await flush();assert.equal(slow.index,list.find(t=>t.id===30).index+1);
 const manual=create(47,4,-1,true);
 setTimeout(()=>tabs.onMoved.fire(47),50);
 await flush();assert.equal(manual.groupId,-1);
 tabs.onActivated.fire({windowId:4,tabId:30});
 const ungroup=create(48,4,-1,true);
 tabs.onUpdated.fire(48,{groupId:-1},ungroup);
 await flush();assert.equal(ungroup.groupId,-1);
 tabs.onActivated.fire({windowId:4,tabId:30});
 const disabled=create(49,4,-1,true);
 setTimeout(()=>{local.autoGroup=false},40);
 await flush();assert.equal(disabled.groupId,-1);
 local.autoGroup=true;tabs.onActivated.fire({windowId:4,tabId:30});
 const toggled=create(50,4,-1,true);
 chrome.storage.onChanged.fire({autoGroup:{newValue:false}},'local');
 await flush();assert.equal(toggled.groupId,-1);
 const alt='chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/home.html';
 await ctx.ownTab(Promise.resolve({id:60,url:alt+'?private=1'}),true);
 assert.equal(data.newTabPath,alt);
 assert(await ctx.isNewTab(alt+'#abc'));
 assert(!await ctx.isNewTab(alt.replace('home','options')));
 assert(!await ctx.isNewTab('chrome-extension://dlnejlppicbjfcfcedcflplfjajinajd/options.html'));
 tabs.onActivated.fire({windowId:4,tabId:30});
 const plus=create(61,4,-1,true,alt);
 await flush();assert.equal(plus.groupId,50);assert.equal(members(50).at(-1),61);
 console.log('PASS');
})();
