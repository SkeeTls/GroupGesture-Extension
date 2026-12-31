(()=>{
 // One signal per document. No key, pointer position or page data is sent.
 const inputEvents=['pointerdown','wheel','keydown'];
 function signalInput(e){
   if(!e.isTrusted || document.visibilityState!=='visible' || !chrome.runtime?.id)return;
   for(const name of inputEvents)window.removeEventListener(name,signalInput,true);
   chrome.runtime.sendMessage({interactive:true}).catch(console.warn);
 }
 for(const name of inputEvents)window.addEventListener(name,signalInput,{capture:true,passive:true});
 const hosts=[location.hostname];
 const ancestors=location.ancestorOrigins;
 if(ancestors?.length){
   try{hosts.push(new URL(ancestors[ancestors.length-1]).hostname)}catch{}
 }
 let rules={},sites=[],detach;
 function configure(){
   const enabled=Object.keys(rules).length && !hosts.some(h=>matchesSite(h,sites));
   if(!enabled){
     detach?.();
     detach=undefined;
   }else if(!detach){
     detach=track(window,()=>{},code=>{
       if(!rules[code] || !chrome.runtime?.id)return false;
       chrome.runtime.sendMessage({code}).catch(console.error);
       return true;
     });
   }
 }
 chrome.storage.local.get({rules:defaults,sites:[]}).then(data=>{
   ({rules,sites}=data);
   configure();
 });
 chrome.storage.onChanged.addListener((changes,area)=>{
   if(area!=='local' || !(changes.sites || changes.rules))return;
   if(changes.sites)sites=changes.sites.newValue??[];
   if(changes.rules)rules=changes.rules.newValue??defaults;
   configure();
 });
 chrome.runtime.onMessage.addListener(msg=>{
   if(msg.scroll==='top'||msg.scroll==='bottom')
     window.scrollTo({top:msg.scroll==='top'?0:document.documentElement.scrollHeight,behavior:'smooth'});
 });
})();
