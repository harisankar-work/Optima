import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,BarChart3,Check,History,ChevronLeft,ChevronRight,Copy,Download,GitCompareArrows,Play,Printer,Redo2,RotateCcw,Undo2,Upload} from 'lucide-react'
import Fraction from 'fraction.js'
import {methods,modelSchema} from '../core/models'
import type {Method,Model,Options,Solution,Trace} from '../core/models'
import type {Project} from '../core/storage'
import {makeScenario,scenarioVerificationVersion} from '../core/storage'
import {exportFile} from '../core/files'
import {starter} from '../core/examples'
import {Editor} from './Editor'
import {NetworkCanvas,NetworkDecision,NetworkEditor,NetworkSummary,NetworkTrace,networkUnit} from './Network'
import {ScheduleCharts,ScheduleDecision,ScheduleEditor,ScheduleSummary} from './Schedule'
import {TSPDiagram,TSPEditor,TSPSummary,TSPVisualization} from './TSP'
import {Plot} from './Plot'
import {AllocationPlot} from './AllocationPlot'

type Tab='model'|'solution'|'steps'|'visualize'|'decide'|'scenarios'
const tabs:{id:Tab;label:string}[]=[{id:'model',label:'Model'},{id:'solution',label:'Solution'},{id:'steps',label:'Steps'},{id:'visualize',label:'Visualize'},{id:'decide',label:'Decide'},{id:'scenarios',label:'Scenarios'}]
const labels:Record<Solution['status'],string>={optimal:'Optimal',feasible:'Feasible · optimum unconfirmed',infeasible:'Infeasible',unbounded:'Unbounded','iteration-limit':'Iteration limit reached','time-limit':'Time limit reached','numerical-error':'Numerical error',invalid:'Invalid input',unsupported:'Unsupported input',unreachable:'Unreachable destination',unconfirmed:'Feasibility unconfirmed'}
const relation=(s:string)=>s==='<='?'≤':s==='>='?'≥':s
const terms=(a:number[],vars:string[])=>a.map((c,i)=>[c,vars[i]] as const).filter(([c])=>c!==0).map(([c,v],i)=>(c<0?'− ':i?' + ':'')+(Math.abs(c)!==1?Math.abs(c)+'·':'')+v).join('')||'0'

export function Workspace({project:p,precision,onChange,onImport,onNotice}:{project:Project;precision:number;onChange:(p:Project)=>void;onImport:()=>void;onNotice:(s:string)=>void}){
 const m=p.model
 const [tab,setTab]=useState<Tab>('model')
 const [result,setResult]=useState<Solution>()
 const [resultModel,setResultModel]=useState<Model>()
 const [resultMethod,setResultMethod]=useState<Method>()
 const [stage,setStage]=useState('')
 const [limit,setLimit]=useState(300)
 const [seconds,setSeconds]=useState(10)
 const [step,setStep]=useState(0)
 const [fraction,setFraction]=useState(false)
 const [scenarioName,setScenarioName]=useState('')
 const [compare,setCompare]=useState(0)
 const worker=useRef<Worker|null>(null)
 const form=useRef<HTMLFormElement>(null)
 const history=useRef<{past:Model[];future:Model[]}>({past:[],future:[]})
 const solved=p.method===resultMethod&&JSON.stringify(modelSchema.safeParse(m).data)===JSON.stringify(resultModel)
 const fmt=(n:number)=>{
  if(!Number.isFinite(n))return Number.isNaN(n)?'—':n<0?'−∞':'∞'
  if(tab==='steps'&&fraction&&Math.abs(n)<1e9){
   const f=new Fraction(n).simplify(10**(-precision-2))
   if(f.d<=100000n)return f.toFraction()
  }
  if(n!==0&&(Math.abs(n)<10**(-precision)||Math.abs(n)>=1e9))return n.toExponential(Math.min(precision,5))
  return new Intl.NumberFormat(undefined,{maximumFractionDigits:precision}).format(n)
 }
 function cancel(){
  worker.current?.terminate()
  worker.current=null
  setStage('')
 }
 useEffect(()=>()=>worker.current?.terminate(),[])
 const edit=(model:Model)=>{history.current.past=[...history.current.past.slice(-79),m];history.current.future=[];onChange({...p,model})}
 const undo=()=>{const prev=history.current.past.pop();if(prev){history.current.future.push(m);onChange({...p,model:prev})}}
 const redo=()=>{const next=history.current.future.pop();if(next){history.current.past.push(m);onChange({...p,model:next})}}
 const solve=()=>{
  if(form.current&&!form.current.reportValidity())return
  const checked=modelSchema.safeParse(m)
  if(!checked.success){onNotice(checked.error.issues.map(i=>i.message).join(' '));return}
  cancel()
  setResult(undefined);setStage('Calculating…');setResultModel(checked.data);setResultMethod(p.method);setStep(0);setTab('solution')
  const w=new Worker(new URL('../core/solver.worker.ts',import.meta.url),{type:'module'})
  worker.current=w
  w.onmessage=(e:MessageEvent<{stage:string;result?:Solution}>)=>{
   if(worker.current!==w)return
   if(e.data.stage==='verification'){setStage('Checking with HiGHS…');return}
   if(e.data.result)setResult(e.data.result)
   cancel()
  }
  w.onerror=()=>{if(worker.current!==w)return;setResult({status:'numerical-error',message:'The solver worker could not finish. Reload and try again.',steps:[]});cancel()}
  w.postMessage({model:checked.data,options:{method:p.method,limit,seconds} satisfies Options})
 }
 const saveVersion=()=>{
  const parsed=modelSchema.safeParse(m)
  if(!parsed.success){onNotice('Correct the model before saving a version.');return}
  onChange({...p,history:[{name:parsed.data.name,created:Date.now(),model:parsed.data,method:p.method},...p.history].slice(0,20)})
  onNotice('Model version saved.')
 }
 const getExport=(format:'json'|'csv'|'xlsx')=>{
  if(!modelSchema.safeParse(m).success){onNotice('Correct the model before exporting.');return}
  void exportFile(p,format,solved?result:undefined).catch(error=>onNotice(error instanceof Error?error.message:'Unable to export this project.'))
 }
 const integerModel=m.kind==='lp'&&m.domains?.some(d=>d!=='continuous')
 const branchMode=p.method==='branch-bound'
 const matrix=result?.matrix
 const displayModel=resultModel??m
 const activeStep=result?.steps[step]
 const compareWith=p.scenarios[compare]
 const finiteOptimal=Boolean(result?.status==='optimal'&&solved)
 const feasibleTour=Boolean(m.kind==='tsp'&&solved&&result?.tsp?.route&&result.status!=='numerical-error')
 const comparable=finiteOptimal||feasibleTour
 const identical=solved||!result
 const verifiedComparison=compareWith?.verificationVersion===scenarioVerificationVersion&&(compareWith.status==='optimal'||m.kind==='tsp'&&compareWith.model.kind==='tsp'&&compareWith.objective!==undefined)
 const compatibleScenario=m.kind==='tsp'?
  compareWith?.model.kind==='tsp'&&m.mode===compareWith.model.mode&&m.unit===compareWith.model.unit&&
  m.cities.length===compareWith.model.cities.length&&m.cities.every(city=>compareWith.model.kind==='tsp'&&compareWith.model.cities.some(other=>other.id===city.id)):
  m.kind==='network'?
  compareWith?.model.kind==='network'&&compareWith.method===p.method&&networkUnit(compareWith.model,p.method)===networkUnit(m,p.method)&&
  (p.method==='prim'||p.method==='kruskal'||p.method==='min-cost-flow'||compareWith.model.source===m.source&&compareWith.model.target===m.target):
  m.kind!=='schedule'||(compareWith?.model.kind==='schedule'&&compareWith.method===p.method&&
  (p.method==='crash'?compareWith.model.costUnit===m.costUnit:compareWith.model.unit===m.unit))
 const scenarioDelta=compatibleScenario&&verifiedComparison&&compareWith?.objective!==undefined&&result?.objective!==undefined&&comparable?result.objective-compareWith.objective:undefined
 const addScenario=()=>{
  if(!result||!comparable||p.scenarios.length>=30)return
  const name=scenarioName.trim()||'Scenario '+(p.scenarios.length+1)
  const scenario=makeScenario(name,m,result)
  if(m.kind==='schedule'||m.kind==='network'||m.kind==='tsp')scenario.method=p.method
  if(feasibleTour)scenario.verificationVersion=scenarioVerificationVersion
  onChange({...p,scenarios:[...p.scenarios,scenario]})
  setScenarioName('')
  onNotice('Scenario saved.')
 }
 const reportProps=result?.schedule&&displayModel.kind==='schedule'?{report:result.schedule,fmt,unit:displayModel.unit,costUnit:displayModel.costUnit}:undefined
 const networkProps=result?.network&&displayModel.kind==='network'?{report:result.network,model:displayModel,method:resultMethod,fmt}:undefined
 const tspProps=result?.tsp&&displayModel.kind==='tsp'?{report:result.tsp,model:displayModel,fmt}:undefined
 const objectiveUnit=displayModel.kind==='network'?networkUnit(displayModel,resultMethod):displayModel.kind==='schedule'&&resultMethod==='crash'?displayModel.costUnit:displayModel.unit
 const label=m.kind==='schedule'&&result?.status==='optimal'&&resultMethod!=='crash'?'Verified schedule':result&&labels[result.status]
 const resultMatrix=matrix&&<ResultTable headers={result?.colNames??[]} rows={result?.rowNames??[]} values={matrix} fmt={fmt}/>
 const tabButton=(t:(typeof tabs)[number])=><button key={t.id} className={tab===t.id?'tab selected':'tab'} aria-current={tab===t.id?'page':undefined} onClick={()=>setTab(t.id)}>{t.label}</button>
 return <>
  <button className="text-button back print-hide" onClick={()=>{location.hash='/solvers'}}><ArrowLeft size={15}/> Solver library</button>
  <div className="workspace-title"><div><h1>{m.name||'Untitled project'}</h1><p>{m.kind==='lp'?(integerModel||branchMode?'Integer programming':'Linear programming'):m.kind==='transport'?'Transportation':m.kind==='schedule'?'Project Management':m.kind==='network'?'Network Optimization':m.kind==='tsp'?'Travelling Salesman':'Assignment'} <span className="separator">·</span> Local project</p></div><div className="actions print-hide"><button className="button" onClick={onImport}><Upload size={15}/> Import</button><details className="export"><summary className="button"><Download size={15}/> Export</summary><div className="dropdown"><button onClick={()=>getExport('json')}>Project JSON</button><button onClick={()=>getExport('csv')}>Model CSV</button><button onClick={()=>getExport('xlsx')}>Excel workbook</button><button disabled={!result||!solved} onClick={()=>{setTab('solution');setTimeout(()=>window.print(),100)}}><Printer size={15}/> Print / save PDF</button></div></details></div></div>
  <nav className="tabs print-hide" aria-label="Workspace sections">{tabs.map(tabButton)}</nav>
  {!identical&&tab!=='model'&&<p className="callout" role="status">Inputs changed. The displayed result belongs to the previous model. Solve the current input to update it.</p>}
  {tab==='model'&&<div className={m.kind==='schedule'||m.kind==='network'||m.kind==='tsp'?'solver-grid schedule-solver-grid':'solver-grid'}>
   <form ref={form} className="bottom-panel editor-panel" onSubmit={e=>{e.preventDefault();solve()}}>
    <div className="section-head"><h2>Problem editor</h2><div className="actions"><button type="button" className="icon-button" aria-label="Undo edit" disabled={!history.current.past.length} onClick={undo}><Undo2 size={17}/></button><button type="button" className="icon-button" aria-label="Redo edit" disabled={!history.current.future.length} onClick={redo}><Redo2 size={17}/></button><button type="button" className="icon-button" aria-label="Reset to example" onClick={()=>{if(confirm('Replace these inputs with the solver example?'))edit(structuredClone(starter[m.kind]))}}><RotateCcw size={16}/></button><button type="button" className="button small" onClick={saveVersion}><History size={15}/> Save version</button></div></div>
    <label className="title-field">Project name<input required maxLength={80} value={m.name} onChange={e=>edit({...m,name:e.target.value})}/></label>
    {m.kind==='schedule'?<ScheduleEditor model={m} method={p.method} onChange={edit}/>:m.kind==='network'?<NetworkEditor model={m} method={p.method} onChange={edit}/>:m.kind==='tsp'?<TSPEditor model={m} onChange={edit}/>:<Editor model={m} onChange={edit} showDomains={branchMode}/>}
    <div className="solve-bar"><label>Solution method<select value={p.method} onChange={e=>onChange({...p,method:e.target.value as Method})}>{methods[m.kind].map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label><button className="button primary" type="submit" disabled={Boolean(stage)}><Play size={16}/> Solve model</button></div>
    {(m.kind!=='network'||p.method==='max-flow'||p.method==='min-cost-flow')&&<details className="solver-options"><summary>Solver settings</summary><div className="form-row"><label>{branchMode?'Node and pivot limit':m.kind==='tsp'?'Work limit':'Iteration limit'}<input type="number" required min={1} max={500} value={Number.isNaN(limit)?'':limit} onChange={e=>setLimit(e.target.valueAsNumber)}/></label><label>Time limit (seconds)<input type="number" required min={1} max={30} value={Number.isNaN(seconds)?'':seconds} onChange={e=>setSeconds(e.target.valueAsNumber)}/></label></div></details>}
   </form>
   <section className="bottom-panel model-preview"><h2>Model preview</h2>{m.kind==='tsp'?<><p>{m.cities.length} cities · Start and finish at {m.start}</p><p className="subtle">One vehicle, one visit per city, and a return to the start. Capacity, multiple vehicles and time windows are outside this model.</p></>:m.kind==='network'?<><p>{m.directed?'Directed':'Undirected'} graph · {m.nodes.length} nodes · {m.edges.length} edges</p><p className="subtle">Use nonnegative weights with Dijkstra, undirected edges for spanning trees, and directed arcs for capacity and cost analysis.</p></>:m.kind==='schedule'?<><p>{m.activities.length} {m.activities.length===1?'activity':'activities'} · {m.unit||'project time units'}</p><p className="subtle">Activities can begin after all predecessors finish. Check resource availability separately.</p></>:m.kind==='lp'?<><p className="equation"><b>{m.sense==='max'?'Maximize':'Minimize'}</b><br/>{terms(m.objective,m.variables)}</p><h3>Subject to</h3>{m.rows.map((r,i)=><div className="equation-row" key={i}><small>{r.label}</small><div>{terms(r.a,m.variables)} {relation(r.op)} {r.b}</div></div>)}<p className="subtle">All decision variables ≥ 0.{integerModel?' '+m.variables.flatMap((v,i)=>m.domains?.[i]&&m.domains[i]!=='continuous'?[v+' ∈ '+(m.domains[i]==='binary'?'{0, 1}':'ℤ')]:[]).join(', ')+'.':''}</p></>:<><p>{m.kind==='transport'?'Minimize total shipping cost subject to supply and demand balance.':'Find a one-to-one matching that '+(m.sense==='min'?'minimizes cost.':'maximizes value.')}</p><p className="subtle">A zero-cost dummy row or column balances unequal totals. Prohibited pairings are removed from the model.</p></>}
    <div className="preview-note"><Check size={16}/> {m.kind==='tsp'?'Each tour is checked in original units. Exact methods can also run a HiGHS mixed-integer check.':m.kind==='network'?'Graph results are independently checked. Flow models also run a HiGHS LP cross-check.':m.kind==='schedule'?'An independent graph calculation checks the dates. HiGHS checks optimized crashing costs.':'Independent verification runs locally with HiGHS WASM.'}</div>
   </section>
  </div>}
  {stage&&<section className="bottom-panel solve-state" role="status"><span>{stage}</span><button className="button small" onClick={()=>{cancel();onNotice('Calculation canceled.')}}>Cancel</button></section>}
  {tab!=='model'&&!stage&&!result&&<div className="bottom-panel empty-row"><span className="module-icon purple"><BarChart3 size={22}/></span><div><b>Run the solver to see results</b><p>Review your inputs in the Model tab.</p></div><button className="button primary" onClick={()=>setTab('model')}>Edit model</button></div>}
  {result&&tab==='solution'&&<div className="result-grid">
   <section className="bottom-panel"><div className="section-head"><h2>Solution report</h2><span className={'status '+(result.status==='optimal'?'success':'attention')}>{label}</span></div><p>{result.message}</p>
    {result.objective!==undefined&&<div className="objective"><small>{displayModel.kind==='schedule'?(resultMethod==='crash'?'Additional direct cost':'Project duration'):'Objective value'}</small><strong>{fmt(result.objective)} <span>{objectiveUnit}</span></strong></div>}
    {result.values&&displayModel.kind==='lp'&&<ResultTable headers={['Decision quantity',...(result.reduced?['Reduced cost']:[])]} rows={displayModel.variables} values={result.values.map((v,i)=>[v,...(result.reduced?[result.reduced[i]]:[])])} fmt={fmt}/>}
    {resultMatrix}
    <div className="actions print-hide"><button className="button small" disabled={!result.steps.length} onClick={()=>setTab('steps')}>Explore steps <ArrowRight size={15}/></button><button className="button small" disabled={!solved} onClick={()=>void navigator.clipboard.writeText([labels[result.status],result.objective===undefined?'':'Objective = '+fmt(result.objective)+' '+objectiveUnit,result.tsp?.route?.join(' → ')??'',...(result.values?.map((v,i)=>(displayModel.kind==='lp'?displayModel.variables[i]:i)+' = '+fmt(v))??[]),...(result.matrix?.map((row,i)=>(result.rowNames?.[i]??i)+': '+row.map(fmt).join(', '))??[])].filter(Boolean).join('\n')).then(()=>onNotice('Result copied.')).catch(()=>onNotice('Clipboard access is unavailable.'))}><Copy size={14}/> Copy results</button></div>
   </section>
   {tspProps&&<section className="bottom-panel network-report"><h2>Tour results</h2><TSPSummary report={tspProps.report} fmt={fmt} unit={displayModel.unit}/></section>}
   {networkProps&&<section className="bottom-panel network-report"><h2>Network results</h2><NetworkSummary {...networkProps}/></section>}
   {reportProps&&<section className="bottom-panel schedule-result"><h2>Project schedule</h2><ScheduleSummary {...reportProps}/></section>}
   <section className="bottom-panel print-model">
    <h2>Solved model</h2>
    {displayModel.kind==='tsp'?<p>{displayModel.cities.length} cities with origin and return at {displayModel.start}. Input mode: {displayModel.mode}.</p>:displayModel.kind==='network'?<p>{displayModel.nodes.length} nodes and {displayModel.edges.length} {displayModel.directed?'directed':'undirected'} edges.</p>:displayModel.kind==='schedule'?<p>{displayModel.activities.length} activities with finish-to-start dependencies.</p>:displayModel.kind==='lp'?<>
     <p>{displayModel.sense==='max'?'Maximize':'Minimize'} {terms(displayModel.objective,displayModel.variables)} {displayModel.unit}</p>
     <ul>{displayModel.rows.map((r,i)=><li key={i}>{r.label} · {terms(r.a,displayModel.variables)} {relation(r.op)} {r.b}</li>)}</ul>
     <p>Variables are nonnegative. {displayModel.domains?.map((domain,i)=>displayModel.variables[i]+' '+domain).join(', ')}</p>
    </>:<>{displayModel.kind==='transport'?<>
     <p>Minimize total shipping cost. Supply and demand are listed in the original model units.</p>
     <ResultTable headers={[...displayModel.destinations,'Supply']} rows={[...displayModel.sources,'Demand']} values={[...displayModel.costs.map((r,i)=>[...r.map(v=>v??NaN),displayModel.supply[i]]),[...displayModel.demand,NaN]]} fmt={fmt}/>
    </>:<>
     <p>{displayModel.sense==='min'?'Minimize':'Maximize'} the assignment objective.</p>
     <ResultTable headers={displayModel.tasks} rows={displayModel.agents} values={displayModel.costs.map(r=>r.map(v=>v??NaN))} fmt={fmt}/>
    </>}<p>Blank-value marks indicate prohibited pairings in the objective matrix.</p></>}
   </section>
   <section className="bottom-panel"><h2>Verification</h2><p>{result.verification?.matches?(displayModel.kind==='schedule'||displayModel.kind==='network'||displayModel.kind==='tsp'?'Independent verification passed.':'The educational engine and HiGHS agree.'):result.verification?'Verification status: '+result.verification.status+'.':'This status has no verification result.'}</p>{result.verification?.reason&&<p className="subtle">{result.verification.reason}</p>}{result.verification?.objective!==undefined&&<p>HiGHS objective <b>{fmt(result.verification.objective)}</b></p>}{result.elapsed!==undefined&&<p className="subtle">Calculation and verification took {fmt(result.elapsed)} ms.</p>}{result.alternate&&<p>An alternate optimal solution was detected.</p>}{result.degenerate&&<p>The final basis contains a zero basic value.</p>}{result.dual&&<details><summary>Dual model</summary>{result.dual.map((s,i)=><p className="equation" key={i}>{s}</p>)}</details>}</section>
  </div>}
  {result&&tab==='steps'&&<section className="bottom-panel trace-panel"><div className="section-head"><h2>Solution steps</h2><button className="button small" aria-pressed={fraction} onClick={()=>setFraction(!fraction)}>{fraction?'Fractions':'Decimals'}</button></div>{activeStep?<><div className="trace-nav"><button className="button small" aria-label="Previous step" disabled={step===0} onClick={()=>setStep(step-1)}><ChevronLeft size={17}/></button><select aria-label="Jump to solution step" value={step} onChange={e=>setStep(Number(e.target.value))}>{result.steps.map((t,i)=><option value={i} key={i}>{i+1} / {result.steps.length} · {t.title}</option>)}</select><button className="button small" aria-label="Next step" disabled={step>=result.steps.length-1} onClick={()=>setStep(step+1)}><ChevronRight size={17}/></button></div><h3>{activeStep.title}</h3><p>{activeStep.detail}</p>{activeStep.tour&&displayModel.kind==='tsp'&&<TSPDiagram model={displayModel} route={activeStep.tour}/>} {activeStep.network&&displayModel.kind==='network'&&<NetworkTrace model={displayModel} method={resultMethod} frame={activeStep.network} fmt={fmt}/>} {activeStep.table&&<ResultTable headers={activeStep.headers??[]} rows={activeStep.rows??[]} values={activeStep.table} fmt={fmt} trace={activeStep}/>} {activeStep.operations?.length?<ol className="operations">{activeStep.operations.map((o,i)=><li key={i}>{o}</li>)}</ol>:null}</>:<p>This result has no calculation steps.</p>}</section>}
  {result&&tab==='visualize'&&(tspProps?<><TSPVisualization {...tspProps}/>{result.tree&&<section className="bottom-panel"><h2>Branch and bound tree</h2><BranchTree tree={result.tree} fmt={fmt}/></section>}</>:networkProps?<section className="bottom-panel network-report"><h2>Network visualization</h2>
   <NetworkCanvas model={networkProps.model} method={resultMethod} frame={{selectedEdges:networkProps.report.selectedEdges,activeEdges:networkProps.report.cut?.edges,activeNodes:networkProps.report.path,visited:networkProps.report.cut?.sourceSide}} flow={networkProps.report.flow}/>
   <NetworkSummary {...networkProps}/></section>:reportProps?<ScheduleCharts {...reportProps}/>:<section className="bottom-panel"><h2>{result.tree?'Branch and bound tree':displayModel.kind==='lp'?'Feasible region':'Allocation visualization'}</h2>{result.tree?<BranchTree tree={result.tree} fmt={fmt}/>:displayModel.kind==='lp'&&displayModel.variables.length===2?<><Plot model={displayModel} point={result.status==='optimal'?result.values:undefined}/>{result.vertices&&<details><summary>Feasible corner coordinates</summary><ResultTable headers={displayModel.variables} rows={result.vertices.map((_,i)=>'Corner '+(i+1))} values={result.vertices} fmt={fmt}/></details>}</>:matrix?<>{displayModel.kind==='transport'&&result.rowNames&&result.colNames&&<AllocationPlot rows={result.rowNames} columns={result.colNames} matrix={matrix}/>}<div className="flows" aria-label="Positive allocations">{matrix.flatMap((row,i)=>row.flatMap((v,j)=>v>0?[<div className="flow" key={i+'-'+j}><span>{result.rowNames?.[i]}</span><ArrowRight size={16}/><span>{result.colNames?.[j]}</span><b>{fmt(v)}</b></div>]:[]))}</div>{resultMatrix}</>:<p>A feasible region plot is available for models with two decision variables.</p>}</section>)}
  {result&&tab==='decide'&&<section className="bottom-panel"><h2>Business interpretation</h2>{!solved?<p>Solve the current inputs to see business recommendations.</p>:reportProps?<ScheduleDecision {...reportProps} verified={finiteOptimal}/>:tspProps&&feasibleTour?<p>Use the closed tour {tspProps.report.route?.join(' → ')} as a single-vehicle plan. {finiteOptimal?'The modeled tour cost is optimal.':'The route is feasible and its optimality is unconfirmed.'} Check travel constraints and operating conditions separately.</p>:!finiteOptimal?<p>Business recommendations require a verified optimum.</p>:networkProps?<NetworkDecision {...networkProps}/>:<>
    <p>{result.values&&displayModel.kind==='lp'?'Set '+result.values.map((v,i)=>displayModel.variables[i]+' to '+fmt(v)).join(', ')+'.':'Use the allocation below.'} The modeled objective is <b>{fmt(result.objective??0)} {displayModel.unit}</b>.</p>{resultMatrix}
    {result.resources&&<><h3>{result.tree?'Resource use':'Resource use and RHS sensitivity'}</h3><p className="subtle">{result.tree?'Compare independently solved scenarios to measure resource changes.':'Each allowable interval changes one RHS while keeping other inputs fixed. Marginal values apply within the listed basis interval.'}</p><div className="table-scroll" tabIndex={0} role="region" aria-label="Resource sensitivity table"><table><thead><tr>{['Constraint','Used','Limit','Slack / surplus','Binding','Shadow price','Allowable RHS'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{result.resources.map((r,i)=><tr key={i}><th scope="row">{r.label}</th><td>{fmt(r.used)}</td><td>{fmt(r.limit)}</td><td>{fmt(r.slack)}</td><td>{r.binding?'Yes':'No'}</td><td>{r.shadow===undefined?'—':fmt(r.shadow)}</td><td>{r.lower===undefined||r.upper===undefined?'—':fmt(r.lower)+' to '+fmt(r.upper)}</td></tr>)}</tbody></table></div><ul>{result.resources.map((r,i)=>r.binding?<li key={i}>{r.label} is binding.{r.shadow!==undefined&&r.upper!==undefined&&r.upper-r.limit>=1?' A one-unit increase in the bound changes the objective by '+fmt(r.shadow)+' '+displayModel.unit+' within the allowable range.':''}</li>:<li key={i}>{r.label} has {fmt(Math.abs(r.slack))} {displayModel.kind==='lp'&&displayModel.rows[i]?.op==='>='?'units above its minimum.':'units of unused capacity.'}</li>)}</ul></>}
    {displayModel.kind==='lp'&&result.objectiveRanges&&<><h3>Objective coefficient sensitivity</h3><p className="subtle">Change one objective coefficient within its interval to keep this basis optimal.</p><ResultTable headers={['Coefficient','Allowable minimum','Allowable maximum']} rows={displayModel.variables} values={result.objectiveRanges.map((r,i)=>[displayModel.objective[i],r.lower,r.upper])} fmt={fmt}/></>}
    <p className="subtle">{displayModel.kind==='lp'?(result.tree?'Assumes the selected integer domains, linear objective contributions, and fixed coefficients.':'Assumes divisible decisions, linear objective contributions, and fixed coefficients.'):'Assumes fixed input costs or benefits. Check dummy allocations before implementing the plan.'}</p>
   </>}</section>}
  {tab==='scenarios'&&<section className="bottom-panel scenario-panel"><div className="section-head"><div><h2>Scenario comparison</h2><p>Save a baseline, change your inputs, and compare independently solved models.</p></div><GitCompareArrows size={22}/></div><div className="form-row"><label>Scenario name<input value={scenarioName} maxLength={80} placeholder={'Scenario '+(p.scenarios.length+1)} onChange={e=>setScenarioName(e.target.value)}/></label><button className="button primary" disabled={!comparable||p.scenarios.length>=30} onClick={addScenario}>Save current scenario</button></div>
   {p.scenarios.length>0?<><label>Compare current solve with<select value={Math.min(compare,p.scenarios.length-1)} onChange={e=>setCompare(Number(e.target.value))}>{p.scenarios.map((s,i)=><option value={i} key={i}>{s.name}</option>)}</select></label>{compareWith&&<>{!verifiedComparison&&<p className="callout" role="status">Restore and solve this saved scenario before comparing its results.</p>}{verifiedComparison&&!compatibleScenario&&<p className="callout">Use compatible inputs and units to compare objectives.</p>}{verifiedComparison&&compatibleScenario&&<>{m.kind==='tsp'&&<p>Saved tour: {compareWith.status==='optimal'?'proven optimum':'feasible cost'} · Current tour: {finiteOptimal?'proven optimum':feasibleTour?'feasible cost':'awaiting solve'}</p>}<div className="scenario-bars">{[{name:compareWith.name,value:compareWith.objective},{name:'Current solve',value:comparable?result?.objective:undefined}].map((s,i)=><div key={i}><span>{s.name}</span><meter value={Math.abs(s.value??0)} max={Math.max(1,Math.abs(compareWith.objective??0),Math.abs(result?.objective??0))} aria-label={s.name+' objective magnitude'}/><b>{s.value===undefined?'—':fmt(s.value)}</b></div>)}</div><p>{scenarioDelta===undefined?'Solve the current inputs to compare objectives.':'Objective change: '+fmt(scenarioDelta)+' '+objectiveUnit}</p>{finiteOptimal&&result?.values&&m.kind==='lp'&&compareWith.values&&compareWith.model.kind==='lp'&&<ResultTable headers={['Saved quantity','Current quantity']} rows={m.variables} values={result.values.map((v,i)=>[compareWith.values?.[compareWith.model.kind==='lp'?compareWith.model.variables.indexOf(m.variables[i]):-1]??NaN,v])} fmt={fmt}/>}
    {finiteOptimal&&result?.resources&&compareWith.resources&&<><h3>Resource changes</h3><ResultTable headers={['Saved use','Current use','Saved limit','Current limit']} rows={result.resources.map(r=>r.label)} values={result.resources.map(r=>{const old=compareWith.resources?.find(x=>x.label===r.label);return [old?.used??NaN,r.used,old?.limit??NaN,r.limit]})} fmt={fmt}/><p>Newly binding: {result.resources.filter(r=>r.binding&&!compareWith.binding?.includes(r.label)).map(r=>r.label).join(', ')||'None'}.</p></>}</>}
    <div className="actions"><button className="button small" onClick={()=>{if(compareWith.method){history.current.past.push(m);history.current.future=[];onChange({...p,model:structuredClone(compareWith.model),method:compareWith.method})}else edit(structuredClone(compareWith.model));setTab('model')}}>Restore inputs</button><button className="button small danger" onClick={()=>{onChange({...p,scenarios:p.scenarios.filter((_,i)=>i!==compare)});setCompare(0)}}>Remove scenario</button></div></>}</>:<p className="subtle">No saved scenarios. Save a verified result to establish a baseline.</p>}
   <div className="version-history"><h3>Model version history</h3>{p.history.length?<ul>{p.history.map((v,i)=><li key={v.created+'-'+i}><span>{v.name} · {new Date(v.created).toLocaleString()}</span><button className="button small" onClick={()=>{history.current.past.push(m);history.current.future=[];onChange({...p,model:structuredClone(v.model),method:v.method});setTab('model')}}>Restore version {p.history.length-i}</button></li>)}</ul>:<p className="subtle">Use Save version in the Model tab to capture a restore point.</p>}</div></section>}
 </>
}

function BranchTree({tree,fmt}:{tree:NonNullable<Solution['tree']>;fmt:(value:number)=>string}){
 return <div className="table-scroll" tabIndex={0} role="region" aria-label="Branch and bound tree"><table><thead><tr>{['Node','Parent','Branch','Bound','Outcome'].map(v=><th scope="col" key={v}>{v}</th>)}</tr></thead><tbody>{tree.map(node=><tr key={node.id}><th scope="row">{node.id}</th><td>{node.parent??'—'}</td><td><span className="branch-depth" style={{paddingInlineStart:Math.min(node.depth,12)*12}}>{node.depth>0?'↳ ':''}{node.condition}</span></td><td>{node.bound===undefined?'—':fmt(node.bound)}</td><td>{node.status}</td></tr>)}</tbody></table></div>
}

function ResultTable({headers,rows,values,fmt,trace}:{headers:string[];rows:string[];values:number[][];fmt:(v:number)=>string;trace?:Trace}){
 return <div className="table-scroll result-table" tabIndex={0} role="region" aria-label={trace?'Solution calculation tableau':'Result values'}><table><thead><tr><th scope="col">Row</th>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}{trace?.ratios?.length?<th scope="col">Ratio</th>:null}</tr></thead><tbody>{values.map((row,i)=><tr key={i}><th scope="row">{rows[i]??i+1}</th>{row.map((c,j)=>{
  const symbolic=i===values.length-1?trace?.symbolic?.[j]:undefined
  const pivot=trace?.pivot
  const hot=pivot?.[0]===i&&pivot[1]===j
  const linked=pivot?.[0]===i||pivot?.[1]===j
  return <td key={j} className={hot?'pivot':linked?'pivot-line':undefined}>{symbolic?fmt(symbolic)+'M '+(c<0?'−':'+')+' ':''}{fmt(symbolic?Math.abs(c):c)}</td>
 })}{trace?.ratios?.length?<td>{typeof trace.ratios[i]==='number'?fmt(trace.ratios[i]!):'—'}</td>:null}</tr>)}</tbody></table></div>
}
