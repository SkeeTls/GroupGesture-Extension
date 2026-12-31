const el=id=>document.getElementById(id);
let rules, editing='', code='';
function show(value){
 code=value;
 el('code').textContent=pretty(code)||'···';
 const duplicate=code!==editing && rules?.[code];
 el('msg').textContent=code.length>8?'Слишком длинный жест. Нарисуй его заново.':
   duplicate?'Этот жест уже выполняет действие «'+actions[duplicate]+'». Выбери другой жест.':'';
 el('save').disabled=!rules||!code||!!duplicate||code.length>8;
}
function edit(key=''){
 editing=key;
 el('action').value=rules[key]||'group';
 el('title').textContent=key?'Изменить жест':'Новый жест';
 el('cancel').hidden=!key;
 show(key);
 if(key)el('title').scrollIntoView({block:'center'});
}
async function commit(next,message){
 try{
   await chrome.storage.local.set({rules:next});
   rules=next;edit();render();
   el('msg').textContent=message;
 }catch{el('msg').textContent='Не удалось сохранить изменения.'}
}
function button(label,fn){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;
}
function render(){
 el('list').replaceChildren();
 for(const [key,value] of Object.entries(rules)){
   const row=document.createElement('div');row.className='item';
   const glyph=document.createElement('strong'),name=document.createElement('span');
   glyph.textContent=pretty(key);name.textContent=actions[value];
   row.append(glyph,name,button('Изменить',()=>edit(key)),button('Удалить',()=>{
     if(!confirm('Удалить жест '+pretty(key)+'?'))return;
     const next={...rules};delete next[key];commit(next,'Жест удалён');
   }));
   el('list').append(row);
 }
 if(!Object.keys(rules).length)el('list').textContent='Пока нет сохранённых жестов.';
}
for(const [id,title] of Object.entries(actions))el('action').add(new Option(title,id));
for(const dir of 'LUDR')el('clear').before(button(arrows[dir],()=>{
 if(code.length<8&&!code.endsWith(dir))show(code+dir);
}));
el('clear').onclick=()=>show('');
el('cancel').onclick=()=>edit();
el('save').onclick=()=>{
 if(el('save').disabled)return;
 const next={...rules};
 if(editing)delete next[editing];
 next[code]=el('action').value;
 commit(next,'Сохранено　'+pretty(code)+'　'+actions[next[code]]);
};
track(el('pad'),show,()=>true,true);
chrome.storage.local.get({rules:defaults}).then(data=>{rules=data.rules;render();show(code)});
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local' && changes.rules){
   rules=changes.rules.newValue??defaults;render();show(code);
 }
});

const autoGroup = el('autoGroup');
chrome.storage.local.get({autoGroup:true}).then(data=>{
 autoGroup.checked=data.autoGroup;
 autoGroup.disabled=false;
});
autoGroup.onchange=async()=>{
 try {
   await chrome.storage.local.set({autoGroup:autoGroup.checked});
 } catch {
   autoGroup.checked=!autoGroup.checked;
   el('msg').textContent='Не удалось сохранить настройку.';
 }
};
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local' && changes.autoGroup) autoGroup.checked=changes.autoGroup.newValue??true;
});

const sites=el('sites'),saveSites=el('saveSites'),siteMsg=el('siteMsg');
function displaySites(lines){
 sites.value=lines.join('\n');
 sites.disabled=false;
 saveSites.disabled=true;
}
chrome.storage.local.get({sites:[]}).then(data=>displaySites(data.sites));
sites.oninput=()=>{saveSites.disabled=false;siteMsg.textContent=''};
saveSites.onclick=async()=>{
 try{
   const lines=parseSites(sites.value);
   sites.disabled=saveSites.disabled=true;
   await chrome.storage.local.set({sites:lines});
   displaySites(lines);
   siteMsg.textContent='Сохранено';
 }catch(error){
   sites.disabled=saveSites.disabled=false;
   siteMsg.textContent=error.message;
 }
};
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local' && changes.sites && saveSites.disabled)displaySites(changes.sites.newValue??[]);
});
