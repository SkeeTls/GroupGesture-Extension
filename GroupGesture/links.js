// Serialize creation and activation events. Only tab IDs survive worker suspension.
const queueByWindow = new Map();
function schedule(windowId, task) {
  const prior = queueByWindow.get(windowId) || Promise.resolve();
  const next = prior.then(task).catch(error => {
    if (!/No tab with id|No group with id|No window with id/.test(error.message))
      console.warn('GroupGesture',error.message);
  });
  queueByWindow.set(windowId,next);
  next.then(()=>{if(queueByWindow.get(windowId)===next)queueByWindow.delete(windowId)});
}
const activeKey = id => 'active-'+id;
async function remember(windowId,tabId) {
  const key=activeKey(windowId);
  const old=(await chrome.storage.session.get(key))[key];
  if(old?.current!==tabId)
    await chrome.storage.session.set({[key]:{current:tabId,previous:old?.current??null}});
}
chrome.tabs.onActivated.addListener(({windowId,tabId})=>{
  schedule(windowId,()=>remember(windowId,tabId));
});
// Session storage survives worker suspension but is cleared by a browser restart.
// Serialize the unlock with creation events: never revisit a tab created before it.
const interactiveWindows=new Set();
const readyKey = id => 'interactive-'+id;
function enablePlacement(tab){
  const {windowId,id}=tab;
  if(interactiveWindows.has(windowId))return;
  interactiveWindows.add(windowId);
  schedule(windowId,async()=>{
    await remember(windowId,id);
    await chrome.storage.session.set({[readyKey(windowId)]:true});
  });
}
chrome.windows.onRemoved.addListener(id=>{
  interactiveWindows.delete(id);
  schedule(id,()=>chrome.storage.session.remove([activeKey(id),readyKey(id)]));
});
chrome.runtime.onInstalled.addListener(()=>{
  // Retire the only saved layout from v2.2. Never read or apply it.
  chrome.storage.local.remove('lastBlank');
});

/* For foreground tabs openerTabId alone does not prove a page opened the link. */
// Navigation may arrive on either side of onCreated. Don't delay confirmed links.
const sources=new Map(), waiting=new Map();
function sourceKnown(id,source){
  if(waiting.has(id))waiting.get(id)(source);
  else {
    const timer=setTimeout(()=>sources.delete(id),3000);
    clearTimeout(sources.get(id)?.timer);
    sources.set(id,{source,timer});
  }
}
chrome.webNavigation.onCreatedNavigationTarget.addListener(({tabId,sourceTabId})=>{
  sourceKnown(tabId,{parent:sourceTabId});
});
async function ownTab(request,blank=false){
  const tab=await request;
  sourceKnown(tab.id,{managed:true});
  // Learn only from blank tabs we requested ourselves, never from a duplicate.
  if(blank)waitForTarget(tab).then(learnNewTab).catch(console.warn);
  return tab;
}
function waitForSource(id,blank){
  if(sources.has(id)){
    const {source,timer}=sources.get(id);
    clearTimeout(timer);
    sources.delete(id);
    return Promise.resolve(source);
  }
  return new Promise(resolve=>{
    // External links have no navigation-target event. Bound the wait for them.
    const timer=setTimeout(()=>done({}),blank?75:600);
    function done(source){
      clearTimeout(timer);
      waiting.delete(id);
      resolve(source);
    }
    waiting.set(id,done);
  });
}
// Keep only the extension origin and exact path, without query or fragment.
function extensionPath(url){
  if(!url.startsWith('chrome-extension://'))return '';
  return url.split(/[?#]/,1)[0];
}
function learnNewTab(url){
  const path=extensionPath(url);
  if(path)return chrome.storage.session.set({newTabPath:path});
}
async function isNewTab(url){
  if(/^(chrome|brave|chrome-search):\/\/(newtab|new-tab-page|local-ntp)([/?#]|$)/i.test(url))
    return true;
  const path=extensionPath(url);
  if(!path)return false;
  // Recognize Bonjourr even before the first toolbar click in this session.
  if(/^chrome-extension:\/\/dlnejlppicbjfcfcedcflplfjajinajd\/(index\.html)?$/.test(path))return true;
  return path===(await chrome.storage.session.get('newTabPath')).newTabPath;
}

// Chromium sometimes supplies the target URL only after onCreated.
function waitForTarget(tab) {
  const target=t=>t.pendingUrl || t.url || '';
  const known=t=>target(t) && target(t)!=='about:blank';
  if(known(tab))return Promise.resolve(target(tab));
  return new Promise(resolve=>{
    function done(url){
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(updated);
      resolve(url);
    }
    function updated(id,change,t){
      if(id===tab.id && known(t))done(target(t));
    }
    const timer=setTimeout(()=>done(''),1500);
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.get(tab.id).then(t=>{if(known(t))done(target(t))},()=>done(''));
  });
}
// Removing a tab to the left shifts its opener one position back.
async function placeRight(tab,opener){
  const index=opener.index+(tab.index>opener.index?1:0);
  if(tab.index!==index)await chrome.tabs.move(tab.id,{index});
}
// Cancel queued work on user edits, including moves between windows.
const pending=new Map();
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local' && changes.autoGroup?.newValue===false)
    for(const job of pending.values())job.cancelled=true;
});
async function permitted(job){
  return (await chrome.storage.local.get({autoGroup:true})).autoGroup && !job.cancelled;
}
function cancelPlacement(id){
  const job=pending.get(id);
  if(job)job.cancelled=true;
}
chrome.tabs.onMoved.addListener(id=>{
  if(pending.get(id)?.grouping===undefined)cancelPlacement(id);
});
chrome.tabs.onDetached.addListener(cancelPlacement);
chrome.tabs.onRemoved.addListener(cancelPlacement);
chrome.tabs.onUpdated.addListener((id,changes)=>{
  const job=pending.get(id);
  if(!job)return;
  if('pinned' in changes || ('groupId' in changes && changes.groupId!==job.grouping))
    cancelPlacement(id);
});
async function positionLink(created,target,job){
  const {id,windowId,openerTabId}=created;
  const {url,origin,blank}=await target;
  if(job.cancelled || !url || origin.managed)return;
  const key=activeKey(windowId);
  const history=(await chrome.storage.session.get(key))[key];
  const last=history?.current===id?history.previous:history?.current;
  const list=await chrome.tabs.query({windowId});
  const tab=list.find(t=>t.id===id);
  if(job.cancelled || !tab || tab.pinned || tab.discarded)return;
  const other=list.filter(t=>t.id!==id);
  const sourceId=origin.parent ?? (!created.active ? (tab.openerTabId??openerTabId) : undefined);
  const opener=blank ? undefined : other.find(t=>t.id===sourceId);
  if(!created.active && !opener)return;
  // A restored group can arrive after the first click. Preserve its order.
  if((created.groupId>=0 || tab.groupId>=0) && (!opener || origin.parent===undefined))return;
  const source=opener || other.find(t=>t.id===last)
    || other.find(t=>t.active)
    || other.find(t=>t.id===(tab.openerTabId??openerTabId));
  if(!source)return;
  const groupId=source.groupId;
  // Respect explicit assignment to another group.
  if(tab.groupId>=0 && tab.groupId!==groupId)return;
  if(groupId<0){
    if(opener && !opener.pinned && await permitted(job))await placeRight(tab,opener);
    return;
  }
  if(tab.groupId!==groupId){
    if(!await permitted(job))return;
    job.grouping=groupId;
    try{await chrome.tabs.group({groupId,tabIds:[id]});}
    finally{delete job.grouping}
  }
  const members=await chrome.tabs.query({windowId,groupId});
  const grouped=members.find(t=>t.id===id);
  if(!grouped || !await permitted(job))return;
  // Grouping may change both indices. Use the fresh snapshot.
  if(opener){
    const parent=members.find(t=>t.id===opener.id);
    if(parent)await placeRight(grouped,parent);
    return;
  }
  const end=Math.max(...members.map(t=>t.index));
  if(grouped.index!==end)await chrome.tabs.move(id,{index:end});
}
chrome.tabs.onCreated.addListener(tab=>{
  if(tab.pinned || tab.discarded)return;
  const job={cancelled:false};
  pending.set(tab.id,job);
  const key=readyKey(tab.windowId);
  const known=interactiveWindows.has(tab.windowId);
  const ready=known ? Promise.resolve(true) :
    chrome.storage.session.get(key).then(state=>state[key]===true);
  // Capture events immediately, but never queue a placement for a locked window.
  const target=ready.then(async allowed=>{
    if(!allowed || !await permitted(job))return {};
    const url=await waitForTarget(tab);
    const blank=await isNewTab(url);
    if(job.cancelled || (!blank && !/^https?:\/\//i.test(url)))return {};
    return {url,blank,origin:await waitForSource(tab.id,blank)};
  });
  schedule(tab.windowId,async()=>{
    try {
      if(await ready)await positionLink(tab,target,job);
    } finally {
      pending.delete(tab.id);
      if(tab.active)await remember(tab.windowId,tab.id);
    }
  });
});
