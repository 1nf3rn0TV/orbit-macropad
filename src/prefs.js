let prefs={lang:'en',ask:false,admin_hint:true,motion:true},boot=false,admin=false
function preferences(changes={},startup){
 prefs={...prefs,...changes}
 window.ipc.postMessage(JSON.stringify({op:'preferences',data:prefs,boot:startup}))
}
function applyPrefs(v){
 prefs=v.settings;boot=v.boot??boot;admin=v.admin??admin
 document.body.classList.toggle('still',!prefs.motion)
 document.documentElement.lang=prefs.lang
 $('lang').textContent=prefs.lang==='fr'?'FR':'EN'
 translateAll()
}
function switchLang(){
 preferences({lang:prefs.lang==='en'?'fr':'en'})
}
$('lang').onclick=switchLang
function startupPrompt(){
 if(!prefs.ask||modal.open)return
 const b=dialog('Start Orbit with Windows?','Your shortcuts work while Orbit is running. Orbit can start minimized when you sign in. Change this anytime in Settings.')
 const row=document.createElement('div');row.className='row'
 row.append(button('Not now',()=>{preferences({ask:false});modal.close()}),button('Start with Windows',()=>{preferences({ask:false},true);modal.close()},'primary grow'))
 b.append(row)
}
function elevatedPrompt(){
 if(writing||dirty()){toast('Save your profile before restarting.',true);return}
 confirmAction('Restart as administrator?','Windows will ask for approval. Macros and programs launched by Orbit will also run as administrator until you quit.','Restart',()=>send('elevate'))
}
function settingsPanel(){
 const b=dialog('Settings','App preferences apply to this Windows account.')
 const line=(name,element)=>{let l=document.createElement('label');l.className='setting';let t=document.createElement('span');t.textContent=name;l.append(t,element);b.append(l)}
 const toggle=(name,on,fn)=>{let e=document.createElement('input');e.type='checkbox';e.checked=on;e.onchange=()=>fn(e.checked);line(name,e)}
 const lang=document.createElement('select')
 lang.add(new Option('English','en'));lang.add(new Option('Français','fr'));lang.value=prefs.lang
 lang.onchange=()=>preferences({lang:lang.value})
 line('Language',lang)
 toggle('Start minimized with Windows',boot,on=>preferences({ask:false},on))
 toggle('Smooth transitions',prefs.motion,on=>preferences({motion:on}))
 toggle('Offer administrator restart if blocked',prefs.admin_hint,on=>{preferences({admin_hint:on});elevate.hidden=!on})
 const note=document.createElement('p');note.textContent=admin?'Running as administrator. Quit and reopen Orbit to return to standard access.':'Orbit normally runs with standard permissions. Only restart as administrator to control an elevated app.'
 const elevate=button('Restart as administrator',elevatedPrompt)
 elevate.hidden=!prefs.admin_hint||admin
 b.append(note,elevate)
}
$('prefs').onclick=settingsPanel

function modifiers(field,inp,step){
 const row=document.createElement('div');row.className='modifiers'
 const keys=['Win','Ctrl','Shift','Alt']
 inp.mods=[]
 for(const key of keys){
 const btn=button(key,()=>{
    if(record&&record.inp!==inp)finishRecord()
    if(!record)inp.focus()
    if(record?.inp!==inp)return
    if(inp.mods.includes(key))inp.mods=inp.mods.filter(k=>k!==key);else inp.mods.push(key)
    btn.classList.toggle('armed',inp.mods.includes(key))
    showKeys('Press shortcut…')
 })
 btn.onmousedown=e=>e.preventDefault()
 row.append(btn)
 }
 inp.row=row;field.after(row)
}
function pretty(text){return text.split('+').map(k=>k.trim().replace(/^(ctrl|win|alt|shift)$/i,t=>t[0].toUpperCase()+t.slice(1).toLowerCase())).join(' + ')}
function mergeKeys(input,s){
 const mods=input.mods||[]
 if(!mods.length)return s
 return [...new Set([...mods,...(s==='Press shortcut…'?['…']:s.split(' + '))])].join(' + ')
}
function showKeys(s){
 if(!record)return
 const inp=record.inp
 const val=mergeKeys(inp,s)
 inp.value=val==='Press shortcut…'&&prefs.lang==='fr'?'Tapez un raccourci…':val
 inp.scrollLeft=inp.scrollWidth
 if(prefs.motion)inp.animate([{color:'#71ccac'},{color:'#cbffef'}],{duration:120})
}
function caretFor(input){
 if(input.tagName!=='INPUT'||input.readOnly||input.type!=='text')return
 const wrapper=document.createElement('div');wrapper.className='caretWrap grow'
 input.replaceWith(wrapper);const line=document.createElement('span');line.className='cursor';wrapper.append(input,line)
 const meter=document.createElement('canvas').getContext('2d')
 function place(){
 const style=getComputedStyle(input)
 meter.font=style.font
 const pos=input.selectionStart||0
 const x=parseFloat(style.paddingLeft)+meter.measureText(input.value.slice(0,pos)).width+pos*parseFloat(style.letterSpacing||'0')-input.scrollLeft+1
 line.style.transform='translateX('+Math.max(1,x)+'px)'
 line.style.visibility=input.selectionStart===input.selectionEnd?'visible':'hidden'
 }
 for(let e of ['input','select','focus','click','keyup','scroll','selectionchange'])input.addEventListener(e,place)
}


