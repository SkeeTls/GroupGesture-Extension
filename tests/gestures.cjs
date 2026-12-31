const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
const listeners={},log=[];
const window={addEventListener:(k,fn)=>listeners[k]=fn, removeEventListener:k=>delete listeners[k]};
vm.runInNewContext(fs.readFileSync(__dirname+'/../GroupGesture/shared.js','utf8')+
 ';track(window,()=>{},p=>log.push(p))',{window,log,performance});
function draw(points,steps,options={}){
 log.length=0;
 const send=(type,x,y)=>listeners[type]?.({isTrusted:true,buttons:2,button:2,clientX:x,clientY:y,preventDefault(){},...options});
 let x=0,y=0;
 send('mousedown',x,y);
 for(const [a,b] of points){
  for(let i=1;i<=steps;i++)send('mousemove',x+(a-x)*i/steps,y+(b-y)*i/steps);
  x=a;y=b;
 }
 send('mouseup',x,y);
 return log[0];
}
for(const n of [1,2,9,79,120]){
 assert.equal(draw([[0,-79],[45,-79]],n),'UR');
 assert.equal(draw([[0,79],[0,20],[-44,20],[-44,110]],n),'DULD');
 assert.equal(draw([[2,39]],n),undefined);
 assert.equal(draw([[44,44]],n),undefined);
 assert.equal(draw([[0,100]],n,{shiftKey:true}),undefined);
}
assert.deepEqual(Object.keys(listeners).sort(),['contextmenu','mousedown']);
console.log('Gestures PASS');
function fire(type,x=0,opts={}){
 let prevented=false;
 listeners[type]?.({isTrusted:true,buttons:2,button:2,clientX:x,clientY:0,
   preventDefault(){prevented=true},stopImmediatePropagation(){},...opts});
 return prevented;
}
log.length=0;
fire('mousedown');
assert.equal(fire('contextmenu'),true);
fire('mousemove',60);
fire('mouseup',60);
assert.deepEqual(log,['R']);
fire('mousedown');
assert.equal(fire('contextmenu'),true);
fire('mouseup');
fire('mousedown',3);
assert.equal(fire('contextmenu',3),false);
assert.equal(listeners.mouseup,undefined);
fire('mousedown',0,{shiftKey:true});
assert.equal(fire('contextmenu',0,{shiftKey:true}),false);
fire('mousedown');
fire('mouseup');
assert.equal(fire('contextmenu'),false);
fire('mousedown');
fire('mouseup',50);
assert.equal(fire('contextmenu',50),true);
assert.equal(fire('contextmenu',50,{shiftKey:true}),false);
fire('mousedown');
fire('blur');
assert.equal(fire('contextmenu'),false);
console.log('Early and late menus PASS');
