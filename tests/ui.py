from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'GroupGesture'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page()
 p.set_default_timeout(3000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://test.example/**',lambda r:r.fulfill(path=root/r.request.url.split('/')[-1]))
 p.add_init_script('''window.calls=[];window.change=[];window.chrome={runtime:{id:"test",sendMessage:async m=>calls.push(m),onMessage:{addListener(){}}},storage:{local:{get:async d=>({...d,...JSON.parse(localStorage.test||'{}')}),set:async d=>{localStorage.test=JSON.stringify({...JSON.parse(localStorage.test||'{}'),...d});for(const f of change)f(Object.fromEntries(Object.entries(d).map(([k,newValue])=>[k,{newValue}])),'local')}},onChanged:{addListener:f=>change.push(f)}}}''')
 p.goto('https://test.example/options.html')
 p.wait_for_selector('.item')
 def draw(x,y):
  p.mouse.move(x,y);p.mouse.down(button='right');p.mouse.move(x,y-79,steps=7);p.mouse.move(x+45,y-79,steps=5);p.mouse.up(button='right')
 draw(400,p.locator('#pad').bounding_box()['y']+120)
 assert p.inner_text('#code')=='↑ →'
 p.select_option('#action','reload');p.click('#save')
 p.fill('#sites','*.x\n*');p.click('#saveSites');assert '2' in p.inner_text('#siteMsg')
 p.fill('#sites','*.example\nhttps://abc.org/a');p.click('#saveSites')
 p.reload();p.wait_for_selector('.item:nth-child(2)')
 assert p.input_value('#sites')=='*.example\nabc.org'
 p.route('https://test.example/web',lambda r:r.fulfill(content_type='text/html',body='<p>Web</p>'))
 p.goto('https://test.example/web')
 for name in ['shared','gesture']:p.add_script_tag(path=root/(name+'.js'))
 p.evaluate("window.menus=[]; window.addEventListener('contextmenu',e=>menus.push(e),true)")
 draw(300,300)
 assert p.evaluate('menus.map(e=>e.defaultPrevented)')==[False]
 assert p.evaluate('calls')==[{'interactive':True}]
 p.evaluate('chrome.storage.local.set({sites:[]})')
 draw(300,300)
 assert p.evaluate('calls.at(-1).code')=='UR'
 assert p.evaluate('menus.at(-1).defaultPrevented') is True
 p.keyboard.down('Shift')
 p.mouse.click(100,100,button='right')
 p.keyboard.up('Shift')
 assert p.evaluate('menus.at(-1).defaultPrevented') is False
 p.evaluate("chrome.storage.local.set({sites:['test.example']})")
 draw(300,300)
 assert p.evaluate('calls.length')==2
 assert p.evaluate('menus.map(e=>e.defaultPrevented)')==[False,True,False,False]
 assert not errors,errors
 print('UI PASS')
