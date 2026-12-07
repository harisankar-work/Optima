import {errorResult} from './models'
import type {LP,Network,Options,Solution,Trace,Verification} from './models'
import {allPairs,findPath,graph,reachable,units} from './networkGraph'
import type {Arc,Graph} from './networkGraph'

export type FlowCheck=(model:LP,result:Solution,options:Options)=>Promise<Verification>

const costLabel=(value:number)=>Number.isFinite(value)?String(units(value)):'∞'
function distanceStep(g:Graph,title:string,detail:string,distances:number[],operations:string[],activeNodes:number[],activeEdges:string[],visited?:number[]):Trace{
 return {title,detail,headers:['Distance'],rows:g.labels,table:distances.map(d=>[units(d)]),operations,
  network:{activeNodes:activeNodes.map(i=>g.ids[i]),activeEdges,visited:visited?.map(i=>g.ids[i])}}
}

function dijkstra(g:Graph,steps:Trace[]){
 const distance=g.ids.map((_,i)=>i===g.source?0:Infinity)
 const visited=new Set<number>()
 while(true){
  let node=-1
  for(const [i,value] of distance.entries())if(!visited.has(i)&&value<(node<0?Infinity:distance[node]))node=i
  if(node<0)break
  visited.add(node)
  const operations:string[]=[]
  for(const arc of g.outgoing[node]){
   const trial=distance[node]+arc.weight, previous=distance[arc.to]
   if(trial<previous)distance[arc.to]=trial
   operations.push(arc.id+' · '+g.ids[arc.to]+': '+costLabel(distance[node])+' + '+costLabel(arc.weight)+' = '+costLabel(trial)+(trial<previous?' replaces '+costLabel(previous):' keeps '+costLabel(previous)))
  }
  steps.push(distanceStep(g,'Settle '+g.ids[node],'The smallest unsettled distance is final because all weights are nonnegative. Try each outgoing edge.',distance,operations,[node],g.outgoing[node].map(a=>a.id),[...visited]))
 }
 return distance
}

function bellman(g:Graph,source:number,steps?:Trace[]){
 let distance=g.ids.map((_,i)=>i===source?0:Infinity)
 for(let pass=1;pass<g.size;pass++){
  const next=[...distance], operations:string[]=[]
  const evaluated:Arc[]=[]
  for(const arc of g.oriented){
   if(distance[arc.from]===Infinity)continue
   const trial=distance[arc.from]+arc.weight, previous=next[arc.to]
   if(trial<previous)next[arc.to]=trial
   if(steps){evaluated.push(arc);operations.push(arc.id+' · '+g.ids[arc.from]+' → '+g.ids[arc.to]+': '+costLabel(distance[arc.from])+' + '+costLabel(arc.weight)+' = '+costLabel(trial)+(trial<previous?' replaces '+costLabel(previous):' keeps '+costLabel(previous)))}
  }
  steps?.push(distanceStep(g,'Relaxation pass '+pass,'Use only distances from the prior pass. Each pass allows one more edge on a source path.',next,operations,[],evaluated.map(arc=>arc.id),next.flatMap((d,i)=>Number.isFinite(d)?[i]:[])))
  const stable=next.every((value,i)=>value===distance[i])
  distance=next
  if(stable)break
 }
 const relaxable=g.oriented.filter(arc=>distance[arc.from]+arc.weight<distance[arc.to])
 const affected=reachable(relaxable.map(arc=>arc.to),g.outgoing.map(row=>row.map(arc=>arc.to)))
 steps?.push(distanceStep(g,'Check for negative cycles','A further improvement after at most n − 1 edges identifies reachable negative-cycle influence. Follow outgoing links to mark affected destinations.',distance,relaxable.map(arc=>arc.id+' can still improve '+g.ids[arc.to]),[...affected],relaxable.map(arc=>arc.id)))
 return distance.map((value,i)=>affected.has(i)?-Infinity:value)
}

function floyd(g:Graph,steps?:Trace[]){
 const distance=allPairs(g.size,g.oriented,steps?(k,table,changes)=>steps.push({
  title:'Allow '+g.ids[k]+' as an intermediate node',
  detail:'Compare the previous distance i → j with the sum of the previous distances i → k and k → j.',
  headers:g.ids,rows:g.labels,table:table.map(row=>row.map(units)),
  operations:changes.map(([i,j,old,value])=>g.ids[i]+' → '+g.ids[j]+': '+costLabel(old)+' becomes '+costLabel(value)),
  network:{activeNodes:[g.ids[k]],visited:g.ids.slice(0,k+1)}
 }):undefined)
 const negative=g.ids.flatMap((_,i)=>distance[i][i]<0?[i]:[])
 const result=distance.map((row,i)=>row.map((value,j)=>negative.some(k=>distance[i][k]<Infinity&&distance[k][j]<Infinity)?-Infinity:value))
 steps?.push({title:'Final all-pairs distances',detail:'A negative diagonal identifies a negative cycle. A pair is unbounded only if its route can reach that cycle and continue to the destination.',headers:g.ids,rows:g.labels,table:result.map(row=>row.map(units)),network:{activeNodes:negative.map(i=>g.ids[i])}})
 return result
}

function exhaustivePath(g:Graph,target:number){
 if(g.size>8||g.oriented.length>24)return undefined
 let best=Infinity, expansions=0
 function visit(node:number,used:Set<number>,distance:number){
  if(++expansions>20000)return
  if(node===target){best=Math.min(best,distance);return}
  used.add(node)
  for(const arc of g.outgoing[node])if(!used.has(arc.to))visit(arc.to,used,distance+arc.weight)
  used.delete(node)
 }
 visit(g.source,new Set(),0)
 return expansions<=20000?best:undefined
}

function shortest(g:Graph,method:Options['method']):Solution{
 if(method==='dijkstra'&&g.arcs.some(arc=>arc.weight<0))
  return errorResult('unsupported','Dijkstra requires nonnegative weights. Choose Bellman–Ford or Floyd–Warshall.')
 const steps:Trace[]=[]
 const matrix=method==='floyd-warshall'?floyd(g,steps):undefined
 const distances=matrix?.[g.source]??(method==='dijkstra'?dijkstra(g,steps):bellman(g,g.source,steps))
 const verifyRows=matrix?
  matrix.every((row,i)=>bellman(g,i).every((d,j)=>d===row[j])):
  floyd(g)[g.source].every((d,i)=>d===distances[i])
 const target=distances[g.target]
 const path=Number.isFinite(target)?findPath(g.size,g.source,g.target,g.oriented.filter(arc=>
  Number.isFinite(distances[arc.from])&&distances[arc.from]+arc.weight===distances[arc.to])).path:undefined
 const enumerated=target===-Infinity?undefined:exhaustivePath(g,g.target)
 const checked=verifyRows&&(enumerated===undefined||enumerated===target)&&
  (!Number.isFinite(target)||Boolean(path&&path.reduce((sum,arc)=>sum+arc.weight,0)===target))
 const status=!checked?'numerical-error':target===-Infinity?'unbounded':target===Infinity?'unreachable':'optimal'
 const ids=path?[g.ids[g.source],...path.map(arc=>g.ids[arc.to])]:undefined
 const edges=path?.map(arc=>arc.id)??[]
 steps.push(distanceStep(g,'Source-to-destination result','Read the final distance and follow the edges that reproduce it. Infinite distances represent unreachable or negative-cycle-affected destinations.',distances,ids?[ids.join(' → ')]:[],[g.source,g.target],edges))
 return {status,message:status==='optimal'?'Verified a shortest route.':status==='unreachable'?'The destination cannot be reached from the source.':status==='unbounded'?'A reachable negative cycle can feed the destination. No finite shortest distance exists.':'Independent shortest-path checks did not agree.',
  objective:status==='optimal'?units(target):undefined,steps,
  network:{mode:'path',selectedEdges:edges,path:ids,distances:distances.map(units),affected:g.ids.filter((_,i)=>distances[i]===-Infinity)},
  verification:{status:checked?'verified':'disagreement',matches:checked,reason:'Compared independent shortest-path methods'+(enumerated!==undefined?' and exhaustive simple-route enumeration.':'.')}}
}

function forest(g:Graph,method:'prim'|'kruskal',steps?:Trace[]){
 const sorted=[...g.arcs].sort((a,b)=>a.weight-b.weight||a.index-b.index)
 const chosen:Arc[]=[]
 if(method==='kruskal'){
  const group=g.ids.map((_,i)=>i)
  const rejected:string[]=[]
  for(const arc of sorted){
   const from=group[arc.from], to=group[arc.to]
   const joins=from!==to
   if(joins){chosen.push(arc);for(let i=0;i<group.length;i++)if(group[i]===to)group[i]=from}
   else rejected.push(arc.id)
   steps?.push({title:(joins?'Select ':'Reject ')+arc.id,
    detail:joins?'This is the cheapest remaining edge connecting separate components.':'Both endpoints already share a component. Adding the edge would create a cycle.',
    operations:[g.ids[arc.from]+' — '+g.ids[arc.to]+' · weight '+units(arc.weight)],
    network:{activeEdges:[arc.id],selectedEdges:chosen.map(e=>e.id),rejectedEdges:[...rejected]}})
  }
 }else{
  const visited=new Set<number>()
  let current=g.source
  while(visited.size<g.size){
   visited.add(current)
   steps?.push({title:'Start component at '+g.ids[current],detail:'No edge joins the previous component to an unvisited node. Start a new tree here.',network:{activeNodes:[g.ids[current]],visited:[...visited].map(i=>g.ids[i]),selectedEdges:chosen.map(e=>e.id)}})
   while(true){
    const candidates=sorted.filter(arc=>visited.has(arc.from)!==visited.has(arc.to))
    const arc=candidates[0]
    if(!arc)break
    visited.add(arc.from);visited.add(arc.to);chosen.push(arc)
    steps?.push({title:'Select '+arc.id,detail:'Choose the lightest edge crossing from the grown forest to an unvisited node. More expensive alternatives remain available for later steps.',
     operations:candidates.map((e,i)=>(i===0?'Selected ':'Deferred ')+e.id+' · '+units(e.weight)),
     network:{activeEdges:[arc.id],visited:[...visited].map(i=>g.ids[i]),selectedEdges:chosen.map(e=>e.id)}})
   }
   current=g.ids.findIndex((_,i)=>!visited.has(i))
  }
 }
 return chosen
}

function spanning(g:Graph,method:'prim'|'kruskal'):Solution{
 const steps:Trace[]=[]
 const chosen=forest(g,method,steps), other=forest(g,method==='prim'?'kruskal':'prim')
 const cost=(edges:Arc[])=>edges.reduce((sum,arc)=>sum+arc.weight,0)
 const adjacency:number[][]=g.ids.map(()=>[])
 const undirected=chosen.flatMap(arc=>[arc,{...arc,from:arc.to,to:arc.from}])
 for(const arc of undirected)adjacency[arc.from].push(arc.to)
 const assigned=new Set<number>(), components:string[][]=[]
 for(let i=0;i<g.size;i++)if(!assigned.has(i)){
  const group=[...reachable([i],adjacency)]
  group.forEach(node=>assigned.add(node))
  components.push(group.map(node=>g.ids[node]))
 }
 // A spanning forest is optimal iff no original edge can replace a
 // heavier edge on its unique forest path.
 const exchange=g.arcs.every(arc=>{
  const path=findPath(g.size,arc.from,arc.to,undirected).path
  return path!==undefined&&path.every(edge=>edge.weight<=arc.weight)
 })
 const valid=chosen.length===g.size-components.length&&exchange&&cost(chosen)===cost(other)
 const selectedEdges=chosen.map(arc=>arc.id)
 const name=components.length>1?'Minimum spanning forest':'Minimum spanning tree'
 steps.push({title:name,detail:'The chosen acyclic edges span each original connected component. Every unused edge was checked against the heaviest edge on its tree path.',operations:components.map(group=>group.join(', ')),network:{selectedEdges,rejectedEdges:g.arcs.filter(arc=>!selectedEdges.includes(arc.id)).map(arc=>arc.id)}})
 return {status:valid?'optimal':'numerical-error',message:valid?name+' verified.':'The independent forest checks disagree.',objective:valid?units(cost(chosen)):undefined,steps,
  network:{mode:'forest',selectedEdges,components},verification:{status:valid?'verified':'disagreement',matches:valid,reason:'Checked Prim against Kruskal and tested the spanning forest exchange condition.'}}
}

export async function solveNetwork(model:Network,options:Options,check?:FlowCheck):Promise<Solution>{
 const g=graph(model)
 if(options.method==='prim'||options.method==='kruskal'){
  if(model.directed)return errorResult('unsupported','Spanning trees and forests require an undirected graph.')
  return spanning(g,options.method)
 }
 if(options.method==='max-flow'||options.method==='min-cost-flow'){
  if(!model.directed)return errorResult('unsupported','Flow methods require directed capacity arcs. Add a separate reverse edge when needed.')
  return (await import('./networkFlow')).solveFlow(model,g,options,check)
 }
 return shortest(g,options.method)
}
