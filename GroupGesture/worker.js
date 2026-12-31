importScripts('shared.js','links.js');
async function openNext(id) {
  const source = await chrome.tabs.get(id);
  if (!source.active) return;
  let index = source.index+1;
  if (source.groupId >= 0 && (await chrome.storage.local.get({autoGroup:true})).autoGroup) {
    const members = await chrome.tabs.query({windowId:source.windowId,groupId:source.groupId});
    if (members.length) index = Math.max(...members.map(t=>t.index))+1;
  }
  const tab = await ownTab(chrome.tabs.create({
    windowId:source.windowId, index, active:true
  }),true);
  if (source.groupId >= 0 && tab.groupId !== source.groupId) {
    await chrome.tabs.group({groupId:source.groupId,tabIds:[tab.id]});
  }
}
chrome.action.onClicked.addListener(tab => {
 enablePlacement(tab);
 openNext(tab.id).catch(console.error);
});
async function perform(code,id){
 const {rules}=await chrome.storage.local.get({rules:defaults});
 const action=rules[code];
 const tabs=chrome.tabs;
 const t=await tabs.get(id);
 if(!t.active)return;
 switch(action){
   case 'group':return openNext(id);
   case 'newTab':return ownTab(tabs.create({windowId:t.windowId}),true);
   case 'duplicate':return ownTab(tabs.duplicate(id));
   case 'close':return tabs.remove(id);
   case 'next':case 'prev':{
     const list=await tabs.query({windowId:t.windowId});
     const n=(t.index+list.length+(action==='next'?1:-1))%list.length;
     return tabs.update(list.find(item=>item.index===n).id,{active:true});
   }
   case 'pin':return tabs.update(id,{pinned:!t.pinned});
   case 'mute':return tabs.update(id,{muted:!t.mutedInfo?.muted});
   case 'back':return tabs.goBack(id);
   case 'forward':return tabs.goForward(id);
   case 'hard':case 'reload':return tabs.reload(id,{bypassCache:action==='hard'});
   case 'top':case 'bottom':return tabs.sendMessage(id,{scroll:action},{frameId:0});
   case 'reset':return tabs.setZoom(id,0);
   case 'zoomIn':case 'zoomOut':{
     const z=await tabs.getZoom(id);
     return tabs.setZoom(id,Math.max(.25,Math.min(5,z+(action==='zoomIn'?.1:-.1))));
   }
 }
}
chrome.runtime.onMessage.addListener((msg,sender)=>{
 if(!sender.tab)return;
 if(msg.interactive===true || msg.code)enablePlacement(sender.tab);
 if(/^[UDLR]{1,8}$/.test(msg.code))
   perform(msg.code,sender.tab.id).catch(console.warn);
});
