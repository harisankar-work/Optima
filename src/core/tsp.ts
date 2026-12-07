import {errorResult,tspLimits} from './models'
import type {BranchNode,LP,Options,Solution,Trace,TSP,TSPReport,Verification} from './models'
import {hungarian} from './matrix'
import {units} from './networkGraph'
import {tourCost,tspCosts} from './tspCosts'

type Route={path:number[];cost:number}
type Stop='iteration-limit'|'time-limit'
type Check=(model:LP,result:Solution,options:Options)=>Promise<Verification>
type Search={best?:Route; stop?:Stop; tree?:BranchNode[]}

function budget(options:Options,multiplier=1,deadline=performance.now()+options.seconds*1000){
 let count=0, stopped:Stop|undefined
 return {
  take(){
   if(stopped)return false
   if(performance.now()>=deadline)stopped='time-limit'
   else if(count>=options.limit*multiplier)stopped='iteration-limit'
   else count++
   return !stopped
  },
  get stopped(){return stopped},
  get count(){return count}
 }
}
type Budget=ReturnType<typeof budget>
const pretty=(cost:number)=>Number.isFinite(cost)?String(units(cost)):'prohibited'

function verifiedRoute(costs:number[][],start:number,path:number[]){
 if(path.length!==costs.length+1||path[0]!==start||path.at(-1)!==start||
  new Set(path.slice(0,-1)).size!==costs.length||path.some(i=>!Number.isInteger(i)||i<0||i>=costs.length))return
 const sum=tourCost(costs,path)
 return Number.isSafeInteger(sum)?{cost:sum,path}:undefined
}

function rotate(path:number[],start:number){
 const cities=path.slice(0,-1),index=cities.indexOf(start)
 return [...cities.slice(index),...cities.slice(0,index),start]
}

function nearest(costs:number[][],start:number,labels:string[],steps?:Trace[],work?:Budget):Route|undefined{
 const path=[start],unused=new Set(costs.map((_,i)=>i).filter(i=>i!==start))
 let current=start
 while(unused.size){
  if(work&&!work.take())return
  const candidates=[...unused].filter(to=>Number.isFinite(costs[current][to])).sort((a,b)=>costs[current][a]-costs[current][b]||a-b)
  const next=candidates[0]
  if(next===undefined){
   steps?.push({title:'No permitted continuation',detail:'The partial tour cannot reach any unvisited city by a permitted edge.',tour:path.map(i=>labels[i])})
   return
  }
  path.push(next)
  steps?.push({title:'Visit '+labels[next],detail:'Choose the cheapest permitted edge from the current city to an unvisited city.',operations:candidates.map(to=>labels[current]+' → '+labels[to]+' · '+pretty(costs[current][to])),tour:path.map(i=>labels[i])})
  unused.delete(next);current=next
 }
 if(!Number.isFinite(costs[current][start])){
  steps?.push({title:'Return edge is prohibited',detail:'This greedy attempt reached every city but cannot close the tour.',tour:path.map(i=>labels[i])})
  return
 }
 const result=verifiedRoute(costs,start,[...path,start])
 if(result)steps?.push({title:'Close the tour',detail:'Return to the start with cost '+pretty(costs[current][start])+'.',tour:result.path.map(i=>labels[i])})
 return result
}

function insert(costs:number[][],start:number,labels:string[],steps:Trace[],work:Budget):Route|undefined{
 const unused=new Set(costs.map((_,i)=>i).filter(i=>i!==start))
 const seeds=[...unused].filter(i=>Number.isFinite(costs[start][i]+costs[i][start]))
 seeds.sort((a,b)=>costs[start][a]+costs[a][start]-costs[start][b]-costs[b][start]||a-b)
 if(!seeds.length){
  steps.push({title:'No two-city seed',detail:'Cheapest insertion requires a permitted initial two-city cycle containing the starting city.'})
  return
 }
 const path=[start,seeds[0],start]
 unused.delete(seeds[0])
 steps.push({title:'Choose an initial cycle',detail:'Use the cheapest permitted out-and-back pair through the start.',operations:seeds.map(i=>labels[i]+' · '+pretty(costs[start][i]+costs[i][start])),tour:path.map(i=>labels[i])})
 while(unused.size){
  let best={delta:Infinity,position:0,city:-1}
  for(const city of unused)for(let i=1;i<path.length;i++){
   if(!work.take())return
   const delta=costs[path[i-1]][city]+costs[city][path[i]]-costs[path[i-1]][path[i]]
   if(delta<best.delta)best={delta,position:i,city}
  }
  if(best.city<0){
   steps.push({title:'No permitted insertion',detail:'None of the remaining cities can replace a current edge with two permitted edges.',tour:path.map(i=>labels[i])})
   return
  }
  const {city,position,delta}=best, before=path[position-1],after=path[position]
  path.splice(position,0,city);unused.delete(city)
  steps.push({title:'Insert '+labels[city],detail:'Select the lowest incremental cost across all cities and insertion positions.',
   operations:[labels[before]+' → '+labels[city]+' → '+labels[after]+': '+pretty(costs[before][city])+' + '+pretty(costs[city][after])+' − '+pretty(costs[before][after])+' = '+pretty(delta)],tour:path.map(i=>labels[i])})
 }
 return verifiedRoute(costs,start,path)
}

function improve(costs:number[][],initial:Route,labels:string[],steps:Trace[],history:TSPReport['history'],work:Budget){
 let best=initial
 while(true){
  let next:Route|undefined,move:[number,number]|undefined
  for(let a=1;a<best.path.length-2;a++)for(let b=a+1;b<best.path.length-1;b++){
   if(!work.take())return best
   const path=[...best.path.slice(0,a),...best.path.slice(a,b+1).reverse(),...best.path.slice(b+1)]
   const cost=tourCost(costs,path)
   if(cost<(next?.cost??best.cost)){next={path,cost};move=[a,b]}
  }
  if(!next||!move){
   steps.push({title:'No improving reversal',detail:'Every permitted contiguous reversal was evaluated. This is a local result.',tour:best.path.map(i=>labels[i])})
   return best
  }
  const [a,b]=move,old=best
  best=next
  history.push({label:'Improvement '+history.length,cost:units(best.cost)})
  steps.push({title:'Reverse '+labels[old.path[a]]+' through '+labels[old.path[b]],
   detail:'Recalculate the full directed tour, including every reversed edge. Take the strongest improvement in this pass.',
   operations:['Before: '+pretty(old.cost),'After: '+pretty(best.cost),'Improvement: '+pretty(old.cost-best.cost)],tour:best.path.map(i=>labels[i])})
 }
}

function enumerate(costs:number[][],start:number,labels:string[],step:Trace[],work:Budget,seed?:Route):Search{
 let best=seed,count=0
 const path=[start],seen=new Set(path)
 function search(at:number,cost:number){
  if(!work.take())return
  if(path.length===costs.length){
   const total=cost+costs[at][start]
   if(!Number.isFinite(total))return
   count++
   const improved=total<(best?.cost??Infinity)
   if(improved)best={path:[...path,start],cost:total}
   if(step.length<32||improved&&step.length<75)step.push({title:'Evaluate closed tour '+count,detail:improved?'This tour improves the best cost so far.':'This tour does not improve the incumbent.',operations:['Cost = '+pretty(total)],tour:[...path,start].map(i=>labels[i])})
   return
  }
  for(let j=0;j<costs.length&&!work.stopped;j++)if(!seen.has(j)&&Number.isFinite(costs[at][j])){
   path.push(j);seen.add(j);search(j,cost+costs[at][j]);seen.delete(j);path.pop()
  }
 }
 search(start,0)
 step.push({title:'Enumeration progress',detail:'Permitted closed tours evaluated: '+count+'. Expanded prefixes: '+work.count+'.'})
 return {best,stop:work.stopped}
}

function heldKarp(costs:number[][],start:number,labels:string[],steps:Trace[],work:Budget,seed?:Route):Search{
 const others=costs.flatMap((_,i)=>i===start?[]:[i]), n=others.length
 const end=(1<<n)-1, values=new Float64Array((end+1)*n).fill(Infinity)
 const parent=new Int8Array(values.length).fill(-1)
 let best=seed
 const subsets:number[][]=Array.from({length:n+1},()=>[])
 for(let mask=1;mask<=end;mask++){
  let count=0
  for(let bits=mask;bits;bits&=bits-1)count++
  subsets[count].push(mask)
 }
 for(let size=1;size<=n;size++){
  let states=0
  const operations:string[]=[]
  for(const mask of subsets[size])for(let j=0;j<n;j++)if(mask&1<<j){
   if(!work.take())return {best,stop:work.stopped}
   const previous=mask^(1<<j), city=others[j], index=mask*n+j
   if(!previous)values[index]=costs[start][city]
   else for(let i=0;i<n;i++)if(previous&1<<i){
    const candidate=values[previous*n+i]+costs[others[i]][city]
    if(candidate<values[index]){values[index]=candidate;parent[index]=i}
   }
   states++
   if(operations.length<8){
    const members=others.filter((_,i)=>mask&1<<i).map(i=>labels[i])
    const via=parent[index]<0?(previous?'none':labels[start]):labels[others[parent[index]]]
    operations.push('D({'+members.join(', ')+'}, '+labels[city]+') = '+pretty(values[index])+' · via '+via)
   }
   if(mask===end&&values[index]+costs[city][start]<(best?.cost??Infinity)){
    const path:number[]=[]
    let at=j, bits=mask
    while(at>=0){path.unshift(others[at]);const prev=parent[bits*n+at];bits^=1<<at;at=prev}
    best={path:[start,...path,start],cost:values[index]+costs[city][start]}
   }
  }
  steps.push({title:'Subsets of size '+size,detail:'Computed '+states+' states. For each endpoint, minimize the prior subset cost plus the final directed edge. Sampled states are shown.',operations})
 }
 steps.push({title:'Close the best full-subset state',detail:'Add the endpoint-to-start cost for every full-subset endpoint.',
  operations:others.map((city,i)=>labels[city]+': '+pretty(values[end*n+i])+' + '+pretty(costs[city][start])+' = '+pretty(values[end*n+i]+costs[city][start])),
  tour:best?.path.map(i=>labels[i])})
 return {best}
}

function reduce(rows:number[][]){
 const rowMin=rows.map(row=>Math.min(...row))
 if(rowMin.some(value=>!Number.isFinite(value)))return
 const rowReduced=rows.map((row,i)=>row.map(value=>value-rowMin[i]))
 const colMin=rowReduced[0].map((_,j)=>Math.min(...rowReduced.map(row=>row[j])))
 if(colMin.some(value=>!Number.isFinite(value)))return
 const table=rowReduced.map(row=>row.map((value,j)=>value-colMin[j]))
 return {rowMin,colMin,table,bound:[...rowMin,...colMin].reduce((a,b)=>a+b,0)}
}

function assignmentBound(costs:number[][],rows:number[],cols:number[],labels:string[],options:Options,steps?:Trace[],noReturn?:[number,number]){
 const matrix=rows.map(i=>cols.map(j=>noReturn?.[0]===i&&noReturn[1]===j?Infinity:costs[i][j]))
 const reduction=reduce(matrix)
 if(!reduction){
  steps?.push({title:'Assignment has an empty row or column',detail:'At least one required departure or arrival has no permitted route.'})
  return Infinity
 }
 steps?.push({title:'Row and column reduction',detail:'Subtract each available row minimum, then each column minimum. Their sum is a valid lower bound on every assignment.',
  rows:rows.map(i=>labels[i]),headers:cols.map(i=>labels[i]),table:reduction.table.map(row=>row.map(units)),
  operations:[...reduction.rowMin.map((value,i)=>'Row '+labels[rows[i]]+': subtract '+pretty(value)),
   ...reduction.colMin.map((value,i)=>'Column '+labels[cols[i]]+': subtract '+pretty(value)),'Reduction bound = '+pretty(reduction.bound)]})
 const result=hungarian({kind:'assignment',name:'Tour relaxation',unit:'',sense:'min',agents:rows.map(i=>labels[i]),tasks:cols.map(i=>labels[i]),
  costs:reduction.table.map(row=>row.map(value=>Number.isFinite(value)?value:null))},{method:'hungarian',limit:500,seconds:options.seconds},true)
 if(result.status==='infeasible'){
  steps?.push({title:'No complete assignment',detail:'The permitted departures and arrivals have no perfect matching, so this branch cannot close.'})
  return Infinity
 }
 const bound=result.status==='optimal'?reduction.bound+result.objective!:reduction.bound
 const selected=result.matrix?.flatMap((row,i)=>row.flatMap((value,j)=>value?[labels[rows[i]]+' → '+labels[cols[j]]]:[]))
 steps?.push({title:'Assignment relaxation',detail:result.status==='optimal'?'The exact assignment bound includes the reduction and minimum reduced matching. An assignment can contain disjoint cycles, so it is only a tour lower bound.':'The matching search did not finish. Use the valid reduction bound.',
  operations:[...(selected??[]),'Lower bound = '+pretty(bound)]})
 return bound
}

function branch(costs:number[][],start:number,labels:string[],steps:Trace[],work:Budget,options:Options,root:number,seed?:Route):Search{
 let best=seed
 const stack=[{path:[start],remaining:costs.flatMap((_,i)=>i===start?[]:[i]),cost:0,parent:undefined as number|undefined}]
 const tree:BranchNode[]=[]
 while(stack.length){
  if(!work.take())break
  const item=stack.pop()!,at=item.path.at(-1)!
  const condition=item.path.map(i=>labels[i]).join(' → ')
  const node:BranchNode={id:tree.length+1,parent:item.parent,depth:item.path.length-1,condition,status:'branched'}
  tree.push(node)
  if(!item.remaining.length){
   const cost=item.cost+costs[at][start]
   node.status=!Number.isFinite(cost)?'infeasible':cost<(best?.cost??Infinity)?'incumbent':'pruned'
   if(node.status==='incumbent')best={path:[...item.path,start],cost}
   if(Number.isFinite(cost))node.bound=units(cost)
  }else{
   const lower=item.parent===undefined?root:assignmentBound(costs,[at,...item.remaining],[...item.remaining,start],labels,options,undefined,[at,start])
   const bound=item.cost+lower
   if(Number.isFinite(bound))node.bound=units(bound)
   if(!Number.isFinite(bound))node.status='infeasible'
   else if(bound>=(best?.cost??Infinity))node.status='pruned'
   else{
    const candidates=item.remaining.filter(to=>Number.isFinite(costs[at][to])).sort((a,b)=>costs[at][b]-costs[at][a]||b-a)
    for(const to of candidates)stack.push({path:[...item.path,to],remaining:item.remaining.filter(j=>j!==to),cost:item.cost+costs[at][to],parent:node.id})
   }
  }
  if(steps.length<90||node.status==='incumbent')steps.push({title:'Search node '+node.id+' · '+node.status,
   detail:node.status==='pruned'?'The bound or completed route cannot improve the incumbent.':node.status==='infeasible'?'This prefix cannot complete a permitted tour.':node.status==='incumbent'?'A complete permitted tour improves the incumbent.':'Branch on the next unvisited city using permitted edges.',
   operations:[condition,'Prefix cost = '+pretty(item.cost),...(node.bound===undefined?[]:['Bound = '+node.bound])],tour:item.path.map(i=>labels[i])})
 }
 if(stack.length)steps.push({title:'Search stopped with open branches',detail:stack.length+' pending prefixes were left unexplored. A feasible incumbent does not prove optimality.'})
 return {best,stop:work.stopped,tree}
}

function mip(model:TSP,costs:number[][],start:number,best?:Route){
 const n=costs.length
 const arcs=costs.flatMap((row,i)=>row.flatMap((value,j)=>Number.isFinite(value)?[{i,j,value}]:[]))
 const order=model.cities.flatMap((_,i)=>i===start?[]:[i])
 const variables=[...arcs.map(a=>'Edge '+a.i+'_'+a.j),...order.map(i=>'Order '+i)]
 const row=(fn:(a:(typeof arcs)[number])=>number,rank?:(i:number)=>number)=>[...arcs.map(fn),...order.map(i=>rank?.(i)??0)]
 const rows:LP['rows']=model.cities.flatMap((city,i)=>[
  {label:'Depart '+city.id,a:row(a=>Number(a.i===i)),op:'=',b:1},
  {label:'Arrive '+city.id,a:row(a=>Number(a.j===i)),op:'=',b:1}
 ])
 for(const i of order)rows.push({label:'Order bound '+i,a:row(()=>0,j=>Number(j===i)),op:'<=',b:n-2})
 for(const a of arcs)if(a.i!==start&&a.j!==start)rows.push({
  label:'No subtour '+a.i+'_'+a.j,a:row(b=>b===a?n-1:0,i=>Number(i===a.i)-Number(i===a.j)),op:'<=',b:n-2
 })
 const lp:LP={kind:'lp',sense:'min',name:model.name,unit:model.unit,variables,rows,
  objective:[...arcs.map(a=>units(a.value)),...order.map(()=>0)],domains:[...arcs.map(()=>'binary' as const),...order.map(()=>'continuous' as const)]}
 const values=best?[...arcs.map(a=>Number(best.path[best.path.indexOf(a.i)+1]===a.j)),...order.map(i=>best.path.indexOf(i)-1)]:undefined
 return {lp,values,subtourRows:rows.length-2*n-order.length}
}

export async function solveTSP(model:TSP,options:Options,check?:Check):Promise<Solution>{
 const costs=tspCosts(model),n=costs.length,labels=model.cities.map(city=>city.id),start=labels.indexOf(model.start)
 const method=options.method
 const exact=method==='tsp-enumeration'||method==='held-karp'||method==='tsp-branch'
 const limit=method==='tsp-enumeration'?tspLimits.enumeration:method==='held-karp'?tspLimits.heldKarp:tspLimits.branch
 if(exact&&n>limit)return errorResult('unsupported','This exact algorithm supports at most '+limit+' cities. Select a documented method for this size.')
 const deadline=performance.now()+options.seconds*1000
 const work=budget(options,method==='tsp-enumeration'?512:method==='held-karp'||method==='two-opt'||method==='cheapest-insertion'?256:method==='multi-start'?n:1,deadline)
 const steps:Trace[]=[],history:TSPReport['history']=[]
 const all=labels.map((_,i)=>i)
 const lower=assignmentBound(costs,all,all,labels,options,steps)
 let search:Search={},initial:Route|undefined,reference:number|undefined
 if(exact){
  const seed=Number.isFinite(lower)?nearest(costs,start,labels):undefined
  if(seed)steps.push({title:'Initial incumbent',detail:'A nearest-neighbour tour supplies an initial upper bound. The selected exact search still runs.',tour:seed.path.map(i=>labels[i]),operations:['Cost = '+pretty(seed.cost)]})
  if(Number.isFinite(lower)){
   if(method==='tsp-enumeration')search=enumerate(costs,start,labels,steps,work,seed)
   else if(method==='held-karp')search=heldKarp(costs,start,labels,steps,work,seed)
   else search=branch(costs,start,labels,steps,work,options,lower,seed)
  }else steps.push({title:'No tour can satisfy the assignment relaxation',detail:'A Hamiltonian cycle requires one permitted departure and arrival per city.'})
 }else{
  if(method==='nearest-neighbour')search.best=nearest(costs,start,labels,steps,work)
  if(method==='cheapest-insertion')search.best=insert(costs,start,labels,steps,work)
  if(method==='multi-start'||method==='two-opt'){
   for(const first of [start,...all.filter(i=>i!==start)]){
    const trial=nearest(costs,first,labels,undefined,work)
    if(trial&&trial.cost<(search.best?.cost??Infinity)){
     search.best={...trial,path:rotate(trial.path,start)}
     history.push({label:'Start '+labels[first],cost:units(trial.cost)})
    }
    steps.push({title:'Try start '+labels[first],detail:trial?'Build one greedy tour, then rotate it to the requested starting city.':'This start did not yield a closed tour.',
     operations:trial?['Cost = '+pretty(trial.cost)]:[],tour:trial?.path.map(i=>labels[i])})
    if(work.stopped)break
   }
   if(method==='two-opt'&&search.best){
    initial=search.best
    history.length=0;history.push({label:'Initial tour',cost:units(initial.cost)})
    if(!work.stopped)search.best=improve(costs,initial,labels,steps,history,work)
   }
  }
  search.stop=work.stopped
  if(search.best&&n<=9&&!search.stop){
   const comparison=heldKarp(costs,start,labels,[],budget(options,256,deadline))
   if(!comparison.stop&&comparison.best){
    reference=comparison.best.cost
    steps.push({title:'Independent exact comparison',detail:'A separate Held–Karp solve completed for this small instance. The selected method still reports its heuristic tour.',operations:['Exact cost = '+pretty(reference)]})
   }
  }
 }
 const best=search.best&&verifiedRoute(costs,start,search.best.path)
 if(search.best&&(!best||best.cost!==search.best.cost))return errorResult('numerical-error','The tour failed independent route validation or cost recomputation.',steps)
 if(best&&(lower>best.cost||reference!==undefined&&reference>best.cost))return errorResult('numerical-error','A feasible tour conflicts with the independently computed bound.',steps)
 if(!best&&!exact&&!search.stop&&Number.isFinite(lower))return errorResult('unconfirmed','The heuristic did not find a closed tour. Feasibility is undetermined.',steps)
 const proven=exact&&!search.stop
 const report:TSPReport={route:best?.path.map(i=>labels[i]),segments:best?.path.slice(1).map((j,index)=>{
  const i=best.path[index]
  return {from:labels[i],to:labels[j],cost:units(costs[i][j])}
 }),initial:initial?{route:initial.path.map(i=>labels[i]),cost:units(initial.cost)}:undefined,history,termination:search.stop}
 const validBound=proven&&best?best.cost:reference??lower
 if(Number.isFinite(validBound)){
  report.lowerBound=units(validBound)
  if(best){report.gap=units(best.cost-validBound);if(validBound!==0)report.relativeGap=100*(best.cost-validBound)/Math.abs(validBound)}
 }
 if(reference!==undefined)report.exactReference=units(reference)
 const status=search.stop??(proven?(best?'optimal':'infeasible'):best?'feasible':'infeasible')
 const certified=proven||!Number.isFinite(lower)
 let verification:Verification={status:certified?'verified':best?'feasible':'unconfirmed',matches:certified,
  reason:best?'Checked every permitted edge, each city’s single visit, return to the start and the sum of original tour costs.':certified?'An exact search or the assignment relaxation excluded a closed tour.':'The search did not produce a closed tour within its explored states.'}
 if(proven&&check&&performance.now()<deadline){
  const {lp,values,subtourRows}=mip(model,costs,start,best)
  steps.push({title:'Independent HiGHS subtour elimination',detail:'Binary edges enforce one arrival and departure per city. For a selected link away from the start, its destination order must increase. Summing these inequalities around any subtour is impossible.',
   operations:[lp.domains!.filter(domain=>domain==='binary').length+' binary edge variables',subtourRows+' order inequalities between non-start cities']})
  try{
   const comparison=await check(lp,{status,message:'Validate the exact tour independently.',steps:[],values,objective:best&&units(best.cost)},{...options,method:'branch-bound',seconds:Math.max(.001,(deadline-performance.now())/1000)})
   if(comparison.matches)verification={...comparison,reason:(verification.reason??'')+' HiGHS independently confirmed the exact result.'}
   else if(['optimal','infeasible','unbounded','numerical-error'].includes(comparison.status))
    return {
     status:'numerical-error',message:'The independent HiGHS MIP did not confirm the result.',steps,tree:search.tree,
     tsp:{...report,lowerBound:undefined,gap:undefined,relativeGap:undefined},verification:comparison
    }
   else verification.reason+=' The HiGHS MIP check was inconclusive: '+comparison.status+'.'
  }catch{verification.reason+=' The HiGHS MIP check was unavailable.'}
 }else if(proven)verification.reason+=' The HiGHS MIP was not run.'
 const message=search.stop?best?'The search reached its limit. The best feasible incumbent is shown.':'The search reached its limit before finding a closed tour.':
  status==='optimal'?'Exact search certified a minimum-cost closed tour.':status==='infeasible'?'No permitted Hamiltonian cycle exists.':'A feasible heuristic tour was found. Global optimality is not asserted.'
 return {status,message,objective:best&&units(best.cost),steps,tree:search.tree,tsp:report,verification}
}
