const actions = {
 group:'Новая вкладка в текущей группе', newTab:'Новая вкладка вне группы',
 duplicate:'Дублировать вкладку', close:'Закрыть вкладку',
 next:'Следующая вкладка', prev:'Предыдущая вкладка',
 pin:'Закрепить или открепить вкладку', mute:'Включить или выключить звук вкладки',
 back:'Назад', forward:'Вперёд', reload:'Обновить страницу',
 hard:'Обновить без кеша', top:'В начало страницы', bottom:'В конец страницы',
 zoomIn:'Увеличить масштаб', zoomOut:'Уменьшить масштаб', reset:'Сбросить масштаб'
};
const defaults = {U:'group'};
const arrows = {U:'↑',D:'↓',L:'←',R:'→'};
const pretty = code => [...code].map(c=>arrows[c]).join(' ');
function track(area, preview, finish, recording=false) {
 let last, path='', until=0, earlyMenu=false, retry;
 function step(e) {
   // Follow the extremum of the current segment up to the actual corner.
   const point={x:e.clientX,y:e.clientY};
   const prev=path.at(-1);
   const dx=point.x-last.x, dy=point.y-last.y;
   const x=Math.abs(dx), y=Math.abs(dy);
   const dir=x>y ? (dx>0?'R':'L') : (dy>0?'D':'U');
   if(prev===dir){
     last=point;
     return;
   }
   if(Math.max(x,y)<40 || Math.max(x,y)<1.25*Math.min(x,y)) return;
   last=point;
   if(!path.endsWith(dir) && path.length<=8) {
     path+=dir;
     preview(path);
   }
 }
 function stop(){
   last=null;
   window.removeEventListener('mousemove',move,true);
   window.removeEventListener('mouseup',release,true);
   window.removeEventListener('blur',stop,true);
   window.removeEventListener('keydown',escape,true);
 }
 function escape(e){if(e.key==='Escape')stop()}
 function start(e){
   if(!e.isTrusted)return;
   until=0;
   stop();
   const previous=retry;
   retry=null;
   earlyMenu=false;
   if(e.buttons!==2 || e.shiftKey)return;
   // A native menu cancelled on press cannot be reopened by script on release.
   if(previous && performance.now()<previous.until &&
      Math.hypot(e.clientX-previous.x,e.clientY-previous.y)<=10)return;
   path=''; last={x:e.clientX,y:e.clientY};
   preview('');
   window.addEventListener('mousemove',move,true);
   window.addEventListener('mouseup',release,true);
   window.addEventListener('blur',stop,true);
   window.addEventListener('keydown',escape,true);
 }
 function move(e){
   if(!e.isTrusted)return;
   if(e.buttons!==2)return stop();
   step(e);
 }
 function release(e){
   if(!e.isTrusted || e.button!==2)return;
   step(e);
   stop();
   if(earlyMenu && !recording && !path)
     retry={x:e.clientX,y:e.clientY,until:performance.now()+650};
   if(path && finish(path)){
     until=performance.now()+400;
     e.preventDefault();
   }
 }
 function menu(e){
   if(e.button!==2 || e.shiftKey)return;
   // macOS and Linux can dispatch contextmenu before the first mousemove.
   if(last)earlyMenu=true;
   if(last || (recording && area.contains(e.target)) || performance.now()<until){
     e.preventDefault();e.stopImmediatePropagation();
   }
 }
 area.addEventListener('mousedown',start,true);
 area.addEventListener('contextmenu',menu,true);
 return ()=>{
   stop();
   area.removeEventListener('mousedown',start,true);
   area.removeEventListener('contextmenu',menu,true);
 };
}

function parseSites(text){
 const sites=new Set();
 text.split(/\r?\n/).forEach((line,i)=>{
   const value=line.trim();
   if(!value)return;
   try{
     const mask=value.startsWith('*.');
     const raw=mask?value.slice(2):value;
     if(!raw || /[\s*\\]/.test(raw) || (mask && /[/?#:]/.test(raw)))throw Error();
     const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);
     const host=url.hostname.replace(/\.$/,'');
     if(url.username || url.password || !host || host==='http' || host==='https' ||
        raw.includes('://') && !/^https?:\/\//i.test(raw) ||
        (!host.startsWith('[') && host.split('.').some(s=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/.test(s))))throw Error();
     sites.add((mask?'*.':'')+host);
   }catch{throw Error('Проверь адрес в строке '+(i+1))}
 });
 return [...sites];
}
function matchesSite(host,sites){
 const name=host.toLowerCase().replace(/\.$/,'');
 return sites.some(s=>s.startsWith('*.')?name.endsWith(s.slice(1)):name===s);
}
