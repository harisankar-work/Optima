import {errorResult} from './models'
import type {LP,Options,Schedule,ScheduleReport,Solution,Trace,Verification} from './models'
import {solveLP} from './lp'

const ticks = 6000
const thousandths = (value:number) => Math.round(value * 1000)
const asTicks = (value:number) => 6 * thousandths(value)
const timingTolerance = (a:number,b:number) => 128 * Number.EPSILON * Math.max(1,Math.abs(a),Math.abs(b))

function graph(model:Schedule) {
 const byId = new Map(model.activities.map((activity,index)=>[activity.id,index]))
 if(byId.size!==model.activities.length)throw Error('Activity IDs must be unique.')
 const successors:number[][] = model.activities.map(()=>[])
 const predecessors = model.activities.map((activity,index)=>{
  if(new Set(activity.predecessors).size!==activity.predecessors.length)throw Error('Each predecessor can appear only once for '+activity.id+'.')
  return activity.predecessors.map(id=>{
   const predecessor=byId.get(id)
   if(predecessor===undefined)throw Error('Unknown predecessor '+id+' for '+activity.id+'.')
   successors[predecessor].push(index)
   return predecessor
  })
 })
 const incoming=predecessors.map(list=>list.length)
 const order=incoming.flatMap((count,index)=>count===0?[index]:[])
 for(let i=0;i<order.length;i++)for(const successor of successors[order[i]])if(--incoming[successor]===0)order.push(successor)
 if(order.length!==incoming.length)throw Error('Precedence contains a cycle. Remove circular dependencies before solving.')
 return {predecessors,successors,order}
}

type Graph=ReturnType<typeof graph>

// Independently compute longest weighted distances between every pair, including
// an artificial start and finish. These bound every earliest and latest date.
function checkDistances(network:Graph,durations:number[],early:number[],late:number[],total:number,tolerance:number) {
 const start=durations.length, finish=start+1
 const distance=Array.from({length:finish+1},(_,i)=>Array.from({length:finish+1},(_,j)=>i===j?0:-Infinity))
 network.predecessors.forEach((parents,i)=>{
  if(!parents.length)distance[start][i]=0
  for(const parent of parents)distance[parent][i]=durations[parent]
  if(!network.successors[i].length)distance[i][finish]=durations[i]
 })
 for(let k=0;k<=finish;k++)for(let i=0;i<=finish;i++)for(let j=0;j<=finish;j++)
  distance[i][j]=Math.max(distance[i][j],distance[i][k]+distance[k][j])
 return Math.abs(distance[start][finish]-total)<=tolerance&&durations.every((_,i)=>
  Math.abs(distance[start][i]-early[i])<=tolerance&&Math.abs(total-distance[i][finish]-late[i])<=tolerance)
}

function dates(model:Schedule,network:Graph,durations:number[],mode:ScheduleReport['mode'],variances?:number[]) {
 const {order,predecessors,successors}=network
 const early=durations.map(()=>0), finish=durations.map(()=>0), late=durations.map(()=>0), latestFinish=durations.map(()=>0)
 for(const i of order){
  early[i]=Math.max(0,...predecessors[i].map(j=>finish[j]))
  finish[i]=early[i]+durations[i]
 }
 const total=Math.max(...finish)
 const tolerance=mode==='crash'?timingTolerance(total,0):0
 for(const i of [...order].reverse()){
  latestFinish[i]=Math.min(total,...successors[i].map(j=>late[j]))
  late[i]=latestFinish[i]-durations[i]
 }
 const counts=durations.map(()=>0n)
 const critical=(i:number)=>Math.abs(late[i]-early[i])<=tolerance
 const continues=(i:number,j:number)=>critical(j)&&Math.abs(early[j]-finish[i])<=tolerance
 for(const i of [...order].reverse()){
  if(!critical(i))continue
  counts[i]=successors[i].length?successors[i].reduce((count,j)=>count+(continues(i,j)?counts[j]:0n),0n):1n
 }
 const roots=order.filter(i=>!predecessors[i].length&&counts[i]>0n)
 const path:number[]=[]
 let current:number|undefined=roots[0]
 while(current!==undefined){
  path.push(current)
  const activity:number=current
  current=successors[activity].find(j=>continues(activity,j)&&counts[j]>0n)
 }
 const nonnegative=(value:number)=>Math.abs(value)<=tolerance?0:value
 const activities=order.map(i=>({
  id:model.activities[i].id,label:model.activities[i].label,predecessors:model.activities[i].predecessors,
  duration:durations[i]/ticks,es:early[i]/ticks,ef:finish[i]/ticks,ls:nonnegative(late[i])/ticks,lf:latestFinish[i]/ticks,
  totalFloat:nonnegative(late[i]-early[i])/ticks,freeFloat:nonnegative(Math.min(total,...successors[i].map(j=>early[j]))-finish[i])/ticks,
  critical:critical(i),variance:variances?.[i]
 }))
 const verified=checkDistances(network,durations,early,late,total,tolerance)&&path.length>0&&
  Math.abs(path.reduce((length,i)=>length+durations[i],0)-total)<=tolerance
 const steps:Trace[]=[
  {title:'Activity order',detail:'A topological order places every activity after its predecessors.',operations:order.map(i=>model.activities[i].id+' · '+model.activities[i].label)},
  {title:'Forward pass',detail:'Earliest start is the greatest predecessor finish, or zero at the start. Add duration to obtain earliest finish.',headers:['Duration','ES','EF'],rows:activities.map(a=>a.id),table:activities.map(a=>[a.duration,a.es,a.ef])},
  {title:'Backward pass and float',detail:'Latest finish is the smallest successor latest start, or project finish for a terminal activity. Total float is LS − ES. Free float is the earliest successor start minus EF (using project finish at a terminal activity).',headers:['LS','LF','Total float','Free float'],rows:activities.map(a=>a.id),table:activities.map(a=>[a.ls,a.lf,a.totalFloat,a.freeFloat])},
  {title:'Critical path',detail:'Follow zero-total-float activities joined by tight precedence links. The displayed path has the same duration as the project.'}
 ]
 const report:ScheduleReport={mode,activities,duration:total/ticks,criticalPath:path.map(i=>model.activities[i].id),criticalCount:String(roots.reduce((count,i)=>count+counts[i],0n))}
 return {report,steps,verified,path}
}

function normalCdf(z:number){
 // Abramowitz and Stegun 26.2.17, absolute error below 7.5e-8.
 if(z===0)return .5
 const x=Math.abs(z), t=1/(1+.2316419*x)
 const tail=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))))
 return z>0?1-tail:tail
}

type LPCheck=(model:LP,result:Solution,options:Options)=>Promise<Verification>
export async function solveSchedule(model:Schedule,options:Options,checkLP?:LPCheck):Promise<Solution>{
 let network:Graph
 try{network=graph(model)}catch(error){return errorResult('invalid',(error as Error).message)}
 const normal=model.activities.map(activity=>asTicks(activity.duration))
 if(options.method==='crash')return crash(model,network,normal,options,checkLP)
 const pert=options.method==='pert'
 if(pert&&model.activities.some(a=>a.optimistic>a.likely||a.likely>a.pessimistic))
  return errorResult('invalid','For each activity, require optimistic ≤ most likely ≤ pessimistic.')
 const durations=pert?model.activities.map(a=>thousandths(a.optimistic)+4*thousandths(a.likely)+thousandths(a.pessimistic)):normal
 const spreads=pert?model.activities.map(a=>thousandths(a.pessimistic)-thousandths(a.optimistic)):undefined
 const timing=dates(model,network,durations,pert?'pert':'cpm',spreads?.map(s=>(s/ticks)**2))
 if(spreads){
  const variance=timing.path.reduce((sum,i)=>sum+spreads[i]**2,0)/ticks**2
  const deviation=Math.sqrt(variance), deadline=model.deadline
  // A tied critical path makes even the reference-path estimate ambiguous.
  const probability=deadline===undefined||timing.report.criticalCount!=='1'||deviation===0?undefined:normalCdf((deadline-timing.report.duration)/deviation)
  timing.report.pert={variance,deviation,deadline,probability}
  timing.steps.unshift({title:'PERT activity estimates',detail:'Expected duration = (optimistic + 4 × most likely + pessimistic) ÷ 6. Variance = ((pessimistic − optimistic) ÷ 6)².',headers:['Optimistic','Most likely','Pessimistic','Expected','Variance'],rows:model.activities.map(a=>a.id),table:model.activities.map((a,i)=>[a.optimistic,a.likely,a.pessimistic,durations[i]/ticks,(spreads[i]/ticks)**2])})
  timing.steps.push({title:'Reference-path uncertainty',detail:'Add activity variances along the displayed path, then take the square root. A normal approximation for that path assumes independent durations and a fixed critical path.'})
 }
 return {
  status:timing.verified?'optimal':'numerical-error',
  message:timing.verified?(pert?'Calculated the schedule using PERT expected durations.':'Calculated the earliest feasible project finish.'):'The independent timing check did not match.',
  objective:timing.report.duration,schedule:timing.report,steps:timing.steps,
  verification:{status:timing.verified?'verified':'disagreement',matches:timing.verified,reason:'All-pairs longest distances checked earliest and latest starts and the project finish. The displayed path was also checked.'}
 }
}

async function crash(model:Schedule,network:Graph,normal:number[],options:Options,checkLP?:LPCheck):Promise<Solution>{
 const {deadline}=model
 if(deadline===undefined)return errorResult('invalid','Enter a completion deadline for project crashing.')
 if(model.activities.some(a=>a.minimum>a.duration))return errorResult('invalid','A crash minimum cannot exceed the activity’s normal duration.')
 const shortest=model.activities.map(a=>asTicks(a.minimum))
 const baseline=dates(model,network,normal,'crash'), fastest=dates(model,network,shortest,'crash')
 const details={normalDuration:baseline.report.duration,fastestDuration:fastest.report.duration,deadline}
 if(!baseline.verified||!fastest.verified)return errorResult('numerical-error','Could not verify the normal and shortest schedules.')
 if(asTicks(deadline)<asTicks(fastest.report.duration)){
  fastest.report.crash=details
  return {status:'infeasible',message:'The deadline is earlier than the independently checked finish at all crash minima.',schedule:fastest.report,steps:fastest.steps,verification:{status:'infeasible',matches:true,reason:'Reducing any activity below its stated minimum would be necessary.'}}
 }
 if(asTicks(deadline)>=asTicks(baseline.report.duration)){
  baseline.report.crash={...details,cost:0}
  return {status:'optimal',message:'The normal schedule meets the deadline at zero additional cost.',objective:0,schedule:baseline.report,steps:baseline.steps,verification:{status:'verified',matches:true,reason:'A feasible plan with zero cost achieves the nonnegative cost lower bound.'}}
 }
 const variables=normal.flatMap((d,i)=>d>shortest[i]?[i]:[])
 // Retain the LP envelope used by the existing solver and verifier.
 const pathLimit=40-variables.length
 const paths:number[][]=[]
 function collect(i:number,path:number[]){
  if(paths.length>pathLimit)return
  const next=[...path,i]
  if(!network.successors[i].length)paths.push(next)
  for(const j of network.successors[i])collect(j,next)
 }
 for(const i of network.order)if(!network.predecessors[i].length)collect(i,[])
 if(paths.length>pathLimit)return errorResult('invalid','Project crashing supports at most 40 combined complete paths and reducible activities. CPM and PERT still support this network.')
 const costs=variables.map(i=>model.activities[i].crashRate)
 const lp:LP={
  kind:'lp',name:model.name,unit:model.costUnit,sense:'min',
  variables:variables.map(i=>'Reduce '+model.activities[i].id),objective:costs,
  rows:[
   ...paths.map((path,j)=>({label:'Path '+(j+1),a:variables.map(i=>path.includes(i)?1:0),op:'>=' as const,b:(path.reduce((sum,i)=>sum+normal[i],0)-asTicks(deadline))/ticks})),
   ...variables.map((i,j)=>({label:'Maximum reduction '+model.activities[i].id,a:variables.map((_,k)=>k===j?1:0),op:'<=' as const,b:(normal[i]-shortest[i])/ticks}))
  ]
 }
 const lpOptions:Options={...options,method:'two-phase'}
 const plan=solveLP(lp,lpOptions)
 const steps:Trace[]=[{title:'Crashing model',detail:'Minimize total additional cost. Each complete path must finish by the deadline. Activity reductions are continuous and bounded.',operations:paths.map((path,i)=>'Path '+(i+1)+' · '+path.map(j=>model.activities[j].id).join(' → ')+' requires at least '+Math.max(0,lp.rows[i].b)+' '+model.unit+' of reduction.')},...plan.steps]
 if(plan.status!=='optimal'||!plan.values)
  return errorResult(plan.status==='infeasible'?'numerical-error':plan.status,'The bounded crashing model did not yield an optimum. '+plan.message,steps)
 const reductions=normal.map(()=>0)
 const tolerance=timingTolerance(baseline.report.duration,deadline)
 for(const [j,i] of variables.entries()){
  const limit=(normal[i]-shortest[i])/ticks, value=plan.values[j]
  if(!Number.isFinite(value)||value< -tolerance||value>limit+tolerance)
   return errorResult('numerical-error','The proposed reductions fail the activity bounds check.',steps)
  reductions[i]=Math.max(0,Math.min(limit,value))
 }
 const timing=dates(model,network,normal.map((d,i)=>d-reductions[i]*ticks),'crash')
 const cost=variables.reduce((sum,i,j)=>sum+reductions[i]*costs[j],0)
 if(!timing.verified||timing.report.duration>deadline+tolerance||!Number.isFinite(cost))
  return errorResult('numerical-error','The proposed schedule fails the independent timing or deadline check.',steps)
 const candidate={...plan,values:variables.map(i=>reductions[i]),objective:cost}
 let verification:Verification={status:'unavailable',matches:false,reason:'Independent HiGHS verification is unavailable.'}
 try{if(checkLP)verification=await checkLP(lp,candidate,lpOptions)}catch(error){verification.reason=error instanceof Error?error.message:verification.reason}
 timing.report.crash={...details,cost}
 timing.report.activities.forEach(a=>{a.reduction=reductions[model.activities.findIndex(input=>input.id===a.id)]})
 return {
  status:verification.matches?'optimal':'feasible',message:verification.matches?'Verified the least-cost schedule that meets the deadline.':'The schedule meets the deadline. Minimum cost is unconfirmed.',
  objective:cost,schedule:timing.report,steps:[...steps,...timing.steps],verification
 }
}
