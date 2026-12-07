import {useEffect,useRef} from 'react'
import {geometry} from '../core/lp'
import type {LP} from '../core/models'

const tickLabel=(value:number)=>value!==0&&(Math.abs(value)>=1e6||Math.abs(value)<1e-3)
 ?value.toExponential(2)
 :Number(value.toPrecision(4)).toString()
const colors=['#7953df','#35a38b','#d97855','#6983d5','#a976bd']
export function Plot({model,point,hero=false}:{model:LP;point?:number[];hero?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const canvas=ref.current
  if(!canvas)return
  function draw(){
   const target=ref.current
   if(!target)return
   const rect=target.getBoundingClientRect()
   const w=rect.width,h=rect.height
   if(w<10||h<10)return
   const pixel=window.devicePixelRatio||1
   target.width=w*pixel;target.height=h*pixel
   const c=target.getContext('2d')
   if(!c)return
   c.scale(pixel,pixel)
   const styles=getComputedStyle(target)
   const ink=styles.getPropertyValue('--plot-ink').trim()||'#675b85'
   const grid=styles.getPropertyValue('--plot-grid').trim()||'#e8e0f6'
   const {vertices}=geometry(model)
   const nice=(v:number)=>{const power=10**Math.floor(Math.log10(v||1));return Math.max(power,Math.ceil(v/power)*power)}
   const xr=Math.max(...vertices.map(v=>v[0]),point?.[0]??0,0)
   const yr=Math.max(...vertices.map(v=>v[1]),point?.[1]??0,0)
   const rangeX=hero?30:nice((xr||10)*1.12)
   const rangeY=hero?40:nice((yr||10)*1.12)
   const left=hero?32:48,right=hero?14:19,top=hero?13:15,bottom=hero?29:45
   const pw=w-left-right,ph=h-top-bottom
   if(pw<=0||ph<=0)return
   const x=(v:number)=>left+v/rangeX*pw,y=(v:number)=>top+ph-v/rangeY*ph
   const line=(x1:number,y1:number,x2:number,y2:number)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
   c.font='10px Inter Variable, sans-serif'
   c.strokeStyle=grid;c.fillStyle=ink
   c.textAlign='center'
   for(let i=0;i<=6;i++){
    const at=x(rangeX*i/6)
    line(at,top,at,top+ph)
    c.fillText(tickLabel(rangeX*i/6),at,h-bottom+15)
   }
   c.textAlign='right'
   for(let j=0;j<=4;j++){
    const at=y(rangeY*j/4)
    line(left,at,w-right,at)
    if(j)c.fillText(tickLabel(rangeY*j/4),left-7,at+3)
   }
   const clip=(a:number,b:number,d:number,poly:number[][])=>{
    const out:number[][]=[]
    poly.forEach((p,i)=>{
     const q=poly[(i+1)%poly.length],u=a*p[0]+b*p[1]-d,v=a*q[0]+b*q[1]-d
     if(u<=0)out.push(p)
     if((u<0&&v>0)||(u>0&&v<0)){const t=u/(u-v);out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])}
    })
    return out
   }
   let poly=[[0,0],[rangeX,0],[rangeX,rangeY],[0,rangeY]]
   model.rows.forEach(({a,b,op})=>{
    if(op!=='>=')poly=clip(a[0],a[1],b,poly)
    if(op!=='<=')poly=clip(-a[0],-a[1],-b,poly)
   })
   c.save();c.beginPath();c.rect(left,top,pw,ph);c.clip()
   if(poly.length){
    c.fillStyle='rgba(129,85,225,0.22)'
    c.beginPath();poly.forEach(([a,b],i)=>i?c.lineTo(x(a),y(b)):c.moveTo(x(a),y(b)));c.closePath();c.fill()
   }
   const boundary=(a:number,b:number,d:number,color:string)=>{
    c.strokeStyle=color;c.lineWidth=1.7
    if(Math.abs(b)>0)line(x(0),y(d/b),x(rangeX),y((d-a*rangeX)/b))
    else if(Math.abs(a)>0)line(x(d/a),y(0),x(d/a),y(rangeY))
   }
   model.rows.forEach(({a,b},i)=>boundary(a[0],a[1],b,colors[i%colors.length]))
   if(point){
    if(!hero){c.setLineDash([5,4]);boundary(model.objective[0],model.objective[1],model.objective[0]*point[0]+model.objective[1]*point[1],ink);c.setLineDash([])}
    c.beginPath();c.fillStyle='#7953df';c.arc(x(point[0]),y(point[1]),5,0,Math.PI*2);c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke()
   }
   c.restore()
   c.strokeStyle=ink;c.lineWidth=1;line(left,top,left,top+ph);line(left,top+ph,w-right,top+ph)
   if(!hero){c.fillStyle=ink;c.textAlign='center';c.fillText(model.variables[0],left+pw/2,h-6);c.save();c.translate(12,top+ph/2);c.rotate(-Math.PI/2);c.fillText(model.variables[1],0,0);c.restore()}
  }
  const observer=new ResizeObserver(draw)
  const theme=new MutationObserver(draw)
  observer.observe(canvas);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
  draw()
  return ()=>{observer.disconnect();theme.disconnect()}
 },[model,point,hero])
 return <figure className={hero?'hero-plot':'plot'}>
  {hero&&<div className="plot-mini-title"><span className="plot-dot"/> Product mix <span className="plot-tag">LP EXAMPLE</span></div>}
  <canvas ref={ref} role="img" aria-label={`Feasible region for ${model.variables.join(' and ')}${point?' with optimum at '+point.join(', '):''}`}/>
  <figcaption>{hero?<><span><i className="legend-fill"/> Feasible region</span><span><i className="legend-point"/> Optimal solution</span></>:<><span><i className="legend-fill"/> Feasible region</span>{point&&<span><i className="legend-point"/> Optimal point and dashed objective line</span>}{model.rows.slice(0,8).map((r,i)=><span key={i}><i style={{background:colors[i%colors.length]}}/>{r.label}</span>)}</>}</figcaption>
 </figure>
}
