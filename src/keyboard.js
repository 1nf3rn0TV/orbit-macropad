function composer(step,seed=[]){
 finishRecord()
 const french=prefs.lang==='fr',t=(en,fr)=>french?fr:en
 const title=t('Build a shortcut','Composer un raccourci')
 const body=dialog(title,t('Select keys and mouse buttons together. Click again to remove one.','Combinez touches et boutons de souris. Cliquez à nouveau pour les retirer.'))
 modal.classList.add('composer')
 let picked=seed.slice()
 const current=pretty(step.value).split(' + ').filter(Boolean)
 body.innerHTML='<div class="row between summary"><div id="combination" class="row grow"></div><button id="clear" class="ghost"></button></div><div class="keyLayout"><div><div class="row boardHead"><small id="boardTitle"></small><div class="grow"></div><select id="layout" aria-label="Layout"><option>QWERTY</option><option>AZERTY</option><option>Numpad</option><option>F13 – F24</option></select></div><div id="keyboard"></div></div><div id="mouseSide"><small></small><div class="mouseShape"><div class="buttons"></div></div><div id="wheels"></div></div></div><div class="row bottomKeys"></div>'
 $('boardTitle').textContent=t('Keyboard','Clavier')
 $('mouseSide').querySelector('small').textContent=t('Mouse','Souris')
 $('layout').selectedIndex=french?1:0
 const bottom=body.querySelector('.bottomKeys')
 let old=button(t('Use current','Reprendre'),()=>{picked=current.slice();sync()},'ghost')
 old.title=step.value
 const apply=button(t('Apply shortcut','Appliquer'),()=>{if(picked.length){step.value=picked.join(' + ');modal.close();render()}},'primary')
 const spacer=document.createElement('div');spacer.className='grow'
 bottom.append(old,spacer,button('Cancel',()=>modal.close()),apply)
 $('clear').textContent=t('Clear','Effacer');$('clear').onclick=()=>{picked=[];sync()}
 const captions={Backspace:'⌫',PrintScreen:'PrtSc',PageUp:'PgUp',PageDown:'PgDn',Insert:'Ins',Delete:'Del',CapsLock:'Caps',ScrollLock:'ScrLk',Left:'←',Right:'→',Down:'↓',Up:'↑',Space:t('Space','Espace'),Shift:t('Shift','Maj'),Enter:t('Enter','Entrée'),Plus:'=',Minus:'−',Add:'+',Subtract:'−',Divide:'/',Multiply:'×',Decimal:'.', 'Mouse 1':t('Left','Gauche'),'Mouse 2':t('Right','Droite'),'Mouse 3':'III','Mouse 4':'4','Mouse 5':'5','Wheel up':'↑','Wheel down':'↓','Wheel left':'←','Wheel right':'→'}
 function toggle(k){
 const idx=picked.findIndex(x=>x.toLowerCase()===k.toLowerCase())
 if(idx>=0)picked.splice(idx,1)
 else if(picked.length<10)picked.push(k)
 picked.sort((a,b)=>rank(a)-rank(b))
 sync()
 }
 function rank(k){return /^(Win|Ctrl|Alt|Shift)$/i.test(k)?0:/^(Mouse|Wheel) /i.test(k)?2:1}
 function sync(){
 apply.disabled=!picked.length
 const summary=$('combination')
 summary.replaceChildren()
 if(!picked.length)summary.textContent=t('Select a combination','Choisissez une combinaison')
 picked.forEach((v,i)=>{if(i)summary.append('+');summary.append(button(v,()=>toggle(v),'pickedKey'))})
 body.querySelectorAll('[data-code]').forEach(k=>{const on=picked.some(x=>x.toLowerCase()===k.dataset.code.toLowerCase());k.classList.toggle('armed',on);k.setAttribute('aria-pressed',String(on))})
 }
 function make(k,label){
 let b=button(label||captions[k]||k,()=>toggle(k),'keycap',k)
 b.dataset.code=k;b.setAttribute('aria-label',k)
 return b
 }
 function row(arr){
 const div=document.createElement('div');div.className='keyrow'
 for(let token of arr){const [k,size]=token.split('~');let b=make(k);b.style.flex=(size||1)+' 0 0';div.append(b)}
 $('keyboard').append(div)
 }
 const fn=n=>Array.from({length:12},(_,i)=>'F'+(i+n))
 function layout(){
 const idx=$('layout').selectedIndex
 const az=idx===1
 $('keyboard').replaceChildren()
 if(idx<2){
 row(['Esc~1.2',...fn(1),'PrintScreen~1.4','Delete~1.2'])
 row(['\u0060',...'1234567890','Minus','Plus','Backspace~2'])
 row(['Tab~1.5',...(az?'AZERTYUIOP':'QWERTYUIOP'),'[',']','\\~1.5'])
 row(['CapsLock~1.8',...(az?'QSDFGHJKLM':'ASDFGHJKL;'),"'",'Enter~2.2'])
 row(['Shift~2.4',...(az?'WXCVBN,;./':'ZXCVBNM,./'),'Shift~2.6'])
 row(['Ctrl~1.5','Win~1.5','Alt~1.5','Space~5.5','Menu~1.4','Left','Up','Down','Right'])
 }else if(idx===2){
 row(['Ctrl','Win','Alt','Shift']);row(['NumLock','Divide','Multiply','Subtract'])
 row(['Num7','Num8','Num9','Add']);row(['Num4','Num5','Num6','Enter']);row(['Num1','Num2','Num3','Decimal']);row(['Num0~2','Backspace','Delete'])
 }else{
 row(['Ctrl','Win','Alt','Shift'])
 row(fn(13).slice(0,6));row(fn(13).slice(6));row(['Home','End','PageUp','PageDown','Insert','Delete'])
 row(['Pause','PrintScreen','ScrollLock','Mute','Play / pause']);row(['Previous track','Next track','Volume down','Volume up'])
 }
 sync()
 }
 $('layout').onchange=layout
 for(let k of ['Mouse 1','Mouse 2','Mouse 3','Mouse 4','Mouse 5'])body.querySelector('.buttons').append(make(k))
 for(let k of ['Wheel left','Wheel up','Wheel down','Wheel right'])$('wheels').append(make(k))
 layout()
}
function fallback(e){
 if(!record)return
 e.preventDefault();e.stopPropagation()
 if(e.repeat)return
 if(e.key==='Escape')return finishRecord()
 const mods=[e.metaKey&&'Win',e.ctrlKey&&'Ctrl',e.shiftKey&&'Shift',e.altKey&&'Alt'].filter(Boolean)
 if(['Meta','Control','Shift','Alt'].includes(e.key)){showKeys(mods.length?mods.join(' + ')+' + …':'Press shortcut…');return}
 if(e.type==='keyup')return
 const n=e.keyCode
 if(!n||n>254)return
 let k=n>=65&&n<=90||n>=48&&n<=57?String.fromCharCode(n):n>=112&&n<=135?'F'+(n-111):({8:'Backspace',9:'Tab',13:'Enter',32:'Space',37:'Left',38:'Up',39:'Right',40:'Down',46:'Delete',187:'Plus',189:'Minus'})[n]||'VK'+n
 finishRecord([...mods,k].join(' + '))
}
document.addEventListener('keyup',e=>{if(record)fallback(e)})

