import {useEffect,useRef,useState} from 'react'
import {Plus,Trash2} from 'lucide-react'
import type {LP,OptimizationModel as Model} from '../core/models'

export function NumberCell({label,value,onChange,allowX=false,isNonnegative=false}:{label:string;value:number|null;onChange:(v:number|null)=>void;allowX?:boolean;isNonnegative?:boolean}){
 const [draft,setDraft]=useState(value===null?'X':String(value))
 const focused=useRef(false)
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  if(!focused.current){
   input.current?.setCustomValidity('')
   setDraft(value===null?'X':String(value))
  }
 },[value])
 function parse(raw:string){
  const text=raw.trim()
  if(allowX&&text.toUpperCase()==='X')return null
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:\s*\/\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)?$/i.test(text))return NaN
  const [num,denom]=text.split('/').map(Number)
  const v=denom===undefined?num:num/denom
  return Number.isFinite(v)&&Math.abs(v)<=1e12&&(!isNonnegative||v>=0)?v:NaN
 }
 const parsed=parse(draft)
 return <input ref={input} className="numeric" type="text" inputMode={allowX?'text':'decimal'} aria-label={label} aria-invalid={Number.isNaN(parsed)||undefined} value={draft} onFocus={()=>{focused.current=true}} onBlur={()=>{focused.current=false;if(!Number.isNaN(parsed))setDraft(value===null?'X':String(value))}} onChange={e=>{
  setDraft(e.target.value)
  const result=parse(e.target.value)
  if(Number.isNaN(result)){e.target.setCustomValidity(allowX?'Enter a finite number or X.':'Enter a valid coefficient or fraction.');return}
  e.target.setCustomValidity('')
  onChange(result)
 }} />
}

export function Editor({model:m,onChange,showDomains=false}:{model:Model;onChange:(m:Model)=>void;showDomains?:boolean}){
 if(m.kind==='lp'){
  const edit=(fn:(v:LP)=>void)=>{const next=structuredClone(m);fn(next);onChange(next)}
  return <>
   <div className="form-row"><label>Objective direction<select value={m.sense} onChange={e=>edit(v=>{v.sense=e.target.value as 'max'|'min'})}><option value="max">Maximize</option><option value="min">Minimize</option></select></label><label>Objective units<input maxLength={40} placeholder="e.g. ₹ or hours" value={m.unit} onChange={e=>edit(v=>{v.unit=e.target.value})}/></label></div>
   <div className="table-head"><h3>Decision variables &amp; objective</h3><button type="button" className="button small" disabled={m.variables.length>=40} onClick={()=>edit(v=>{let i=v.variables.length+1;while(v.variables.includes('x'+i))i++;v.variables.push('x'+i);v.domains?.push('continuous');v.objective.push(0);v.rows.forEach(r=>r.a.push(0))})}><Plus size={14}/> Variable</button></div>
   <div className="table-scroll" tabIndex={0} role="region" aria-label="Objective coefficient table"><table className="editable"><thead><tr><th scope="col">Variable</th>{m.variables.map((v,i)=><th scope="col" key={i}><div className="inline"><input required maxLength={80} aria-label={'Variable '+(i+1)+' name'} value={v} onChange={e=>edit(n=>{n.variables[i]=e.target.value})}/><button type="button" className="icon-button" aria-label={'Remove variable '+v} disabled={m.variables.length===1} onClick={()=>edit(n=>{n.variables.splice(i,1);n.domains?.splice(i,1);n.objective.splice(i,1);n.rows.forEach(r=>r.a.splice(i,1))})}><Trash2 size={14}/></button></div></th>)}</tr></thead><tbody><tr><th scope="row">Coefficient</th>{m.objective.map((v,i)=><td key={i}><NumberCell label={'Objective coefficient for '+m.variables[i]} value={v} onChange={x=>edit(n=>{n.objective[i]=x??0})}/></td>)}</tr>{(showDomains||m.domains)&&<tr><th scope="row">Domain</th>{m.variables.map((v,i)=><td key={i}><select aria-label={v+' domain'} value={m.domains?.[i]??'continuous'} onChange={e=>edit(n=>{n.domains??=n.variables.map(()=> 'continuous');n.domains[i]=e.target.value as 'continuous'|'integer'|'binary'})}><option value="continuous">Continuous</option><option value="integer">Integer</option><option value="binary">Binary</option></select></td>)}</tr>}</tbody></table></div>
   <div className="table-head"><h3>Constraints</h3><button type="button" className="button small" disabled={m.rows.length>=40} onClick={()=>edit(v=>{v.rows.push({label:'Constraint '+(v.rows.length+1),a:v.variables.map(()=>0),op:'<=',b:0})})}><Plus size={14}/> Constraint</button></div>
   <div className="table-scroll" tabIndex={0} role="region" aria-label="Constraint coefficient table"><table className="editable"><thead><tr><th scope="col">Constraint</th>{m.variables.map((v,i)=><th scope="col" key={i}>{v}</th>)}<th scope="col">Relation</th><th scope="col">Limit</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{m.rows.map((r,i)=><tr key={i}><th scope="row"><input required maxLength={80} aria-label={'Constraint '+(i+1)+' name'} value={r.label} onChange={e=>edit(v=>{v.rows[i].label=e.target.value})}/></th>{r.a.map((a,j)=><td key={j}><NumberCell label={r.label+' coefficient for '+m.variables[j]} value={a} onChange={x=>edit(v=>{v.rows[i].a[j]=x??0})}/></td>)}<td><select className="relation" aria-label={r.label+' relation'} value={r.op} onChange={e=>edit(v=>{v.rows[i].op=e.target.value as '<='|'>='|'='})}><option value="<=">≤</option><option value=">=">≥</option><option>=</option></select></td><td><NumberCell label={r.label+' limit'} value={r.b} onChange={x=>edit(v=>{v.rows[i].b=x??0})}/></td><td><button type="button" className="icon-button" aria-label={'Remove '+r.label} disabled={m.rows.length===1} onClick={()=>edit(v=>{v.rows.splice(i,1)})}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div>
  </>
 }
 const labels=(v:typeof m)=>v.kind==='transport'?v.sources:v.agents
 const columns=(v:typeof m)=>v.kind==='transport'?v.destinations:v.tasks
 const rows=labels(m),cols=columns(m)
 const edit=(fn:(v:Exclude<Model,LP>)=>void)=>{const next=structuredClone(m);fn(next);onChange(next)}
 return <>
  <div className="form-row">{m.kind==='assignment'&&<label>Objective direction<select value={m.sense} onChange={e=>edit(v=>{if(v.kind==='assignment')v.sense=e.target.value as 'max'|'min'})}><option value="min">Minimize</option><option value="max">Maximize</option></select></label>}<label>Objective units<input maxLength={40} placeholder="e.g. ₹ or hours" value={m.unit} onChange={e=>edit(v=>{v.unit=e.target.value})}/></label></div>
  <div className="table-head"><h3>{m.kind==='transport'?'Lane costs':'Assignment matrix'}</h3><div className="actions"><button type="button" className="button small" disabled={rows.length>=40} onClick={()=>edit(v=>{labels(v).push((v.kind==='transport'?'Source ':'Agent ')+(rows.length+1));v.costs.push(cols.map(()=>0));if(v.kind==='transport')v.supply.push(0)})}><Plus size={14}/> Row</button><button type="button" className="button small" disabled={cols.length>=40} onClick={()=>edit(v=>{columns(v).push((v.kind==='transport'?'Destination ':'Task ')+(cols.length+1));v.costs.forEach(row=>row.push(0));if(v.kind==='transport')v.demand.push(0)})}><Plus size={14}/> Column</button></div></div>
  <p className="subtle">Enter X to prohibit a route or assignment.</p>
  <div className="table-scroll" tabIndex={0} role="region" aria-label="Cost and allocation input table"><table className="editable"><thead><tr><th scope="col">{m.kind==='transport'?'Source':'Agent'}</th>{cols.map((c,i)=><th scope="col" key={i}><div className="inline"><input aria-label={'Column '+(i+1)+' name'} required maxLength={80} value={c} onChange={e=>edit(v=>{columns(v)[i]=e.target.value})}/><button type="button" className="icon-button" aria-label={'Remove column '+c} disabled={cols.length===1} onClick={()=>edit(v=>{columns(v).splice(i,1);v.costs.forEach(r=>r.splice(i,1));if(v.kind==='transport')v.demand.splice(i,1)})}><Trash2 size={14}/></button></div></th>)}{m.kind==='transport'&&<th scope="col">Supply</th>}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.map((row,i)=><tr key={i}><th scope="row"><input required maxLength={80} aria-label={'Row '+(i+1)+' name'} value={row} onChange={e=>edit(v=>{labels(v)[i]=e.target.value})}/></th>{m.costs[i].map((c,j)=><td key={j}><NumberCell label={row+' to '+cols[j]} value={c} allowX onChange={x=>edit(v=>{v.costs[i][j]=x})}/></td>)}{m.kind==='transport'&&<td><NumberCell label={row+' supply'} value={m.supply[i]} isNonnegative onChange={x=>edit(v=>{if(v.kind==='transport')v.supply[i]=x??0})}/></td>}<td><button type="button" className="icon-button" aria-label={'Remove row '+row} disabled={rows.length===1} onClick={()=>edit(v=>{labels(v).splice(i,1);v.costs.splice(i,1);if(v.kind==='transport')v.supply.splice(i,1)})}><Trash2 size={14}/></button></td></tr>)}{m.kind==='transport'&&<tr><th scope="row">Demand</th>{m.demand.map((d,j)=><td key={j}><NumberCell label={cols[j]+' demand'} value={d} isNonnegative onChange={x=>edit(v=>{if(v.kind==='transport')v.demand[j]=x??0})}/></td>)}<td colSpan={2}/></tr>}</tbody></table></div>
 </>
}
