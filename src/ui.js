const icons={gear:'M10 3h4l.6 2.2 2.2 1.2L19 6l2 3.5-1.6 1.6v2L21 15l-2 3.3-2.2-.5-2.2 1.2-.6 2h-4l-.6-2-2.2-1.2-2.2.5L3 15l1.6-1.9v-2L3 9.5 5 6l2.2.4 2.2-1.2ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',dots:'M4 12h1m6 0h1m6 0h1',minus:'M5 12h14',plus:'M5 12h14M12 5v14',max:'M5 5h14v14H5Z',x:'M5 5l14 14M19 5L5 19',pause:'M8 5v14M16 5v14',play:'M6 4l13 8-13 8Z',save:'M5 3h11l5 5v13H3V3Z M8 3v6h8V3M8 21v-7h8v7',settings:'M3 7h5m5 0h8M3 17h10m5 0h3M8 5h5v4H8ZM13 15h5v4h-5Z',sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',pulse:'M2 12h5l3-8 4 16 3-8h5',reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',top:'M2 6h20v12H2ZM6 10v4m4-4v4m4-4v4m4-4v4',left:'M20 12H4m7-7-7 7 7 7',down:'M12 4v16m-7-7 7 7 7-7',right:'M4 12h16m-7-7 7 7-7 7',up:'M12 20V4m-7 7 7-7 7 7',ccw:'M3 4v6h6M3 10a9 9 0 1 1 1 7',cw:'M21 4v6h-6m6 0a9 9 0 1 0-1 7',press:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',record:'M2 5h20v14H2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M7 15h10',folder:'M2 5h8l2 3h10v12H2Z'}
const icon=k=>'<svg viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
const send=(op,data)=>window.ipc.postMessage(JSON.stringify({op,data,alt:op==='led'?(cfg?.led_alt??true):cfg?.alt}))
const names=['Key 1','Key 2','Key 3','Turn left','Dial press','Turn right'],symbols=['left','down','right','ccw','press','cw']
const types={hotkey:'Hotkey',text:'Type text',url:'Open link',program:'Run program',cmd:'CMD command',media:'Media control',snip:'Screen snip',screen:'Full screenshot',delay:'Delay',profile:'Next profile'}
const media=['Volume down','Mute','Volume up','Previous track','Play / pause','Next track','Stop']
const hints={hotkey:'Click a modifier or hold it on your keyboard. Esc cancels.',text:'Types into the focused window.',url:'Use a full http or https address.',cmd:'Runs in cmd.exe with no visible console. Only use commands you trust.',program:'Select an executable. Use CMD for arguments.',snip:'Win + Shift + S opens area selection.',screen:'Win + Print Screen saves to Screenshots.',delay:'Milliseconds, up to 60,000.',profile:'Cycles through saved profiles for this session.'}
const initial={hotkey:'Ctrl+S',media:'Play / pause',delay:'300',url:'https://'}
let cfg,saved,paused=false,checking=false,learning=null,seen=new Set(),pending=null,writing=false,record=null,toastTimer,files=null
const profile=()=>cfg.profiles[cfg.active],seq=()=>profile().bindings[selected]
const dirty=()=>JSON.stringify(saved)!==JSON.stringify(cfg)
function toast(t,err=false){let el=$('toast');clearTimeout(toastTimer);el.textContent=t;el.className=err?'err':'';el.hidden=false;toastTimer=setTimeout(()=>el.hidden=true,err?5200:2200)}
function button(text,handler,klass='',title=''){let b=document.createElement('button');b.textContent=text;b.className=klass;b.onclick=handler;b.title=title;return b}
function control(k,title,fn){let b=button('',fn,'icon',title);b.innerHTML=icon(k);b.setAttribute('aria-label',title);return b}
function label(steps){let s=steps[0];if(!s)return 'Unassigned';if(steps.length>1)return steps.length+' steps · '+types[s.kind];return ['hotkey','media'].includes(s.kind)?pretty(s.value):types[s.kind]}

let connected=false,serial=0
function finishRecord(value){
 if(!record)return
 const {id,inp,step}=record;record=null
 send('stopRecord',id)
 if(value!==undefined)step.value=mergeKeys(inp,value);inp.mods=[];inp.row?.querySelectorAll('button').forEach(b=>b.classList.remove('armed'))
 inp.value=pretty(step.value)
 inp.classList.remove('recording')
 inp.blur()
 update()
}
function bindField(inp,step,field){
 inp.readOnly=true
 inp.value=pretty(step.value)
 inp.onfocus=()=>{
   if(!connected||writing||checking){inp.blur();return}
   if(record)finishRecord()
   record={id:++serial,inp,step}
   inp.classList.add('recording');inp.value='Starting…'
   send('record',serial)
 }
 inp.onblur=()=>{if(record?.inp===inp)finishRecord()}
 field.append(control('record','Keyboard and mouse',()=>composer(step,inp.mods||[])))
}
window.addEventListener('blur',()=>finishRecord())
function connection(count){
 const arrived=!connected&&count===1
 connected=count===1
 if(!connected){
   stopFlight()
   drag=null
   writing=false;finishRecord()
   if(modal.open&&modal.dataset.role!=='app')modal.close()
   if(checking)$('check').click()
   $('plugTitle').textContent=count?'Connect one macropad':'Please plug in your macropad'
   $('plugHint').textContent=count?'Disconnect the extra pad to resume your profile.':'Use a USB-C data cable. Your profile will return automatically when Orbit detects the pad.'
   $('last').textContent='Waiting for pad input'
 }
 document.body.classList.toggle('away',!connected)
 $('live').textContent=!connected?'Waiting for USB':checking?'Checking inputs':paused?'Paused':'Running'
 if(connected){if(arrived)flyIn();draw();animateLights()}
}
$('retry').onclick=()=>{send('scan');$('retry').disabled=true;setTimeout(()=>$('retry').disabled=false,550)}
/*LIGHTS*/
function update(){
 $('ledShortcut').hidden=selected>2
 $('format').value=+(cfg.led_alt??true)
 if(selected<3)$('ledShortcut').style.setProperty('--tint',rgbHex(profile().colors[selected]))

 $('state').textContent=dirty()?'Unsaved changes':'Saved locally';$('undo').disabled=!dirty()
 $('test').disabled=!seq().length||paused||checking
 names.forEach((name,i)=>{$('b'+i).classList.toggle('selected',selected===i);$('b'+i).querySelector('span').textContent=label(profile().bindings[i])})
}
names.forEach((name,i)=>{let b=button('',()=>choose(i));b.id='b'+i;b.innerHTML='<i>'+icon(symbols[i])+'</i><div class="grow"><b>'+name+'</b><span></span></div>';$(i<3?'keys':'dial').append(b)})
function choose(i){if(i>2&&lighting)lightPanel(false);selected=i;render();$('steps').scrollTop=0}
function render(){
 finishRecord();$('profile').replaceChildren(...cfg.profiles.map((p,i)=>new Option(p.name,i,false,i===cfg.active)))
 $('current').textContent=names[selected];$('trigger').textContent='F'+(13+cfg.order[selected]);$('num').textContent=seq().length+' step'+(seq().length===1?'':'s')
 $('steps').replaceChildren()
 seq().forEach((s,i)=>{
 const box=document.createElement('div');box.className='step';box.innerHTML='<div class="row"><span class="mono accent">'+String(i+1).padStart(2,'0')+'</span><select class="grow" aria-label="Action type"></select></div>'
 let row=box.firstChild,menu=row.lastChild
 for(let [k,t] of Object.entries(types))menu.add(new Option(t,k,false,k===s.kind))
 menu.onchange=()=>{s.kind=menu.value;s.value=initial[s.kind]||'';render()}
 for(let [d,k] of [[-1,'up'],[1,'down']])if(seq().length>1){let b=control(k,'Move '+k,()=>{let a=seq();[a[i],a[i+d]]=[a[i+d],a[i]];render()});b.disabled=!seq()[i+d];row.append(b)}
 row.append(control('x','Remove step',()=>{seq().splice(i,1);render()}))
 let field=document.createElement('div');field.className='field'
 if(['hotkey','text','url','program','cmd','media','delay'].includes(s.kind)){
 let inp=document.createElement(s.kind==='media'?'select':['text','cmd'].includes(s.kind)?'textarea':'input')
 if(s.kind==='media')media.forEach(t=>inp.add(new Option(t,t)))
 if(s.kind==='delay'){inp.type='number';inp.min=0;inp.max=60000}
 inp.value=s.value;inp.placeholder=types[s.kind];inp.setAttribute('aria-label',types[s.kind]);inp.spellcheck=false;inp.rows=3
 inp.oninput=()=>{s.value=inp.value;update()};field.append(inp)
 if(s.kind==='program')field.append(control('folder','Browse',()=>{files=inp;send('browse')}))
 if(s.kind==='hotkey')bindField(inp,s,field)
 box.append(field);if(s.kind==='hotkey'){modifiers(field,inp,s);const b=button('Keyboard and mouse',()=>composer(s));b.className='build';b.insertAdjacentHTML('afterbegin',icon('record'));box.append(b)}else caretFor(inp)}
 if(hints[s.kind]){let h=document.createElement('div');h.className='hint';h.textContent=hints[s.kind];box.append(h)}
 $('steps').append(box)
 });update();if(lighting)readColor();draw();animateLights()
}
document.addEventListener('keydown',e=>{
 if(record){fallback(e);return}
 if(e.ctrlKey&&e.key==='s'&&!$('modal').open){e.preventDefault();$('save').click()}
 if(e.key==='F5'||(e.ctrlKey&&['r','p','o','u'].includes(e.key)))e.preventDefault()
})
$('profile').onchange=e=>{cfg.active=+e.target.value;render();$('save').click()}
$('add').onclick=()=>{seq().push({kind:'hotkey',value:'Ctrl+S'});render();$('steps').scrollTop=1e6}
$('save').onclick=()=>{pending=structuredClone(cfg);send('save',pending)}
$('undo').onclick=()=>{cfg=structuredClone(saved);render()}
const modal=$('modal')
function dialog(title,desc){modal.classList.remove('composer');modal.dataset.role=['Settings','Start Orbit with Windows?','Restart as administrator?','Discard changes?'].includes(title)?'app':'pad';modal.innerHTML='<div class="row between"><h2></h2></div><p></p><div id="body"></div>';modal.querySelector('h2').textContent=title;modal.querySelector('p').textContent=desc;modal.firstChild.append(control('x','Close',()=>modal.close()));if(!modal.open)modal.showModal();return $('body')}
function confirmAction(title,desc,action,fn){let b=dialog(title,desc),row=document.createElement('div');row.className='row';row.append(button('Cancel',()=>modal.close()),button(action,()=>{modal.close();fn()},'primary grow'));b.append(row)}
$('test').onclick=()=>confirmAction('Test sequence','Orbit will minimize and run these steps in 450 ms. Text and shortcuts go to the window behind Orbit. Commands and launches run for real.','Run now',()=>send('test',seq()))
$('manage').onclick=()=>{
 let b=dialog('Profiles','Profiles are stored on this PC. Switching profiles saves all current edits.')
 let name=document.createElement('input');name.maxLength=32;name.value=profile().name;b.append(name)
 const change=fn=>{fn();modal.close();render();$('save').click()}
 let row=document.createElement('div');row.className='row'
 row.append(button('Rename',()=>change(()=>profile().name=name.value.trim()||profile().name)),button('Duplicate',()=>change(()=>{let p=structuredClone(profile());p.name+=' copy';cfg.active=cfg.profiles.push(p)-1})),button('New',()=>change(()=>{cfg.active=cfg.profiles.push({name:'Profile '+(cfg.profiles.length+1),colors:structuredClone(palette),bindings:names.map(()=>[])})-1}),'primary grow'));b.append(row)
 if(cfg.profiles.length>1)b.append(button('Delete profile',()=>confirmAction('Delete '+profile().name+'?','This removes all six bindings from this profile.','Delete',()=>change(()=>{cfg.profiles.splice(cfg.active,1);cfg.active=0})),'danger ghost'))
}
function pause(){send('pause',paused||checking||!!learning);$('pause').innerHTML=icon(paused?'play':'pause')+(paused?'Resume':'Pause');$('live').textContent=checking?'Checking inputs':learning?'Learning':paused?'Paused':'Running';$('live').classList.toggle('ok',!paused);update()}
$('pause').onclick=()=>{paused=!paused;pause()}
function elSeen(i){$('b'+i).classList.add('seen')}
function guide(){$('guide').textContent=checking?seen.size+' / 6 detected · Actions suspended':'Drag to rotate  ·  Click a control to edit'}
$('check').onclick=()=>{checking=!checking;seen.clear();document.querySelectorAll('.seen').forEach(el=>el.classList.remove('seen'));$('check').textContent=checking?'Finish check':'Input check';$('check').classList.toggle('accent',checking);guide();pause()}
modal.onclose=()=>{if(learning){learning=null;pause();if(!connected)$('live').textContent='Waiting for USB'}}
function learn(){
 learning=[];pause();let b=dialog('Match your controls','Follow the prompts with the dial on the right. Actions are paused. Cancel to keep your old order.');b.innerHTML='<h2 class="accent" id="learn">1 / 6 · Key 1</h2>'
}
function usb(op,data){if(writing||!connected)return;writing=true;toast('Writing to pad…');send(op,data)}
$('settings').onclick=()=>{
 send('scan');let b=dialog('Device setup','Orbit listens for F13–F18 from one 1189:8890 pad. Keep Orbit open or minimized to run saved actions.')
 b.innerHTML='<div class="mono" id="usbstatus"></div><hr><h2>Input order</h2><p>Match the switches and dial to the preview if they appear reversed.</p>'
 b.append(button('Match controls',learn));b.insertAdjacentHTML('beforeend','<hr><h2>Layer 1</h2><p>Only repeat setup if the pad stops sending F13–F18. Regular saves stay on this PC.</p>')
 let format=document.createElement('select')
 format.add(new Option('Standard · A1',0,false,!cfg.alt));format.add(new Option('Alternate · FE',1,false,!!cfg.alt))
 format.onchange=()=>{cfg.alt=!!+format.value;update()}
 b.insertAdjacentHTML('beforeend','<p>If Input check stays at zero, select Alternate and write layer 1. This choice only changes the key setup format.</p>');b.append(format,document.createElement('br'))
 b.append(button('Set up layer 1',()=>confirmAction('Replace layer 1?','This overwrites all six onboard bindings with F13–F18. Existing assignments cannot be read back.','Write to pad',()=>usb('setup'))))
}
$('ledShortcut').onclick=()=>lightPanel(true)
function closeApp(){if(writing)return toast('Wait for USB write to finish');if(dirty())confirmAction('Discard changes?','The last saved profile will be kept.','Discard and quit',()=>send('exit'));else send('exit')}
$('exit').onclick=closeApp;for(let id of ['min','max'])$(id).onclick=()=>send(id)
$('bar').onmousedown=e=>{if(e.button===0&&!e.target.closest('button,select'))send(e.detail===2?'max':'drag')}
document.oncontextmenu=e=>{if(!e.target.closest('input,textarea'))e.preventDefault()}
window.receive=v=>{
 if(v.capture!==undefined&&v.capture===record?.id){
  if(v.preview!==undefined)showKeys(v.preview)
  else finishRecord(v.value)
 }

 if(v.settings)applyPrefs(v)
 if(v.config){cfg=v.config;saved=structuredClone(cfg);render();if(v.broken)toast('Could not read profiles.json. Saving disabled.',true)}
 if(v.config&&prefs.ask)startupPrompt()
 if(v.count!==undefined&&cfg){connection(v.count);let t=v.count===1?'Connected':v.count?'Multiple pads':'Disconnected';$('status').textContent=t;$('status').classList.toggle('ok',v.count===1);if($('usbstatus'))$('usbstatus').textContent=t+' · USB 1189:8890'}
 if(v.saved){saved=pending;update();toast('Profile saved');flash(-2)}
 if(v.usb){writing=false;if(!v.error&&v.mode!=null){for(let i=0;i<3;i++)$('mode'+i).classList.toggle('modeOn',i===v.mode)}if(!v.error){toast(v.mode==null?'Layer 1 sent · Use Input check':'LED mode sent');flash(-2)}}
 if(v.error){if(modal.open)modal.close();toast(v.error,true);if(v.error.startsWith('Windows blocked input')&&prefs.admin_hint&&!admin)elevatedPrompt()}
 if(v.path&&files){files.value=v.path;files.oninput();files=null}
 if(cfg&&v.active!==undefined){let name=saved.profiles[v.active]?.name;let idx=cfg.profiles.findIndex(p=>p.name===name);if(idx<0)return;saved.active=v.active;cfg.active=idx;render();toast(profile().name)}
 if(v.close)closeApp()
 if(v.hit!==undefined && cfg && connected){let i=v.hit
 if(learning){if(learning.includes(v.raw))return;learning.push(v.raw);if(learning.length===6){cfg.order=learning;learning=null;modal.close();pause();render();$('save').click()}else $('learn').textContent=(learning.length+1)+' / 6 · '+names[learning.length];return}
 if(checking){seen.add(i);guide();choose(i);elSeen(i)}
 flash(i);$('last').textContent=names[i]+'  ·  F'+(13+v.raw);let el=$('b'+i);el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),230)}
}
/*KEYBOARD*/
/*PREFS*/
/*FR*/
$('format').onchange=e=>{cfg.led_alt=!!+e.target.value;update();for(let i=0;i<3;i++)$('mode'+i).classList.remove('modeOn')}
$('ledTest').onclick=()=>{lightPanel(false);if(!checking)$('check').click()}
send('ready')
