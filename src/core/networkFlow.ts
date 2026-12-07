import {errorResult} from './models'
import type {LP,Network,Options,Solution,Trace,Verification} from './models'
import {allPairs,findPath,scale,ticks,units} from './networkGraph'
import type {Arc,Graph} from './networkGraph'
import type {FlowCheck} from './network'

type Residual={from:number;to:number;capacity:number;cost:number;arc:Arc;direction:1|-1}
function residual(arcs:Arc[],flow:number[]):Residual[]{
 return arcs.flatMap(arc=>{
  const available=arc.capacity-flow[arc.index], used=flow[arc.index]
  const edges:Residual[]=[]
  if(available>0)edges.push({from:arc.from,to:arc.to,capacity:available,cost:arc.cost,arc,direction:1})
  if(used>0)edges.push({from:arc.to,to:arc.from,capacity:used,cost:-arc.cost,arc,direction:-1})
  return edges
 })
}

function netBalance(size:number,arcs:Arc[],flow:number[]){
 const balance=Array<number>(size).fill(0)
 arcs.forEach(arc=>{balance[arc.from]+=flow[arc.index];balance[arc.to]-=flow[arc.index]})
 return balance
}

function apply(flow:number[],walk:Residual[]){
 const delta=Math.min(...walk.map(edge=>edge.capacity))
 for(const edge of walk)flow[edge.arc.index]+=delta*edge.direction
 return delta
}

function snapshot(residualEdges:Residual[],ids:string[]){
 return residualEdges.map(edge=>({edge:edge.arc.id,from:ids[edge.from],to:ids[edge.to],remaining:units(edge.capacity),cost:units(edge.cost),reverse:edge.direction===-1}))
}

function flowStep(title:string,detail:string,g:Graph,ids:string[],flow:number[],arcs:Arc[],before:Residual[],walk:Residual[],delta:number,visited?:number[]):Trace{
 return {
  title,detail,headers:['Flow','Capacity','Residual forward capacity'],rows:g.arcs.map(a=>a.id),
  table:g.arcs.map(a=>[units(flow[a.index]),units(a.capacity),units(a.capacity-flow[a.index])]),
  operations:walk.map(edge=>edge.arc.id+' · '+ids[edge.from]+' → '+ids[edge.to]+' · '+(edge.direction===1?'add ':'cancel ')+units(delta)),
  network:{activeEdges:walk.map(edge=>edge.arc.id),activeNodes:walk.map(edge=>ids[edge.from]),
   visited:visited?.map(i=>ids[i]),residual:snapshot(before,ids),walk:walk.length?[ids[walk[0].from],...walk.map(edge=>ids[edge.to])]:undefined,
   selectedEdges:arcs.filter(a=>a.index<g.arcs.length&&flow[a.index]>0).map(a=>a.id)}
 }
}

// A synthetic zero-cost source can reach every node by initializing all
// labels to zero. A relaxation on pass n gives a negative-cycle witness.
function negativeCycle(size:number,edges:Residual[]){
 const distance=Array<number>(size).fill(0)
 const prev:(Residual|undefined)[]=Array(size)
 let changed=-1
 for(let i=0;i<size;i++){
  changed=-1
  for(const edge of edges)if(distance[edge.from]+edge.cost<distance[edge.to]){
   distance[edge.to]=distance[edge.from]+edge.cost;prev[edge.to]=edge;changed=edge.to
  }
  if(changed===-1)return undefined
 }
 let vertex=changed
 for(let i=0;i<size;i++)vertex=prev[vertex]!.from
 const cycle:Residual[]=[]
 let current=vertex
 do{
  const edge=prev[current]!
  cycle.push(edge)
  current=edge.from
 }while(current!==vertex)
 return cycle.reverse()
}

function makeLP(model:Network,g:Graph,minimum:boolean,balances:number[]):LP{
 const coefficients=(node:number)=>g.arcs.map(a=>Number(a.from===node)-Number(a.to===node))
 const rows:LP['rows']=g.ids.flatMap((id,i)=>minimum||i!==g.source&&i!==g.target?
  [{label:'Net outflow '+id,a:coefficients(i),op:'=' as const,b:minimum?units(balances[i]):0}]:[])
 for(const [i,a] of g.arcs.entries())rows.push({label:'Capacity '+a.id,a:g.arcs.map((_,j)=>Number(j===i)),op:'<=',b:units(a.capacity)})
 return {kind:'lp',name:model.name,unit:minimum?model.costUnit:model.flowUnit,
  sense:minimum?'min':'max',variables:g.arcs.map(a=>a.id),
  objective:minimum?g.arcs.map(a=>units(a.cost)):coefficients(g.source),rows}
}

export async function solveFlow(model:Network,g:Graph,options:Options,check?:FlowCheck):Promise<Solution>{
 const minimum=options.method==='min-cost-flow'
 if(!minimum&&g.source===g.target)return errorResult('invalid','Choose distinct source and destination nodes for maximum flow.')
 const balance=model.nodes.map(node=>ticks(node.balance))
 if(minimum&&balance.reduce((sum,value)=>sum+value,0)!==0)
  return {status:'infeasible',message:'Total supply must equal total demand.',steps:[],verification:{status:'infeasible',matches:true,reason:'The sum of flow balances is zero in every directed network.'}}
 const steps:Trace[]=[]
 const arcs=[...g.arcs]
 const ids=[...g.ids]
 const source=minimum?g.size:g.source,sink=minimum?g.size+1:g.target
 const required=balance.reduce((sum,value)=>sum+Math.max(0,value),0)
 if(minimum){
  ids.push('Super source','Super sink')
  const existing=new Set(g.arcs.map(arc=>arc.id))
  const virtual=(from:number,to:number,capacity:number)=>{
   const index=arcs.length
   let id='Virtual '+(index-g.arcs.length+1)
   while(existing.has(id))id='_'+id
   arcs.push({id,index,from,to,capacity,cost:0,weight:0})
  }
  balance.forEach((value,i)=>{if(value>0)virtual(source,i,value);else if(value<0)virtual(i,sink,-value)})
 }
 const flow=arcs.map(()=>0)
 const start=performance.now()
 let iterations=0
 const exhausted=()=>performance.now()-start>=options.seconds*1000?'time-limit':iterations>=options.limit?'iteration-limit':undefined
 let delivered=0, sourceSide:number[]=[]
 while(!minimum||delivered<required){
  const before=residual(arcs,flow)
  const {path,visited}=findPath(ids.length,source,sink,before)
  if(!path){sourceSide=visited;break}
  const limit=exhausted()
  if(limit)return errorResult(limit,'The flow search reached its iteration or time limit before certification.',steps)
  const delta=apply(flow,path)
  delivered+=delta;iterations++
  steps.push(flowStep('Augment '+units(delta),'Breadth-first search finds a shortest residual path by edge count. Push its bottleneck capacity. Reverse arcs cancel earlier flow.',g,ids,flow,arcs,before,path,delta,visited))
 }
 const side=new Set(sourceSide)
 const crossing=arcs.filter(a=>side.has(a.from)&&!side.has(a.to))
 const cutCapacity=crossing.reduce((sum,a)=>sum+a.capacity,0)
 const exactBounds=arcs.every(a=>Number.isSafeInteger(flow[a.index])&&flow[a.index]>=0&&flow[a.index]<=a.capacity)
 const exactBalances=netBalance(ids.length,arcs,flow).every((amount,i)=>amount===(i===source?delivered:i===sink?-delivered:0))
 if(!exactBounds||!exactBalances||(!minimum||delivered<required)&&cutCapacity!==delivered)
  return errorResult('numerical-error','The candidate flow failed exact capacity, conservation or cut checks.',steps)
 if(!minimum||delivered<required){
  steps.push(flowStep('Minimum cut','No residual path reaches the destination. The capacity leaving the reachable set equals the delivered flow.',g,ids,flow,arcs,residual(arcs,flow),[],0,sourceSide))
  steps[steps.length-1].operations=[...crossing.map(a=>a.id+' · capacity '+units(a.capacity)),'Cut capacity = '+units(cutCapacity)]
 }
 if(minimum&&delivered<required){
  const result:Solution={status:'infeasible',message:'The network cannot deliver all demand within its capacities.',steps,
   verification:{status:'verified',matches:true,reason:'The augmented cut capacity is smaller than the required supply.'}}
  if(check&&g.arcs.length){
   const lp=await safeCheck(check,makeLP(model,g,true,balance),result,options)
   if(lp?.matches)result.verification!.reason+=' HiGHS also proved infeasibility.'
   else if(lp?.status==='optimal'||lp?.status==='numerical-error')return errorResult('numerical-error','The capacity cut and the independent LP did not agree.',steps)
  }
  return result
 }
 const flows=flow.slice(0,g.arcs.length)
 let limited=false
 if(minimum){
  while(true){
   const before=residual(g.arcs,flows)
   const cycle=negativeCycle(g.size,before)
   if(!cycle)break
   const perUnit=cycle.reduce((sum,edge)=>sum+edge.cost,0)
   if(perUnit>=0)return errorResult('numerical-error','The residual cycle witness failed the negative-cost check.',steps)
   if(exhausted()){limited=true;break}
   const delta=apply(flows,cycle)
   iterations++
   steps.push(flowStep('Cancel negative-cost cycle','Send the bottleneck amount around this residual cycle. Flow balance is unchanged and cost drops by '+delta*(-perUnit)/scale**2+'.',g,g.ids,flows,g.arcs,before,cycle,delta))
  }
 }
 const remaining=residual(g.arcs,flows)
 const actualBalance=netBalance(g.size,g.arcs,flows)
 const valid=g.arcs.every(a=>Number.isSafeInteger(flows[a.index])&&flows[a.index]>=0&&flows[a.index]<=a.capacity)&&
  actualBalance.every((value,i)=>value===(minimum?balance[i]:i===source?delivered:i===sink?-delivered:0))
 if(!valid)return errorResult('numerical-error','Final flow failed exact conservation or capacity checks.',steps)
 if(minimum&&!limited){
  const distances=allPairs(g.size,remaining.map(edge=>({from:edge.from,to:edge.to,weight:edge.cost})))
  if(distances.some((row,i)=>row[i]<0))return errorResult('numerical-error','Independent residual distances found a negative-cost cycle.',steps)
  steps.push(flowStep('Check the residual network','No negative-cost cycle remains. Any feasible change would decompose into residual cycles and cannot lower the total cost.',g,g.ids,flows,g.arcs,remaining,[],0))
 }
 const objective=minimum?g.arcs.reduce((sum,a)=>sum+a.cost*flows[a.index],0)/scale**2:units(delivered)
 const reason=minimum?'Exact flow balances and capacities passed. Independent all-pairs residual distances found no negative-cost cycle.':'Exact flow balances and capacities passed. The maximum flow equals the minimum cut capacity.'
 const result:Solution={
  status:limited?'feasible':'optimal',message:limited?'A feasible flow was found within the selected limit. Minimum cost is unconfirmed.':minimum?'Verified a minimum-cost feasible flow.':'Verified maximum flow and a minimum cut.',
  objective,steps,network:{mode:'flow',selectedEdges:g.arcs.filter(a=>flows[a.index]>0).map(a=>a.id),
   flow:flows.map(units),balances:actualBalance.map(units),volume:units(delivered),
   cut:minimum?undefined:{sourceSide:sourceSide.map(i=>g.ids[i]),edges:crossing.map(a=>a.id),capacity:units(cutCapacity)}},
  verification:limited?{status:'limit',matches:false,reason:'The residual graph still has a negative-cost cycle.'}:{status:'verified',matches:true,reason}
 }
 if(!limited&&check&&g.arcs.length){
  const lp=await safeCheck(check,makeLP(model,g,minimum,balance),{...result,values:flows.map(units)},options)
  if(lp?.matches)result.verification={...lp,reason:reason+' The independent HiGHS LP objective agrees.'}
  else if(lp?.status==='numerical-error'||lp?.status==='infeasible'||lp?.status==='unbounded'){
   result.verification={...lp,matches:false,reason:lp.reason??'The independent LP did not confirm the exact network certificate.'}
   result.status='numerical-error';result.message='Independent LP verification disagreed. Review the certificate before using the flow.'
  }else result.verification!.reason+=' The HiGHS cross-check was unavailable or inconclusive.'
 }
 return result
}

async function safeCheck(check:FlowCheck,model:LP,result:Solution,options:Options):Promise<Verification|undefined>{
 try{return await check(model,result,{...options,method:'two-phase'})}catch{return undefined}
}
