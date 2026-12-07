import {useState} from 'react'
import type {PointerEvent} from 'react'
import {networkLimits} from '../core/models'
import type {Method,Network,NetworkEdge,NetworkFrame,NetworkNode,NetworkReport} from '../core/models'
import {newNetworkEdge,newNetworkNode} from '../core/networkExamples'

const readable=(node:NetworkNode)=>node.id+' · '+node.label
const coordinate=(value:number)=>Math.min(1000,Math.max(0,Math.round(value)))

function arrange(model:Network){
 const adjacency=new Map(model.nodes.map(node=>[node.id,[] as string[]]))
 for(const edge of model.edges){
  adjacency.get(edge.from)?.push(edge.to)
  if(!model.directed)adjacency.get(edge.to)?.push(edge.from)
 }
 const layers:string[][]=[]
 const seen=new Set<string>()
 for(const start of [model.source,...model.nodes.map(node=>node.id)]){
  if(seen.has(start))continue
  let next=[start]
  seen.add(start)
  for(let level=0;next.length;level++){
   const current=next
   next=[]
   const layer=layers[level]??=[]
   layer.push(...current)
   for(const id of current)for(const to of adjacency.get(id)??[])if(!seen.has(to)){
    seen.add(to);next.push(to)
   }
  }
 }
 if(layers.length>10||layers.some(layer=>layer.length>7)){
  const columns=Math.ceil(Math.sqrt(model.nodes.length)),rows=Math.ceil(model.nodes.length/columns)
  return model.nodes.map((node,i)=>({...node,x:Math.round(80+840*(i%columns+.5)/columns),y:Math.round(70+860*(Math.floor(i/columns)+.5)/rows)}))
 }
 const positions=new Map(layers.flatMap((layer,i)=>layer.map((id,j)=>[
  id,{x:Math.round(layers.length===1?500:100+800*i/(layers.length-1)),y:Math.round(70+860*(j+.5)/layer.length)}
 ] as const)))
 return model.nodes.map(node=>({...node,...positions.get(node.id)}))
}

function availableId(prefix:string,values:{id:string}[]){
 const used=new Set(values.map(value=>value.id))
 let index=1
 while(used.has(prefix+index))index++
 return prefix+index
}

const fieldNumber=(value:number)=>Number.isFinite(value)?value:''
export function networkUnit(model:Network,method:Method|undefined){
 return method==='max-flow'?model.flowUnit:method==='min-cost-flow'?model.costUnit:model.unit
}

export function NetworkEditor({model,method,onChange}:{model:Network;method:Method;onChange:(model:Network)=>void}){
 const [connecting,setConnecting]=useState(false)
 const [from,setFrom]=useState<string>()
 const [selected,setSelected]=useState('')
 const nodeEdit=(id:string,patch:Partial<NetworkNode>)=>onChange({...model,nodes:model.nodes.map(n=>n.id===id?{...n,...patch}:n)})
 const edgeEdit=(id:string,patch:Partial<NetworkEdge>)=>onChange({...model,edges:model.edges.map(e=>e.id===id?{...e,...patch}:e)})
 const addEdge=(start=model.source,end=model.target)=>{
  if(model.edges.length>=networkLimits.edges)return
  onChange({...model,edges:[...model.edges,newNetworkEdge(availableId('E',model.edges),start,end)]})
 }
 function deleteNode(id:string){
  if(model.nodes.length===1)return
  const nodes=model.nodes.filter(n=>n.id!==id)
  onChange({...model,nodes,edges:model.edges.filter(e=>e.from!==id&&e.to!==id),
   source:model.source===id?nodes[0].id:model.source,target:model.target===id?nodes.at(-1)!.id:model.target})
  if(id===from)setFrom(undefined)
  if(id===selected)setSelected('')
 }
 function chooseNode(id:string){
  setSelected(id)
  if(!connecting)return
  if(from&&model.nodes.some(node=>node.id===from)){addEdge(from,id);setFrom(undefined);setConnecting(false)}
  else setFrom(id)
 }
 const options=model.nodes.map(node=><option key={node.id} value={node.id}>{readable(node)}</option>)
 const numberField=(id:string,label:string,value:number,update:(value:number)=>void,position=false,positive=false)=><input
  aria-label={id+' '+label} type="number" required min={position||positive?0:-10000} max={position?1000:10000}
  step={position?1:'.001'} value={fieldNumber(value)} onChange={e=>update(e.target.valueAsNumber)}/>
 return <div className="network-editor">
  <div className="form-row">
   <label>Graph direction<select value={model.directed?'directed':'undirected'} onChange={e=>onChange({...model,directed:e.target.value==='directed'})}><option value="directed">Directed</option><option value="undirected">Undirected</option></select></label>
   <label>Source node<select value={model.source} onChange={e=>onChange({...model,source:e.target.value})}>{options}</select></label>
   <label>Destination node<select value={model.target} onChange={e=>onChange({...model,target:e.target.value})}>{options}</select></label>
  </div>
  <div className="form-row">
   {([['unit','Weight unit'],['flowUnit','Flow unit'],['costUnit','Cost unit']] as const).map(([field,label])=><label key={field}>{label}<input maxLength={40} value={model[field]} onChange={e=>onChange({...model,[field]:e.target.value})}/></label>)}
  </div>
  <div className="table-head"><h3>Graph editor</h3><div className="actions">
   <button type="button" className="button small" onClick={()=>onChange({...model,nodes:arrange(model)})}>Auto-arrange graph</button>
   <button type="button" className="button small" aria-pressed={connecting} disabled={model.edges.length>=networkLimits.edges} onClick={()=>{setConnecting(!connecting);setFrom(undefined)}}>Connect nodes</button>
  </div></div>
  {connecting&&<p className="callout" role="status">{from?'Choose the destination for '+from+'.':'Choose the first node for the edge.'}</p>}
  <NetworkCanvas model={model} method={method} selected={selected} onSelect={chooseNode}
   onMove={connecting?undefined:(id,x,y)=>nodeEdit(id,{x,y})}/>
  <div className="table-head"><h3>Nodes</h3><button type="button" className="button small" disabled={model.nodes.length>=networkLimits.nodes}
   onClick={()=>{const id=availableId('N',model.nodes);const nodes=[...model.nodes,newNetworkNode(id,500,200+(model.nodes.length%5)*130)];onChange({...model,nodes,target:model.nodes.length===1?id:model.target})}}>Add node</button></div>
  <div className="table-scroll network-inputs" role="region" tabIndex={0} aria-label="Network nodes table">
   <table><thead><tr>{['ID','Node name','Net supply','X','Y','Actions'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
   <tbody>{model.nodes.map(node=><tr key={node.id}><th scope="row">{node.id}</th>
    <td><input aria-label={node.id+' node name'} value={node.label} required maxLength={80} onChange={e=>nodeEdit(node.id,{label:e.target.value})}/></td>
    <td>{numberField(node.id,'net supply',node.balance,value=>nodeEdit(node.id,{balance:value}))}</td>
    <td>{numberField(node.id,'x position',node.x,value=>nodeEdit(node.id,{x:value}),true)}</td>
    <td>{numberField(node.id,'y position',node.y,value=>nodeEdit(node.id,{y:value}),true)}</td>
    <td><button type="button" className="button small" aria-label={'Remove node '+node.id} disabled={model.nodes.length===1} onClick={()=>deleteNode(node.id)}>Remove</button></td>
   </tr>)}</tbody></table>
  </div>
  <p className="subtle">Use positive net supply for shipping nodes and negative values for demand. Move nodes through X and Y or drag them on the graph.</p>
  <div className="table-head"><h3>Edges</h3><button type="button" className="button small" disabled={model.edges.length>=networkLimits.edges} onClick={()=>addEdge()}>Add edge</button></div>
  <div className="table-scroll network-inputs" role="region" tabIndex={0} aria-label="Network edges table">
   <table><thead><tr>{['ID','From','To','Weight','Capacity','Cost per unit','Actions'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
   <tbody>{model.edges.map(edge=><tr key={edge.id}><th scope="row">{edge.id}</th>
    <td><select aria-label={edge.id+' from node'} value={edge.from} onChange={e=>edgeEdit(edge.id,{from:e.target.value})}>{options}</select></td>
    <td><select aria-label={edge.id+' to node'} value={edge.to} onChange={e=>edgeEdit(edge.id,{to:e.target.value})}>{options}</select></td>
    <td>{numberField(edge.id,'weight',edge.weight,value=>edgeEdit(edge.id,{weight:value}))}</td>
    <td>{numberField(edge.id,'capacity',edge.capacity,value=>edgeEdit(edge.id,{capacity:value}),false,true)}</td>
    <td>{numberField(edge.id,'cost per unit',edge.cost,value=>edgeEdit(edge.id,{cost:value}))}</td>
    <td><button type="button" className="button small" aria-label={'Remove edge '+edge.id} onClick={()=>onChange({...model,edges:model.edges.filter(e=>e.id!==edge.id)})}>Remove</button></td>
   </tr>)}</tbody></table>
  </div>
  {!model.edges.length&&<p className="subtle">Use Add edge or Connect nodes to add a link.</p>}
 </div>
}

type GraphProps={model:Network;ariaLabel?:string;method:Method|undefined;frame?:NetworkFrame;flow?:number[];selected?:string;onSelect?:(id:string)=>void;onMove?:(id:string,x:number,y:number)=>void}
const graphPoint=(x:number,y:number)=>({x:40+coordinate(Number.isFinite(x)?x:500)*.92,y:42+coordinate(Number.isFinite(y)?y:500)*.416})

export function NetworkCanvas({model,ariaLabel,method,frame,flow,selected,onSelect,onMove}:GraphProps){
 const [drag,setDrag]=useState<{id:string;x:number;y:number;originX:number;originY:number}>()
 const location=new Map(model.nodes.map(node=>[node.id,graphPoint(node.id===drag?.id?drag.x:node.x,node.id===drag?.id?drag.y:node.y)]))
 const lanes=new Map<string,string[]>()
 for(const edge of model.edges){
  const key=[edge.from,edge.to].sort().join(':')
  const list=lanes.get(key)??[]
  list.push(edge.id)
  lanes.set(key,list)
 }
 function cursor(e:PointerEvent<SVGGElement>){
  const bounds=e.currentTarget.ownerSVGElement!.getBoundingClientRect()
  return {x:coordinate(((e.clientX-bounds.left)/bounds.width*1000-40)/.92),
   y:coordinate(((e.clientY-bounds.top)/bounds.height*500-42)/.416)}
 }
 const edgePaths=model.edges.map((edge,i)=>{
  const from=location.get(edge.from),to=location.get(edge.to)
  if(!from||!to)return null
  const peers=lanes.get([edge.from,edge.to].sort().join(':'))!, slot=peers.indexOf(edge.id)
  const gap=(slot-(peers.length-1)/2)*(edge.from<edge.to?1:-1)*30
  const dist=Math.hypot(to.x-from.x,to.y-from.y)
  const dx=(to.x-from.x)/(dist||1),dy=(to.y-from.y)/(dist||1)
  const midpoint={x:(from.x+to.x)/2-dy*gap,y:(from.y+to.y)/2+dx*gap}
  const radius=29+slot*10
  const path=dist===0?
   `M ${from.x-12},${from.y-13} C ${from.x-radius},${from.y-radius-24} ${from.x+radius},${from.y-radius-24} ${from.x+12},${from.y-13}`:
   `M ${from.x+20*dx},${from.y+20*dy} Q ${midpoint.x},${midpoint.y} ${to.x-23*dx},${to.y-23*dy}`
  const active=frame?.activeEdges?.includes(edge.id), chosen=frame?.selectedEdges?.includes(edge.id), rejected=frame?.rejectedEdges?.includes(edge.id)
  const value=flow?flow[i]+'/'+edge.capacity:method==='min-cost-flow'?edge.capacity+' @ '+edge.cost:method==='max-flow'?edge.capacity:edge.weight
  return <g key={edge.id} className={['network-link',active?'active':'',chosen?'chosen':'',rejected?'rejected':''].join(' ')}>
   <path d={path} markerEnd={model.directed?'url(#network-arrow)':undefined}/>
   <text x={dist===0?from.x:(midpoint.x+(from.x+to.x)/2)/2} y={dist===0?from.y-radius-8:(midpoint.y+(from.y+to.y)/2)/2-7}>{edge.id} · {value}</text>
  </g>
 })
 return <div className="table-scroll network-scroll" tabIndex={0} role="region" aria-label={ariaLabel??"Network graph"}>
  <svg className="network-canvas" viewBox="0 0 1000 500" aria-label={model.directed?'Directed network diagram':'Undirected network diagram'} role="group">
   <defs><marker id="network-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
   {edgePaths}
   {model.nodes.map(node=>{
    const p=location.get(node.id)!
    const active=selected===node.id||frame?.activeNodes?.includes(node.id)
    const visited=frame?.visited?.includes(node.id)
    const visibleLabel=node.label.length<=20?node.label:node.label.slice(0,18)+'…'
    const accessibleLabel='Graph node '+node.id+' '+visibleLabel+(visibleLabel===node.label?'':' · '+node.label)
    return <g key={node.id} className={['network-node',active?'active':'',visited?'visited':'',onSelect?'interactive':''].join(' ')}
     transform={`translate(${p.x} ${p.y})`} role={onSelect?'button':undefined} tabIndex={onSelect?0:undefined}
     aria-pressed={onSelect?active??false:undefined} aria-label={onSelect?accessibleLabel:undefined}
     onKeyDown={onSelect?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(node.id)}}:undefined}
     onPointerDown={onSelect?e=>{
      if(e.button!==0)return
      const {x,y}=cursor(e)
      e.currentTarget.setPointerCapture(e.pointerId)
      setDrag({id:node.id,x:node.x,y:node.y,originX:x,originY:y})
     }:undefined}
     onPointerMove={onMove&&drag?.id===node.id?e=>{
      const {x,y}=cursor(e)
      setDrag({...drag,x:coordinate(node.x+x-drag.originX),y:coordinate(node.y+y-drag.originY)})
     }:undefined}
     onPointerUp={onSelect?e=>{
      if(drag?.id!==node.id)return
      const {x,y}=cursor(e)
      if(onMove&&Math.abs(x-drag.originX)+Math.abs(y-drag.originY)>4)onMove(node.id,coordinate(node.x+x-drag.originX),coordinate(node.y+y-drag.originY))
      else onSelect(node.id)
      setDrag(undefined)
     }:undefined}
     onPointerCancel={()=>setDrag(undefined)}>
     {!onSelect&&<title>{readable(node)}</title>}<circle r="19"/>
     <text y="5">{node.id}{' '}<tspan className="network-node-label" x="0" y="36">{visibleLabel}</tspan></text>
    </g>
   })}
  </svg>
 </div>
}

type ReportProps={model:Network;report:NetworkReport;method:Method|undefined;fmt:(value:number)=>string}
export function NetworkSummary({model,report,method,fmt}:ReportProps){
 return <>
  {report.path&&<p><b>Route</b> <span>{report.path.join(' → ')}</span></p>}
  {Boolean(report.affected?.length)&&<p>Negative-cycle influence from the source reaches {report.affected?.join(', ')}. Distances marked −∞ have no finite lower bound.</p>}
  {report.components&&<p><b>{report.components.length===1?'Spanning tree':'Spanning forest'}</b> · {report.components.length} {report.components.length===1?'component':'components'} · {report.components.map(group=>group.join(', ')).join(' / ')}</p>}
  {report.selectedEdges.length>0&&<p><b>Selected edges</b> {report.selectedEdges.join(', ')}</p>}
  {report.cut&&<p><b>Minimum cut</b> · {fmt(report.cut.capacity)} {model.flowUnit} · Source side {report.cut.sourceSide.join(', ')} · Crossing edges {report.cut.edges.join(', ')||'none'}</p>}
  {report.distances&&<NetworkTable label="Source distances" headers={['Node','Distance']} rows={model.nodes.map((node,i)=>[readable(node),fmt(report.distances![i])])}/>}
  {report.flow&&<NetworkTable label="Edge flows" headers={['Edge','From → to','Flow','Capacity','Unused capacity','Cost per unit']}
   rows={model.edges.map((edge,i)=>[edge.id,edge.from+' → '+edge.to,fmt(report.flow![i]),fmt(edge.capacity),fmt(edge.capacity-report.flow![i]),fmt(edge.cost)])}/>}
  {report.balances&&<NetworkTable label="Flow conservation" headers={['Node','Net outflow','Required net outflow']} rows={model.nodes.map((node,i)=>[
   readable(node),fmt(report.balances![i]),fmt(method==='min-cost-flow'?node.balance:node.id===model.source?report.volume??0:node.id===model.target?-(report.volume??0):0)
  ])}/>}
 </>
}

function NetworkTable({label,headers,rows}:{label:string;headers:string[];rows:string[][]}){
 return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}><table>
  <caption className="sr-only">{label}</caption>
  <thead><tr>{headers.map(header=><th scope="col" key={header}>{header}</th>)}</tr></thead>
  <tbody>{rows.map(([name,...row],i)=><tr key={i}><th scope="row">{name}</th>{row.map((value,j)=><td key={j}>{value}</td>)}</tr>)}</tbody>
 </table></div>
}

export function NetworkTrace({model,method,frame,fmt}:{model:Network;method:Method|undefined;frame:NetworkFrame;fmt:(value:number)=>string}){
 const residual=frame.residual
 const originalIds=new Set(model.nodes.map(node=>node.id))
 const virtualIds=new Set(residual?.flatMap(edge=>[edge.from,edge.to]).filter(id=>!originalIds.has(id)))
 const residualModel=residual&&{...model,nodes:[...model.nodes,...[...virtualIds].map(id=>newNetworkNode(id,id==='Super source'?0:1000,500))],
  edges:residual.map(edge=>({...newNetworkEdge(edge.edge+(edge.reverse?' reverse':' forward'),edge.from,edge.to),cost:edge.cost,capacity:edge.remaining}))}
 const residualFrame=residualModel&&{...frame,selectedEdges:undefined,activeEdges:residualModel.edges.filter((edge,i)=>
  frame.activeEdges?.includes(residual[i].edge)&&frame.walk?.some((node,j)=>node===edge.from&&frame.walk?.[j+1]===edge.to)).map(edge=>edge.id)}
 return <div className="network-trace">
  <NetworkCanvas model={residualModel??model} method={method} frame={residualFrame??frame}/>
  {frame.activeNodes?.length?<p>Current nodes: {frame.activeNodes.join(', ')}</p>:null}
  {frame.activeEdges?.length?<p>Current edges: {frame.activeEdges.join(', ')}</p>:null}
  {frame.visited&&<p>Visited or reached: {frame.visited.join(', ')||'none'} · Remaining: {model.nodes.filter(node=>!frame.visited?.includes(node.id)).map(node=>node.id).join(', ')||'none'}</p>}
  {frame.selectedEdges?.length?<p>Selected edges: {frame.selectedEdges.join(', ')}</p>:null}
  {frame.rejectedEdges?.length?<p>Rejected edges: {frame.rejectedEdges.join(', ')}</p>:null}
  {frame.walk&&<p>Residual walk: {frame.walk.join(' → ')}</p>}
  {frame.residual&&<NetworkTable label="Residual network before update" headers={['Edge','Residual arc','Remaining capacity','Cost per unit','Direction']}
   rows={frame.residual.map(edge=>[edge.edge,edge.from+' → '+edge.to,fmt(edge.remaining),fmt(edge.cost),edge.reverse?'Reverse':'Forward'])}/>}
 </div>
}

export function NetworkDecision({report,method}:ReportProps){
 if(report.mode==='path')return <p>Use the verified route {report.path?.join(' → ')} for the selected source and destination. Check travel restrictions and whether the modeled weights still apply.</p>
 if(report.mode==='forest')return <p>Build the selected links {report.selectedEdges.join(', ')||'where needed'} within each connected component. {report.components!.length>1?'Connections between components require additional candidate links.':'Consider reliability separately when deciding whether to add redundant links.'}</p>
 if(method==='max-flow')return <p>Review the minimum-cut edges {report.cut?.edges.join(', ')||'between disconnected areas'} when increasing capacity. Improving one cut may expose another bottleneck.</p>
 return <p>Use the edge-flow table to assign shipments. The verified plan meets the stated balances, subject to fixed capacities and per-unit costs. Negative-cost circulation is included where allowed by the network.</p>
}
