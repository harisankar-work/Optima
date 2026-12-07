import {useEffect,useRef} from 'react'

type Props={rows:string[];columns:string[];matrix:number[][]}
export function AllocationPlot({rows,columns,matrix}:Props){
 const ref=useRef<HTMLCanvasElement>(null)
 const figureHeight=Math.max(164,Math.max(rows.length,columns.length)*25+42)

 useEffect(()=>{
  const canvas=ref.current
  if(!canvas)return
  function draw(){
   const target=ref.current
   if(!target)return
   const {width}=target.getBoundingClientRect()
   if(width<50)return
   const ratio=window.devicePixelRatio||1
   target.width=width*ratio
   target.height=figureHeight*ratio
   const c=target.getContext('2d')
   if(!c)return
   c.scale(ratio,ratio)
   const theme=getComputedStyle(target)
   const ink=theme.getPropertyValue('--muted').trim()
   const source=theme.getPropertyValue('--purple-text').trim()
   const destination=theme.getPropertyValue('--teal').trim()
   const labelWidth=Math.min(164,width*.29)
   const left=labelWidth+12,right=width-labelWidth-12
   const y=(i:number,count:number)=>34+(i+0.5)*(figureHeight-48)/count
   const max=Math.max(1,...matrix.flat())
   matrix.forEach((row,i)=>row.forEach((v,j)=>{
    if(v<=0)return
    const a=y(i,rows.length),b=y(j,columns.length),middle=(left+right)/2
    c.beginPath()
    c.moveTo(left,a)
    c.bezierCurveTo(middle,a,middle,b,right,b)
    c.strokeStyle=source
    c.lineWidth=1+Math.sqrt(v/max)*7
    c.globalAlpha=.31
    c.stroke()
   }))
   c.globalAlpha=1
   c.font='600 11px Inter Variable, sans-serif'
   c.fillStyle=ink
   c.fillText('Sources',6,17)
   c.textAlign='right'
   c.fillText('Destinations',width-6,17)
   c.font='11px Inter Variable, sans-serif'
   const nodes=(names:string[],side:number,color:string,rightSide:boolean)=>{
    c.textAlign=rightSide?'left':'right'
    names.forEach((name,i)=>{
     const at=y(i,names.length)
     c.fillStyle=color;c.beginPath();c.arc(side,at,3.3,0,Math.PI*2);c.fill()
     c.fillStyle=ink
     let label=name
     while(label.length>2&&c.measureText(label).width>labelWidth-5)label=label.slice(0,-2)+'…'
     c.fillText(label,side+(rightSide?8:-8),at+4)
    })
   }
   nodes(rows,left,source,false)
   nodes(columns,right,destination,true)
  }
  const resize=new ResizeObserver(draw)
  const theme=new MutationObserver(draw)
  resize.observe(canvas)
  theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
  draw()
  return ()=>{resize.disconnect();theme.disconnect()}
 },[rows,columns,matrix,figureHeight])

 return <figure className="allocation-plot"><canvas ref={ref} style={{height:figureHeight}} role="img" aria-label="Transportation network. Link width increases with shipment volume. The table below lists exact allocations."/><figcaption>Link width represents shipment volume. Exact quantities are listed below.</figcaption></figure>
}
