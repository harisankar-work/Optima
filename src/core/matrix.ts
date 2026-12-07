import {EPS,close,conserved,errorResult,sum} from './models'
import type {Assignment,Options,Solution,Trace,Transport} from './models'

type Cell=[number,number]
export function balanced(m:Transport|Assignment){
 const rows=[...(m.kind==='transport'?m.sources:m.agents)]
 const cols=[...(m.kind==='transport'?m.destinations:m.tasks)]
 const supply=m.kind==='transport'?[...m.supply]:rows.map(()=>1)
 const demand=m.kind==='transport'?[...m.demand]:cols.map(()=>1)
 const costs=m.costs.map(r=>[...r])
 const difference=sum(supply)-sum(demand)
 if(difference>EPS){
  cols.push(m.kind==='transport'?'Dummy destination':'Unassigned')
  demand.push(difference)
  costs.forEach(r=>r.push(0))
 }
 if(difference < -EPS){
  rows.push(m.kind==='transport'?'Dummy source':'Vacant task')
  supply.push(-difference)
  costs.push(cols.map(()=>0))
 }
 return {rows,cols,supply,demand,costs}
}

export function hungarian(m:Assignment,opts:Options,exactInteger=false):Solution{
 const start=performance.now()
 const data=balanced(m)
 const {rows,cols,costs}=data
 const n=rows.length
 const sign=m.sense==='max'?-1:1
 const u=Array<number>(n+1).fill(0),v=[...u],p=[...u],way=[...u]
 const steps:Trace[]=[{title:'Square assignment matrix',detail:'Balance the matrix with zero-cost dummy entries when necessary. Prohibited pairings are excluded from augmenting paths.',headers:cols,rows,table:costs.map(r=>r.map(c=>c??Infinity))}]
 const matching=()=>rows.map((_,i)=>cols.map((__,j)=>Number(p[j+1]===i+1)))
 let iterations=0
 for(let i=1;i<=n;i++){
  p[0]=i
  let j0=0
  const distance=u.map(()=>Infinity), used=u.map(()=>false)
  do {
   if(performance.now()-start>opts.seconds*1000)return errorResult('time-limit','The assignment time limit was reached.',steps)
   if(iterations++>=opts.limit)return errorResult('iteration-limit','The assignment search limit was reached.',steps)
   used[j0]=true
   const i0=p[j0]
   let delta=Infinity,j1=0
   for(let j=1;j<=n;j++){
    if(used[j])continue
    const value=costs[i0-1][j-1]
    if(value!==null){
     const reduced=sign*value-u[i0]-v[j]
     if(reduced<distance[j]){distance[j]=reduced;way[j]=j0}
    }
    if(distance[j]<delta){delta=distance[j];j1=j}
   }
   if(!Number.isFinite(delta))return errorResult('infeasible','The available pairings cannot form a complete matching.',steps)
   for(let j=0;j<=n;j++){
    if(used[j]){u[p[j]]+=delta;v[j]-=delta}
    else distance[j]-=delta
   }
   j0=j1
  }while(p[j0]!==0)
  const path:string[]=[]
  do{
   const previous=way[j0]
   p[j0]=p[previous]
   path.push(rows[p[j0]-1]+' → '+cols[j0-1])
   j0=previous
  }while(j0!==0)
  steps.push({title:'Augment matching '+i,detail:'Adjust row and column potentials to open a minimum-slack augmenting path. Every selected edge is tight.',headers:cols,rows,table:matching(),operations:path.reverse()})
 }
 const matrix=matching()
 const objective=sum(matrix.flatMap((r,i)=>r.map((x,j)=>x*(costs[i][j]??0))))
 const dual=sum(u.slice(1))+sum(v.slice(1))
 const dualMatches=exactInteger?sign*objective===dual:close(sign*objective,dual)
 if(!dualMatches||costs.some((r,i)=>r.some((c,j)=>c!==null && u[i+1]+v[j+1]>sign*c+(exactInteger?0:EPS*Math.max(1,Math.abs(c))))))return errorResult('numerical-error','The matching and its dual certificate disagree.',steps)
 steps.push({title:'Verify the matching',detail:'Each row and column has one assignment. The signed assignment total equals the dual potential bound ('+Number(dual.toPrecision(8))+').'})
 return {status:'optimal',message:'An optimal assignment was found.',matrix,objective,steps,rowNames:rows,colNames:cols}
}

export function transportation(m:Transport,opts:Options):Solution{
 const start=performance.now()
 const {rows,cols,costs,supply,demand}=balanced(m)
 const nr=rows.length,nc=cols.length
 const cells:Cell[]=costs.flatMap((r,i)=>r.flatMap((c,j):Cell[]=>c===null?[]:[[i,j]]))
 const cost=([i,j]:Cell)=>costs[i][j] as number
 const matrix=rows.map(()=>cols.map(()=>0))
 const basis=new Set<Cell>()
 const steps:Trace[]=[{title:'Balance the transportation table',detail:rows.length!==m.sources.length||cols.length!==m.destinations.length?'Add a zero-cost dummy row or column to absorb the difference in supply and demand.':'Total supply equals total demand.',headers:cols,rows,table:costs.map(r=>r.map(c=>c??Infinity))}]
 const snap=(title:string,detail:string,pivot?:Cell,operations?:string[])=>steps.push({title,detail,headers:cols,rows,table:matrix.map(r=>[...r]),pivot,operations})
 const s=[...supply],d=[...demand]
 let iterations=0
 const limit=()=>{
  if(performance.now()-start>opts.seconds*1000)return errorResult('time-limit','The transportation time limit was reached.',steps)
  if(iterations++>=opts.limit)return errorResult('iteration-limit','The transportation iteration limit was reached.',steps)
 }
 const allocate=(cell:Cell)=>{
  const [i,j]=cell
  const quantity=Math.min(s[i],d[j])
  s[i]-=quantity;d[j]-=quantity;matrix[i][j]=quantity
  const method=opts.method==='northwest'?'Northwest corner':opts.method==='least-cost'?'Least cost':'Vogel'
  snap(method+' allocation','Ship '+quantity+' from '+rows[i]+' to '+cols[j]+'.',cell)
 }
 if(costs.every(r=>r.every(c=>c!==null))){
  for(;;){
   const open=cells.filter(([i,j])=>s[i]>EPS&&d[j]>EPS)
   if(!open.length)break
   const stopped=limit()
   if(stopped)return stopped
   if(opts.method==='northwest'){allocate(open[0]);continue}
   const cheapest=(list:Cell[])=>[...list].sort((a,b)=>cost(a)-cost(b))
   if(opts.method==='least-cost'){allocate(cheapest(open)[0]);continue}
   const lines=[...rows.map((_,i)=>open.filter(c=>c[0]===i)),...cols.map((_,j)=>open.filter(c=>c[1]===j))]
   const ranked=lines.filter(line=>line.length).map(line=>{
    const order=cheapest(line)
    return {cell:order[0],penalty:order.length===1?Infinity:cost(order[1])-cost(order[0])}
   }).sort((a,b)=>(b.penalty-a.penalty||0)||cost(a.cell)-cost(b.cell))
   allocate(ranked[0].cell)
  }
 }else{
  // A residual-network search avoids greedy dead ends when arcs are prohibited.
  snap('Feasibility search','Prohibited routes require a residual-network flow to construct a feasible initial plan.')
  for(;;){
   const starts=s.flatMap((v,i)=>v>EPS?[i]:[])
   if(!starts.length)break
   const stopped=limit()
   if(stopped)return stopped
   const previous=Array<number>(nr+nc).fill(-1)
   starts.forEach(i=>previous[i]=i)
   const queue=[...starts]
   let end=-1
   for(let k=0;k<queue.length&&end<0;k++){
    const node=queue[k]
    if(node>=nr&&d[node-nr]>EPS){end=node;break}
    const next=node<nr?cells.filter(c=>c[0]===node).map(c=>nr+c[1]):rows.flatMap((_,i)=>matrix[i][node-nr]>EPS?[i]:[])
    next.forEach(j=>{if(previous[j]<0){previous[j]=node;queue.push(j)}})
   }
   if(end<0)return errorResult('infeasible','Prohibited routes prevent supply from meeting all demand.',steps)
   let quantity=d[end-nr],source=end
   while(previous[source]!==source){
    if(source<nr)quantity=Math.min(quantity,matrix[source][previous[source]-nr])
    source=previous[source]
   }
   quantity=Math.min(quantity,s[source])
   s[source]-=quantity;d[end-nr]-=quantity
   for(let node=end;previous[node]!==node;node=previous[node]){
    const from=previous[node]
    if(node>=nr)matrix[from][node-nr]+=quantity
    else matrix[node][from-nr]-=quantity
   }
   snap('Augment feasible flow','Route '+quantity+' additional units using permitted lanes and reverse flow when needed.')
  }
 }

 function path(cell:Cell):Cell[]|undefined{
  const from=cell[0],to=nr+cell[1]
  const previous=new Map<number,{node:number;edge:Cell}>()
  const queue=[from]
  const seen=new Set(queue)
  for(let k=0;k<queue.length;k++){
   const node=queue[k]
   if(node===to){
    const path:Cell[]=[]
    for(let current=to;current!==from;){
     const link=previous.get(current)!
     path.push(link.edge);current=link.node
    }
    return path
   }
   for(const edge of basis){
    const [i,j]=edge
    const next=node===i?nr+j:node===nr+j?i:-1
    if(next<0||seen.has(next))continue
    seen.add(next);queue.push(next);previous.set(next,{node,edge})
   }
  }
 }
 for(;;){
  basis.clear()
  let removedCycle=false
  for(const cell of cells){
   if(matrix[cell[0]][cell[1]]<=EPS)continue
   const chain=path(cell)
   if(!chain){basis.add(cell);continue}
   const diff=cost(cell)+sum(chain.map((c,i)=>(i%2?1:-1)*cost(c)))
   const direction=diff>0?-1:1
   const cycle=[cell,...chain]
   const quantity=Math.min(...cycle.flatMap(([i,j],k)=>(k%2?-direction:direction)<0?[matrix[i][j]]:[]))
   cycle.forEach(([i,j],k)=>{matrix[i][j]+=(k%2?-direction:direction)*quantity})
   removedCycle=true
   snap('Remove a flow cycle','Shift '+quantity+' units around a closed cycle to obtain a basic allocation.')
   break
  }
  if(!removedCycle)break
 }
 cells.forEach(c=>{if(!basis.has(c)&&!path(c))basis.add(c)})
 snap('Initial basic allocation','Zero-volume basic lanes complete the spanning forest where needed.')
 const costScale=Math.max(...cells.map(c=>Math.abs(cost(c))),0)||1
 const stepping=opts.method==='stepping-stone'
 let alternate=false
 for(;;){
  const u=rows.map(()=>NaN),v=cols.map(()=>NaN)
  if(!stepping)rows.forEach((_,i)=>{
   if(Number.isFinite(u[i]))return
   u[i]=0
   for(let changed=true;changed;){
    changed=false
    for(const [a,b] of basis){
     const c=costs[a][b] as number
     if(Number.isFinite(u[a])&&!Number.isFinite(v[b])){v[b]=c-u[a];changed=true}
     else if(Number.isFinite(v[b])&&!Number.isFinite(u[a])){u[a]=c-v[b];changed=true}
    }
   }
  })
  const pricing=cells.flatMap(cell=>{
   if(basis.has(cell))return []
   const chain=path(cell)
   if(!chain)return []
   const [i,j]=cell
   const reduced=stepping?cost(cell)+sum(chain.map((c,k)=>(k%2?1:-1)*cost(c))):cost(cell)-u[i]-v[j]
   return [{cell,chain,reduced}]
  })
  const entering=pricing.find(p=>p.reduced/costScale < -EPS)
  if(!entering){
   alternate=pricing.some(p=>Math.abs(p.reduced/costScale)<=EPS&&p.chain.every(([i,j],k)=>k%2||matrix[i][j]>EPS))
   snap('Optimality test','All permitted nonbasic lanes have nonnegative opportunity costs.')
   break
  }
  const stopped=limit()
  if(stopped)return stopped
  const {cell,chain,reduced}=entering
  const leaving=chain.filter((_,i)=>i%2===0).sort((a,b)=>matrix[a[0]][a[1]]-matrix[b[0]][b[1]]||a[0]-b[0]||a[1]-b[1])[0]
  const quantity=matrix[leaving[0]][leaving[1]]
  const cycle=[cell,...chain]
  const operations=cycle.map(([i,j],k)=>(k%2?'− ':'+ ')+rows[i]+' → '+cols[j])
  cycle.forEach(([i,j],k)=>{matrix[i][j]=Math.max(0,matrix[i][j]+(k%2?-quantity:quantity))})
  basis.delete(leaving);basis.add(cell)
  snap(stepping?'Stepping Stone improvement':'MODI improvement','Opportunity cost '+Number(reduced.toPrecision(6))+' per unit. Shift '+quantity+' units around the alternating cycle.',cell,operations)
 }
 if(matrix.some((r,i)=>!conserved(sum(r),supply[i]))||cols.some((_,j)=>!conserved(sum(matrix.map(r=>r[j])),demand[j])))return errorResult('numerical-error','The allocation failed conservation checks in the original units.',steps)
 const objective=sum(cells.map(c=>matrix[c[0]][c[1]]*cost(c)))
 return {status:'optimal',message:'An optimal shipment plan was found.',matrix,objective,steps,rowNames:rows,colNames:cols,alternate,degenerate:[...basis].some(([i,j])=>matrix[i][j]<=EPS)}
}
