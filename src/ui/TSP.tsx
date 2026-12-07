import {useState} from 'react'
import type {Method,Network,TSP,TSPReport} from '../core/models'
import {tspLimits} from '../core/models'
import {units} from '../core/networkGraph'
import {tspCosts} from '../core/tspCosts'
import {generateTSP,tspCity,tspLayout} from '../core/tspExamples'
import {NumberCell} from './Editor'
import {NetworkCanvas} from './Network'

function projection(model:TSP){
 const cities=model.cities.map(city=>({...city,x:Number.isFinite(city.x)?city.x:0,y:Number.isFinite(city.y)?city.y:0}))
 const xs=cities.map(city=>city.x),ys=cities.map(city=>city.y)
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys)
 const cx=(maxX+minX)/2,cy=(maxY+minY)/2,scale=Math.max(maxX-minX,(maxY-minY)*920/416,1)
 const xScale=800/scale,yScale=xScale*920/416
 return {
  nodes:cities.map(city=>({...city,balance:0,x:Math.round(500+(city.x-cx)*xScale),y:Math.round(500-(city.y-cy)*yScale)})),
  invert:(x:number,y:number)=>({x:Math.round(Math.min(10000,Math.max(-10000,cx+(x-500)/xScale))*1000)/1000,
   y:Math.round(Math.min(10000,Math.max(-10000,cy-(y-500)/yScale))*1000)/1000})
 }
}

export function TSPDiagram({model,route,onMove}:{model:TSP;route?:string[];onMove?:(id:string,x:number,y:number)=>void}){
 const [selected,setSelected]=useState('')
 const {nodes,invert}=projection(model)
 const costs=tspCosts(model)
 const indices=new Map(model.cities.map((city,i)=>[city.id,i]))
 const edges=route?route.slice(1).map((to,i)=>({
  id:'Leg '+(i+1),from:route[i],to,weight:units(costs[indices.get(route[i])!][indices.get(to)!]),capacity:0,cost:0
 })):[]
 const graph:Network={kind:'network',name:model.name,unit:model.unit,flowUnit:'',costUnit:'',source:model.start,target:model.start,directed:true,nodes,edges}
 const city=model.cities.find(c=>c.id===selected)
 return <div className="network-trace">
  <NetworkCanvas model={graph} method={undefined} selected={selected} onSelect={setSelected} ariaLabel="Tour diagram"
   frame={{selectedEdges:edges.map(edge=>edge.id),activeNodes:route}}
   onMove={onMove?(id,x,y)=>{const point=invert(x,y);onMove(id,point.x,point.y)}:undefined}/>
  {city&&<p className="callout" aria-live="polite">{city.id} · {city.label}{model.mode==='euclidean'?' · ('+city.x+', '+city.y+')':''}</p>}
 </div>
}

export function TSPEditor({model,onChange}:{model:TSP;onChange:(model:TSP)=>void}){
 const [seed,setSeed]=useState(42)
 const [selected,setSelected]=useState(0)
 const replace=(index:number,update:Partial<TSP['cities'][number]>)=>onChange({...model,cities:model.cities.map((city,i)=>i===index?{...city,...update}:city)})
 function setCost(i:number,j:number,cost:number|null){
  const costs=model.costs.map(row=>[...row])
  costs[i][j]=cost
  if(model.mode!=='asymmetric')costs[j][i]=cost
  onChange({...model,costs})
 }
 function changeMode(mode:TSP['mode']){
  const costs=model.costs.map(row=>[...row])
  if(mode!=='asymmetric')for(let i=0;i<costs.length;i++)for(let j=i+1;j<costs.length;j++)costs[j][i]=costs[i][j]
  onChange({...model,mode,costs})
 }
 function add(){
  const ids=new Set(model.cities.map(c=>c.id))
  let i=1
  while(ids.has('C'+i))i++
  const id='C'+i,point=tspLayout(model.cities.length+1).at(-1)!
  onChange({...model,cities:[...model.cities,tspCity(id,point.x,point.y)],costs:[...model.costs.map(row=>[...row,1]),[...model.cities.map(()=>1),0]]})
 }
 function remove(index:number){
  const cities=model.cities.filter((_,i)=>index!==i)
  const start=model.start===model.cities[index].id?cities[0].id:model.start
  setSelected(Math.min(selected,cities.length-1))
  onChange({...model,cities,start,costs:model.costs.filter((_,i)=>i!==index).map(row=>row.filter((_,i)=>i!==index))})
 }
 const calculated=model.mode==='euclidean'?tspCosts(model):undefined
 return <div className="network-editor">
  <div className="form-row">
   <label>Tour input mode<select value={model.mode} onChange={e=>changeMode(e.target.value as TSP['mode'])}>
    <option value="symmetric">Symmetric matrix</option><option value="asymmetric">Asymmetric matrix</option><option value="euclidean">Euclidean coordinates</option>
   </select></label>
   <label>Starting city<select value={model.start} onChange={e=>onChange({...model,start:e.target.value})}>
    {model.cities.map(city=><option key={city.id} value={city.id}>{city.id} · {city.label}</option>)}
   </select></label>
   <label>Cost or distance unit<input maxLength={40} value={model.unit} onChange={e=>onChange({...model,unit:e.target.value})}/></label>
  </div>
  <p className="subtle">{model.mode==='euclidean'?'Per-leg Euclidean distances are rounded to .001. Use the route controls to prohibit a pair.':
   'Enter a signed cost or X for a prohibited leg. Symmetric and Euclidean modes mirror the upper triangle when selected.'}</p>
  <div className="table-head"><h3>City layout</h3>
   <button className="button small" type="button" onClick={()=>onChange({...model,cities:model.cities.map((c,i)=>({...c,...tspLayout(model.cities.length)[i]}))})}>
    {model.mode==='euclidean'?'Set circular coordinates':'Arrange cities'}
   </button>
  </div>
  <TSPDiagram model={model} onMove={(id,x,y)=>replace(model.cities.findIndex(city=>city.id===id),{x,y})}/>
  <div className="table-head"><h3>Cities</h3><button className="button small" type="button" onClick={add} disabled={model.cities.length>=tspLimits.cities}>Add city</button></div>
  <div role="region" aria-label="Tour cities table" tabIndex={0} className="table-scroll network-inputs"><table>
   <thead><tr>{['ID','City name','X','Y','Actions'].map(name=><th scope="col" key={name}>{name}</th>)}</tr></thead>
   <tbody>{model.cities.map((city,i)=><tr key={city.id}><th scope="row">{city.id}</th>
    <td><input required maxLength={80} aria-label={city.id+' city name'} value={city.label} onChange={e=>replace(i,{label:e.target.value})}/></td>
    {(['x','y'] as const).map(key=><td key={key}><input type="number" required min={-10000} max={10000} step=".001" aria-label={city.id+' '+key+' coordinate'}
     value={Number.isFinite(city[key])?city[key]:''} onChange={e=>replace(i,{[key]:e.target.valueAsNumber})}/></td>)}
    <td><button type="button" className="button small" aria-label={'Remove city '+city.id} disabled={model.cities.length<=2} onClick={()=>remove(i)}>Remove</button></td>
   </tr>)}</tbody>
  </table></div>
  <h3>{calculated?'Calculated distances':'Cost matrix'}</h3>
  <div role="region" className="table-scroll network-inputs" tabIndex={0} aria-label="Tour cost matrix"><table>
   <thead><tr><th scope="col">From / to</th>{model.cities.map(city=><th key={city.id} scope="col">{city.id}</th>)}</tr></thead>
   <tbody>{model.costs.map((row,i)=><tr key={model.cities[i].id}><th scope="row">{model.cities[i].id}</th>{row.map((value,j)=><td key={model.cities[j].id}>
    {i===j?'—':calculated?(Number.isFinite(calculated[i][j])?units(calculated[i][j]):'X'):
     <NumberCell label={model.cities[i].id+' to '+model.cities[j].id+' cost'} value={value} allowX onChange={cost=>setCost(i,j,cost)}/>}
   </td>)}</tr>)}</tbody>
  </table></div>
  {calculated&&<div className="form-row">
   <label>Prohibited routes from<select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{model.cities.map((city,i)=><option key={city.id} value={i}>{city.id} · {city.label}</option>)}</select></label>
   <div>{model.cities.map((city,j)=>j===selected?null:<label key={city.id} className="schedule-checkbox"><input type="checkbox"
    checked={model.costs[selected]?.[j]===null} onChange={e=>setCost(selected,j,e.target.checked?null:0)}/> Block route to {city.id}</label>)}</div>
  </div>}
  <div className="form-row">
   <label>Example seed<input type="number" required min={0} max={4294967295} value={Number.isFinite(seed)?seed:''} onChange={e=>setSeed(e.target.valueAsNumber)}/></label>
   <button type="button" className="button small" disabled={!Number.isInteger(seed)||seed<0||seed>4294967295} onClick={()=>onChange(generateTSP(model,seed))}>Generate seeded example</button>
  </div>
 </div>
}

export function TSPSummary({report,fmt,unit}:{report:TSPReport;fmt:(value:number)=>string;unit:string}){
 return <>
  {report.route&&<p><b>Closed tour</b> <span>{report.route.join(' → ')}</span></p>}
  {report.lowerBound!==undefined&&<p>Certified lower bound {fmt(report.lowerBound)} {unit}{report.gap!==undefined?' · Absolute gap '+fmt(report.gap)+' '+unit:''}{report.relativeGap!==undefined?' · Relative gap '+fmt(report.relativeGap)+'%':''}</p>}
  {report.exactReference!==undefined&&<p>Independent exact comparison {fmt(report.exactReference)} {unit}</p>}
  {report.initial&&<p>Initial tour {report.initial.route.join(' → ')} · {fmt(report.initial.cost)} {unit}</p>}
  {report.segments&&<div className="table-scroll" role="region" tabIndex={0} aria-label="Tour segments"><table><thead>
   <tr>{['Leg','Departure','Arrival','Cost'].map(header=><th key={header} scope="col">{header}</th>)}</tr>
  </thead><tbody>{report.segments.map((segment,i)=><tr key={i}><th scope="row">{i+1}</th><td>{segment.from}</td><td>{segment.to}</td><td>{fmt(segment.cost)}</td></tr>)}</tbody></table></div>}
 </>
}

export function TSPVisualization({model,report,fmt}:{model:TSP;report:TSPReport;fmt:(value:number)=>string}){
 const [initial,setInitial]=useState(false)
 const history=report.history
 const min=Math.min(0,...history.map(point=>point.cost)),max=Math.max(0,...history.map(point=>point.cost))
 return <section className="bottom-panel network-report">
  <div className="section-head"><h2>Tour visualization</h2>
   {report.initial&&<button type="button" className="button small" aria-pressed={initial} onClick={()=>setInitial(!initial)}>Show initial tour</button>}
  </div>
  <p className="subtle">{model.mode==='euclidean'?'Coordinate layout. In the diagram equal coordinate distances use equal scales.':'Schematic layout. The shape of a link does not represent its matrix cost.'}</p>
  <TSPDiagram model={model} route={initial?report.initial?.route:report.route}/>
  <TSPSummary report={report} fmt={fmt} unit={model.unit}/>
  {history.length>1&&<div className="tsp-history" role="region" aria-label="Tour cost history" tabIndex={0}>
   <h3>Tour cost history</h3>
   {history.map((entry,i)=><div className="tsp-history-row" key={i}><span>{entry.label}</span>
    <meter aria-label={entry.label+' route cost'} min={min} max={max||1} value={entry.cost}/><b>{fmt(entry.cost)} {model.unit}</b>
   </div>)}
  </div>}
 </section>
}
