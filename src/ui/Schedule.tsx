import {useState} from 'react'
import {Plus,Trash2} from 'lucide-react'
import {newActivity} from '../core/examples'
import type {Activity,Method,Schedule,ScheduleReport,ScheduleTiming} from '../core/models'

const numericFields={
 cpm:[['duration','Duration']],
 pert:[['optimistic','Optimistic'],['likely','Most likely'],['pessimistic','Pessimistic']],
 crash:[['duration','Normal duration'],['minimum','Minimum duration'],['crashRate','Cost per time unit']]
} as const

export function ScheduleEditor({model,method,onChange}:{model:Schedule;method:Method;onChange:(model:Schedule)=>void}){
 const fields=method==='pert'||method==='crash'?numericFields[method]:numericFields.cpm
 const replace=(index:number,change:Partial<Activity>)=>onChange({...model,activities:model.activities.map((activity,i)=>i===index?{...activity,...change}:activity)})
 function add(){
  const used=new Set(model.activities.map(a=>a.id))
  let number=1
  while(used.has('A'+number))number++
  onChange({...model,activities:[...model.activities,newActivity('A'+number)]})
 }
 function remove(id:string){
  onChange({...model,activities:model.activities.filter(a=>a.id!==id).map(a=>({...a,predecessors:a.predecessors.filter(parent=>parent!==id)}))})
 }
 return <>
  <div className="form-row">
   <label>Time unit<input maxLength={40} value={model.unit} onChange={e=>onChange({...model,unit:e.target.value})}/></label>
   {method==='crash'&&<label>Cost unit<input maxLength={40} value={model.costUnit} onChange={e=>onChange({...model,costUnit:e.target.value})}/></label>}
   {method!=='cpm'&&<label>{method==='pert'?'Deadline (optional)':'Completion deadline'}<input type="number" min={0} max={1e6} step=".001" required={method==='crash'} value={model.deadline??''} onChange={e=>onChange({...model,deadline:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>}
  </div>
  <div className="table-head"><h3>Activities</h3><button className="button small" type="button" onClick={add} disabled={model.activities.length===40}><Plus size={14}/> Add activity</button></div>
  <p className="subtle">Choose predecessor activities that must finish before this one can start.</p>
  <div className="schedule-editor">{model.activities.map((activity,index)=><fieldset key={activity.id}>
   <legend>{activity.id}</legend>
   <div className="form-row">
    <label>Activity name<input required maxLength={80} aria-label={activity.id+' activity name'} value={activity.label} onChange={e=>replace(index,{label:e.target.value})}/></label>
    {fields.map(([key,label])=><label key={key}>{label}<input type="number" min={0} max={1e6} step=".001" required aria-label={activity.id+' '+label.toLowerCase()} value={Number.isFinite(activity[key])?activity[key]:''} onChange={e=>replace(index,{[key]:e.target.valueAsNumber})}/></label>)}
   </div>
   <div className="actions schedule-activity-actions">
    <details><summary>{activity.id} predecessors · {activity.predecessors.join(', ')||'None'}</summary>
     {model.activities.filter(parent=>parent.id!==activity.id).map(parent=><label className="schedule-checkbox" key={parent.id}><input type="checkbox" checked={activity.predecessors.includes(parent.id)} onChange={e=>replace(index,{predecessors:e.target.checked?[...activity.predecessors,parent.id]:activity.predecessors.filter(id=>id!==parent.id)})}/>{parent.id} · {parent.label}</label>)}
     {model.activities.length===1&&<p className="subtle">Add another activity to set a predecessor.</p>}
     {activity.predecessors.some(id=>id===activity.id||!model.activities.some(a=>a.id===id))&&<button className="button small" type="button" onClick={()=>replace(index,{predecessors:activity.predecessors.filter(id=>id!==activity.id&&model.activities.some(a=>a.id===id))})}>Remove invalid predecessors</button>}
    </details>
    <button type="button" className="icon-button" aria-label={'Remove activity '+activity.id} disabled={model.activities.length===1} onClick={()=>remove(activity.id)}><Trash2 size={16}/></button>
   </div>
  </fieldset>)}</div>
 </>
}

type ReportProps={report:ScheduleReport;fmt:(value:number)=>string;unit:string;costUnit:string}

export function ScheduleSummary({report,fmt,unit,costUnit}:ReportProps){
 const path=report.criticalPath.join(' → ')
 return <>
  <p><b>Project duration:</b> {fmt(report.duration)} {unit}</p>
  <p><b>Critical path:</b> {path} · {report.criticalCount} {report.criticalCount==='1'?'path':'paths'} of the same duration</p>
  {report.pert&&<section aria-label="PERT estimates">
   <p>Reference-path variance {fmt(report.pert.variance)} {unit}² · Standard deviation {fmt(report.pert.deviation)} {unit}</p>
   {report.pert.deadline!==undefined&&<p>Deadline {fmt(report.pert.deadline)} {unit}. {report.pert.probability!==undefined?
    'Reference-path completion estimate: '+(report.pert.probability===0?'<0.01':report.pert.probability===1?'>99.99':fmt(100*report.pert.probability))+'%.':
    report.criticalCount!=='1'?'Tied paths make a single-path deadline estimate ambiguous.':'Zero path variance leaves no normal probability estimate.'}</p>}
   <p className="subtle">The estimate assumes independent activity durations and a fixed critical path. Other paths may also delay the project.</p>
  </section>}
  {report.crash&&<section aria-label="Crashing summary">
   <p>Normal finish {fmt(report.crash.normalDuration)} · Earliest possible finish {fmt(report.crash.fastestDuration)} · Deadline {fmt(report.crash.deadline)} {unit}</p>
   {report.crash.cost!==undefined&&<p>Additional direct cost {fmt(report.crash.cost)} {costUnit}</p>}
  </section>}
  <div className="table-scroll" tabIndex={0} role="region" aria-label="Activity timings">
   <table><thead><tr>{['Activity','Duration','Earliest start','Earliest finish','Latest start','Latest finish','Total float','Free float','Critical',...(report.pert?['Variance']:[]),...(report.crash?.cost!==undefined?['Reduction']:[])].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
   <tbody>{report.activities.map(a=><tr key={a.id}><th scope="row">{a.id} · {a.label}</th>
    {[a.duration,a.es,a.ef,a.ls,a.lf,a.totalFloat,a.freeFloat].map((value,i)=><td key={i}>{fmt(value)}</td>)}<td>{a.critical?'Yes':'No'}</td>
    {report.pert&&<td>{fmt(a.variance??0)}</td>}{report.crash?.cost!==undefined&&<td>{fmt(a.reduction??0)}</td>}</tr>)}</tbody></table>
  </div>
 </>
}

function networkLayout(activities:ScheduleTiming[]){
 const levels=new Map<string,number>(), slots=new Map<number,number>()
 const nodes=activities.map(activity=>{
  const level=Math.max(0,...activity.predecessors.map(id=>(levels.get(id)??0)+1))
  const slot=slots.get(level)??0
  levels.set(activity.id,level)
  slots.set(level,slot+1)
  return {activity,x:level*144+12,y:slot*65+12}
 })
 const byId=new Map(nodes.map(node=>[node.activity.id,node]))
 return {nodes,byId,width:Math.max(...nodes.map(node=>node.x))+128,height:Math.max(...nodes.map(node=>node.y))+56}
}

export function ScheduleCharts({report,fmt,unit}:{report:ScheduleReport;fmt:(value:number)=>string;unit:string}){
 const [view,setView]=useState<'gantt'|'network'>('gantt')
 const [criticalOnly,setCriticalOnly]=useState(false)
 const [selected,setSelected]=useState('')
 const shown=report.activities.filter(a=>!criticalOnly||a.critical)
 const selectedActivity=shown.find(a=>a.id===selected)??shown[0]
 const layout=networkLayout(report.activities)
 const horizon=report.duration||1
 return <section className="bottom-panel schedule-visual">
  <div className="section-head"><h2>Schedule visualization</h2><div className="actions" aria-label="Chart selection">
   <button className="button small" aria-pressed={view==='gantt'} onClick={()=>setView('gantt')}>Gantt chart</button>
   <button className="button small" aria-pressed={view==='network'} onClick={()=>setView('network')}>Precedence network</button>
  </div></div>
  <label className="schedule-checkbox"><input type="checkbox" checked={criticalOnly} onChange={e=>setCriticalOnly(e.target.checked)}/> Show critical activities only</label>
  {view==='gantt'?<div className="table-scroll" role="region" tabIndex={0} aria-label="Gantt chart timeline">
   <div className="gantt-chart">
    <div className="gantt-row gantt-ticks"><span>Activity</span><div>{Array.from({length:5},(_,i)=><span key={i}>{fmt(report.duration*i/4)}</span>)}</div></div>
    {shown.map(a=><div className="gantt-row" key={a.id}><span>{a.id} · {a.label}</span><div className="gantt-track">
     <button className={'gantt-bar'+(a.critical?' critical':'')} style={{left:100*a.es/horizon+'%',width:100*a.duration/horizon+'%'}} onClick={()=>setSelected(a.id)} aria-pressed={selectedActivity?.id===a.id} aria-label={a.id+' · '+a.label+' · starts '+fmt(a.es)+' · finishes '+fmt(a.ef)+(a.critical?' · critical':'')}>{a.id}</button>
    </div></div>)}
   </div>
  </div>:<div className="table-scroll" role="region" tabIndex={0} aria-label="Precedence network">
   <div className="schedule-network" style={{width:layout.width,height:layout.height}}>
    <svg aria-hidden="true" width={layout.width} height={layout.height}>
     <defs><marker id="schedule-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
     {layout.nodes.flatMap(({activity:a,x,y})=>a.predecessors.map(id=>{
      const from=layout.byId.get(id)!
      if(criticalOnly&&(!a.critical||!from.activity.critical))return null
      const tight=a.critical&&from.activity.critical&&Math.abs(from.activity.ef-a.es)<=128*Number.EPSILON*Math.max(1,report.duration)
      return <path key={id+'-'+a.id} className={tight?'critical':''} d={`M ${from.x+112},${from.y+22} C ${from.x+128},${from.y+22} ${x-16},${y+22} ${x-2},${y+22}`} markerEnd="url(#schedule-arrow)"/>
     }))}
    </svg>
    {layout.nodes.filter(({activity:a})=>!criticalOnly||a.critical).map(({activity:a,x,y})=><button key={a.id} className={'schedule-node'+(a.critical?' critical':'')} style={{left:x,top:y}} aria-pressed={selectedActivity?.id===a.id} aria-label={a.id+' · '+a.label+(a.critical?' · critical':'')} onClick={()=>setSelected(a.id)}><b>{a.id}</b> {a.label}</button>)}
   </div>
  </div>}
  {selectedActivity&&<p className="callout" aria-live="polite"><b>{selectedActivity.id} · {selectedActivity.label}</b> · {selectedActivity.critical?'Critical':'Has float'} · Starts {fmt(selectedActivity.es)}, finishes {fmt(selectedActivity.ef)} {unit} · Total float {fmt(selectedActivity.totalFloat)} · Predecessors {selectedActivity.predecessors.join(', ')||'none'}</p>}
 </section>
}

export function ScheduleDecision({report,fmt,unit,costUnit,verified}:{verified:boolean}&ReportProps){
 const reductions=report.activities.filter(a=>a.reduction!==undefined&&a.reduction>0)
 return <>
  {!verified?<p>Use the timing table for diagnosis. Recommendations require verified results.</p>:<>
   <p>Plan for {fmt(report.duration)} {unit}. Prioritize {report.criticalPath.join(' → ')} and monitor every activity marked critical. Delays on any critical path can move the project finish.</p>
   {report.activities.some(a=>a.freeFloat>0)&&<p>Use free float to move an activity without moving its successors. Total float is shared across linked activities.</p>}
   {report.crash&&<p>{reductions.length?'Recommended reductions ('+unit+'): '+reductions.map(a=>a.id+' −'+fmt(a.reduction!)).join(', ')+'. Budget '+fmt(report.crash.cost??0)+' '+costUnit+' in additional direct costs.':'The normal plan meets the deadline without additional direct costs.'}</p>}
  </>}
  <p className="subtle">The plan assumes finish-to-start precedence and available resources. {report.pert?'Review near-critical paths and correlated risks before committing to a date.':report.crash?'Confirm that selected reductions are divisible and costs are linear over their stated range.':'Check staffing and equipment before committing to the modeled dates.'}</p>
 </>
}
