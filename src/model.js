const $=id=>document.getElementById(id),canvas=$('model'),ctx=canvas.getContext('2d')
let yaw=.24,tilt=.8,zoom=1,selected=0,hits=[],drag=null,spin=-1.05,lit=-1,allLit=false
const controls=[-25,-5,15,37]
let flightFrame=0,waitingForView=false
function stopFlight(){
 cancelAnimationFrame(flightFrame)
 flightFrame=0
 waitingForView=false
}
function flyIn(){
 stopFlight()
 if(!prefs.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 if(document.hidden||modal.open){waitingForView=true;return}
 let start
 function frame(now){
   start??=now
   const t=Math.min(1,(now-start)/1550)
   // Sweep in low, rise above the switches, then ease down to the editing angle.
   const u=t*t*(3-2*t),arc=Math.sin(Math.PI*u)
   yaw=.24-1.32*(1-u)**2
   tilt=.8-.52*(1-u)+.28*arc
   zoom=1-.18*(1-u)+.085*arc
   flightFrame=t<1?requestAnimationFrame(frame):0
   if(!flightFrame){yaw=.24;tilt=.8;zoom=1}
   draw()
 }
 yaw=-1.08;tilt=.28;zoom=.82
 flightFrame=requestAnimationFrame(frame)
}
function resumeFlight(){if(waitingForView)flyIn()}
document.addEventListener('visibilitychange',resumeFlight)
document.addEventListener('close',resumeFlight,true)
for(const event of ['pointerdown','wheel','click'])$('stage').addEventListener(event,stopFlight,true)
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio
 if(!w||!h)return
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);hits=[]
 const ca=Math.cos(yaw),sa=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt)
 const scale=zoom*Math.min(w*.87/106,(h-170)/(Math.abs(sa)*98*st+32*st+29*ct))
 
 // Positive y faces the user. Perspective makes the front edge larger.
 function p(x,y,z){
   const depth=(sa*x+ca*y)*ct+(z-12)*st
   const f=scale*340/(340-depth)
   return [w/2+f*(ca*x-sa*y),h*.51+f*((sa*x+ca*y)*st-(z-12)*ct)]
 }
 function ring(x,y,z,a,b,r){
 const arr=[]
 for(let j=0;j<4;j++)for(let i=0;i<13;i++){
 const t=(j+i/12)*Math.PI/2
 arr.push(p(x+([1,-1,-1,1][j])*(a/2-r)+r*Math.cos(t),y+(j<2?1:-1)*(b/2-r)+r*Math.sin(t),z))
 }return arr}
 function line(points,color,width=1,fill=null,close=false){
 let path=new Path2D();points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));if(close)path.closePath()
 if(fill){ctx.fillStyle=fill;ctx.fill(path)}if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(path)}return path
 }
 function hull(arr){
 const pts=arr.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 function half(ps){let q=[];for(let v of ps){while(q.length>1){let a=q.at(-2),b=q.at(-1);if((b[0]-a[0])*(v[1]-a[1])>(b[1]-a[1])*(v[0]-a[0]))break;q.pop()}q.push(v)}q.pop();return q}
 return half(pts).concat(half(pts.reverse()))
 }
 function grad(points,colors){
 const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]),g=ctx.createLinearGradient(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys))
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 function solid(a,b,stroke,side,top,width=1){
 const path=line(hull(a.concat(b)),stroke,width,grad(a,side),true)
 line(b,stroke,width,grad(b,top),true);return path}
 function glow(pos,r,color){let [x,y]=pos,g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)}
 const plate=z=>ring(0,0,z,100,32,5),edge='#a9b5c5',silver='#e3eaf3',mint='#9ef5d6',slate=['#383f49','#15191f','#2b333d']

 function connector(){
   // Rear-facing USB-C, just behind the gap between K3 and the encoder.
   const cable=[p(21,-26,5.6),p(21,-31,5.6),p(20,-35,5.6),p(17,-39,5.6)]
   const g=ctx.createLinearGradient(...cable[0],...cable[3]);g.addColorStop(0,'#a8b7c9');g.addColorStop(1,'#a8b7c900')
   line(cable,g,scale*2.7)
   solid(ring(21,-26,4,5,4,1),ring(21,-26,7.2,5,4,1),edge,slate,slate)
   solid(ring(21,-21,3.5,10,10,1.3),ring(21,-21,7.7,10,10,1.3),silver,slate,['#667481','#343c46'])
   line([p(17,-17.5,7.8),p(25,-17.5,7.8)],edge,.8)
 }
 if(ca>=0)connector()
 ctx.shadowColor='#000d';ctx.shadowBlur=26;ctx.shadowOffsetY=17;line(plate(0),null,1,'#080a0d',true);ctx.shadowBlur=ctx.shadowOffsetY=0
 solid(plate(0),plate(2),'#687481',['#0d1015','#1e2329'],slate)
 solid(plate(2),plate(5.2),edge,['#47515b','#191f29','#47515b'],slate)
 solid(plate(5.2),plate(6),'#81919f',['#11151a','#242932'],['#151a20','#283039'])
 for(let x of [-46,46])for(let y of [-12,12]){
 solid(ring(x,y,6,3,3,1.5),ring(x,y,10,3,3,1.5),'#788493',slate,slate)}
 for(let i=0;i<3;i++){let x=controls[i];line(ring(x,0,6.1,16,16,2),'#708493',1,'#18222b',true)
 for(let j=0;j<3;j++)line([p(x-5+j,7,6),p(x-5+j,9+j,6),p(x-3+j,11+j,6),p(x+8,11+j,6)],'#627582',.75)}
 solid(plate(6),plate(10),edge,['#cce8ff42','#99bee817','#a7c7ed4f'],['#9babc23b','#75899e22','#c2d8ec44'])
 line(plate(9), '#b7c8de77',.8,null,true)
 for(let x of [-46,46])for(let y of [-12,12]){
 line(ring(x,y,10.2,3.6,3.6,1.8),silver,.9,'#171b22',true)
 for(let j of [-1,1])line([p(x-1,y-j*.7,10.25),p(x+1,y+j*.7,10.25)],edge,1)}

 if(ca<0)connector()
 for(let x of controls){
   ctx.shadowBlur=scale*2.2;ctx.shadowColor='#030408ee'
   line(ring(x+.7,1.2,10.05,18,18,x===37?9:2),null,1,'#070a0e9c',true)
   ctx.shadowBlur=0
 }
 for(let i of [0,1,2,3].sort((a,b)=>(controls[a]-controls[b])*sa)){
 let x=controls[i],active=i===3?selected>=3:selected===i,on=allLit||(i===3?lit>=3:lit===i),col=active||on?mint:silver
 if(i<3){
 const z=lit===i? -2:0,k=(h,a,r=1.5)=>ring(x,1,h,a,a,r)
 solid(k(10,15),k(11,15),edge,slate,slate)
 solid(k(11,14),k(16,12),edge,slate,['#303741','#272d34'])
 const ledColor=rgbHex(paint[i].slice(0,3)),strength=paint[i][3]
 const led=p(x,-13,10.4)
 ctx.save();ctx.globalAlpha=Math.min(1,strength)
 glow(led,scale*9,ledColor)
 line([p(x-1.6,-13,10.4),p(x+1.6,-13,10.4)],ledColor,3.8)
 ctx.restore()
 let bot=k(15+z,18.3,1),top=k(23+z,13.4,1.8)
 const level=Math.min(1,Math.max(0,(strength-.085)/.915))
 const shade=(base,amount)=>rgbHex(base.map((v,j)=>v+(paint[i][j]-v)*level*amount))
 const face=solid(bot,top,shade([225,232,241],.95),active||on?[shade([55,61,72],.18),shade([20,24,29],.1),shade([55,62,72],.22)]:['#464e5a','#222830','#373e48'],[shade([66,75,89],.31),shade([40,46,55],.15)],1.15+level*.55)
 hits.push([i,face])

 // Shade only the visible side facets of each tapered cap.
 for(let j=0;j<4;j++){
    const t=j*Math.PI/2,front=Math.sin(t+yaw)
    if(front<0.03)continue
    const a=13*j,b=(a+51)%52
    line([bot[a],bot[b],top[b],top[a]],null,1,j%2?'#ffffff0d':'#00000038',true)
    if(front>.35)line([bot[a],top[a]],shade([184,197,211],.8)+'78',.8)
 }
 // Light spill at the upper rim stays visible when the cap hides the diode.
 const rim=p(x,-5.7,23+z)
 ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,strength)*.78
 if(rim[1]<led[1]+scale*3){
   glow(rim,scale*7,ledColor)
   line([p(x-1.6,-5.7,23+z),p(x+1.6,-5.7,23+z)],ledColor,3)
 }
 ctx.restore()
 const dir=[Math.PI,Math.PI/2,0][i],arrow=(a,b)=>p(x+a*Math.cos(dir)-b*Math.sin(dir),1+a*Math.sin(dir)+b*Math.cos(dir),23.1+z)
 line([arrow(-3.1,0),arrow(3.1,0)],col,2.2);line([arrow(.6,-2.4),arrow(3.1,0),arrow(.6,2.4)],col,2.2)
 }else{
 const circle=(z,r=10)=>ring(x,0,z,r*2,r*2,r),polar=(z,t,r=10)=>p(x+r*Math.cos(t),r*Math.sin(t),z)
 let z=lit===4?25:27
 solid(circle(10,8),circle(12,8),edge,slate,slate)
 let face=solid(circle(11),circle(z),col,['#181d23','#464f59','#12151a','#383e47'],slate,1.2)
 for(let n=0;n<40;n++){let t=n*Math.PI/20+spin;if(Math.sin(t+yaw)>0)line([polar(13,t),polar(z-1.6,t)],'#c3d2e578',.85)}

 line(circle(z),col,1.3,grad(circle(z),['#454c56','#171c23','#323b43']),true)
 line(circle(z,9.3),'#828d9d',.7,null,true)
 line([polar(z,spin,5.4),polar(z,spin,9.8)],col,2.7);hits.push([4,face])
 }}
 if(!flightFrame)$('zoom').textContent=Math.round(zoom*100)+'%'
}
function pick(e){let b=canvas.getBoundingClientRect();return hits.slice().reverse().find(([i,path])=>ctx.isPointInPath(path,(e.clientX-b.left)*devicePixelRatio,(e.clientY-b.top)*devicePixelRatio))?.[0]}
canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,tilt];canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{canvas.style.cursor=drag?'grabbing':pick(e)!=null?'pointer':'grab';if(drag){yaw=drag[2]-(e.clientX-drag[0])*.008;tilt=Math.min(Math.PI/2,Math.max(.15,drag[3]+(e.clientY-drag[1])*.009));draw()}}
canvas.onpointerup=e=>{if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){let i=pick(e);if(i!=null)choose(i)}drag=null}
canvas.onpointercancel=()=>drag=null
function magnify(d){zoom=Math.min(1.6,Math.max(.6,zoom+d));draw()}
canvas.onwheel=e=>{e.preventDefault();if(pick(e)===4){choose(e.deltaY<0?5:3);spin+=e.deltaY<0?.3:-.3;draw()}else magnify(-Math.sign(e.deltaY)*.1)}
$('minus').onclick=()=>magnify(-.1);$('plus').onclick=()=>magnify(.1)
$('top').onclick=()=>{yaw=0;tilt=Math.PI/2;draw()};$('reset').onclick=()=>{yaw=.24;tilt=.8;zoom=1;draw()}
new ResizeObserver(draw).observe(canvas)
let timer
function flash(i){clearTimeout(timer);lit=i;allLit=i===-2;if(i===3||i===5)spin+=i===3?-.38:.38;draw();animateLights();timer=setTimeout(()=>{lit=-1;allLit=false;draw();animateLights()},300)}
