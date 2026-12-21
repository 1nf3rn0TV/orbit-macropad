// The pad protocol only addresses a global effect. Custom colours live in the profile.
const palette=[[108,255,207],[110,183,255],[198,148,255]]
const rgbHex=c=>'#'+c.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('')
const paint=palette.map(c=>[...c,0])
let frame=0,lastPaint=0
function animateLights(){
 if(!frame)frame=requestAnimationFrame(glide)
}
function glide(t){
 frame=0
 if(!cfg||!connected)return
 let progress=1-Math.exp(-Math.min(64,(t-lastPaint)||16)/70),moving=false
 if(!prefs.motion)progress=1
 lastPaint=t
 paint.forEach((v,i)=>{
 const goal=[...profile().colors[i],allLit||lit===i?1.18:lit>=0?.04:selected===i?1:0.085]
 for(let j=0;j<4;j++){
 const d=goal[j]-v[j]
 if(Math.abs(d)<(j===3?.005:.65))v[j]=goal[j]
 else{v[j]+=d*progress;moving=true}
 }
 })
 draw()
 if(moving)animateLights()
}
function hsv(h,s,v){
 return [5,3,1].map(n=>{const k=(n+h/60)%6;return Math.round(255*v*(1-s*Math.max(-1,Math.min(k,4-k,1))))})
}
let hue=160,sat=.6,val=1,lighting=false
function readColor(skip){
 let [r,g,b]=profile().colors[selected].map(x=>x/255)
 val=Math.max(r,g,b)
 let d=val-Math.min(r,g,b)
 sat=val?d/val:0
 if(d)hue=((val===r?(g-b)/d:val===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360
 syncColor(skip)
}
function syncColor(skip){
 const c=profile().colors[selected],hex=rgbHex(c)
 $('ledDot').style.background=hex
 $('ledDot').style.left=(50+sat*47*Math.sin(hue*Math.PI/180))+'%'
 $('ledDot').style.top=(50-sat*47*Math.cos(hue*Math.PI/180))+'%'
 $('wheel').style.setProperty('--value',val)
 $('brightness').style.background='linear-gradient(90deg,black,'+rgbHex(hsv(hue,sat,1))+')'
 $('brightness').value=Math.round(val*255)
 if(skip!=='hex')$('hex').value=hex.toUpperCase()
 ;['red','green','blue'].forEach((id,j)=>{if(id!==skip)$(id).value=c[j]})
 for(let i=0;i<3;i++){
 let el=$('keyColor'+i);el.classList.toggle('picked',i===selected)
 el.style.setProperty('--tint',rgbHex(profile().colors[i]))
 }
 animateLights()
}
function changeColor(c,skip){profile().colors[selected]=c;update();if(skip)readColor(skip);else syncColor()}
function fromHsv(){changeColor(hsv(hue,sat,val))}
function lightPanel(on){
 lighting=on
 if(record)finishRecord()
 $('bindings').hidden=on;$('lighting').hidden=!on
 $('light').classList.toggle('accent',on)
 if(on){if(selected>2)selected=0;render();readColor()}
}
$('light').onclick=()=>lightPanel(!lighting)
$('back').onclick=()=>lightPanel(false)
for(let i=0;i<3;i++)$('keyColor'+i).onclick=()=>choose(i)
for(let i=0;i<3;i++)$('mode'+i).onclick=()=>usb('led',i)
const wheel=$('wheel')
function point(e){
 const b=wheel.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2
 hue=(Math.atan2(x,-y)*180/Math.PI+360)%360
 sat=Math.min(1,Math.hypot(x,y)/(b.width*.47));fromHsv()
}
wheel.onpointerdown=e=>{wheel.setPointerCapture(e.pointerId);point(e)}
wheel.onpointermove=e=>{if(wheel.hasPointerCapture(e.pointerId))point(e)}
wheel.onkeydown=e=>{
 let d=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault()
 if(['ArrowRight','ArrowLeft'].includes(e.key))hue=(hue+d*3+360)%360
 else sat=Math.max(0,Math.min(1,sat+d*.03))
 fromHsv()
}
$('brightness').oninput=e=>{val=+e.target.value/255;fromHsv()}
$('hex').oninput=e=>{
 const s=e.target.value.replace(/^#/,'')
 if(/^[0-9a-f]{6}$/i.test(s))changeColor(s.match(/../g).map(x=>parseInt(x,16)),'hex')
}
$('hex').onblur=()=>syncColor()
;['red','green','blue'].forEach((k,i)=>{
 $(k).oninput=e=>{let v=e.target.value;if(!/^\d{1,3}$/.test(v)||+v>255)return
 const c=profile().colors[selected].slice();c[i]=+v;changeColor(c,k)}
 $(k).onblur=()=>syncColor()
})
for(let color of ['#ff5876','#ffab54','#ffea82','#79f3b3','#57deff','#737aff','#c179ff','#ff8adc','#ffffff']){
 const b=button('',()=>changeColor(color.slice(1).match(/../g).map(x=>parseInt(x,16)),'swatch'),'swatch',color)
 b.style.background=color;b.setAttribute('aria-label',color);$('swatches').append(b)
}
