import {close,conserved,dot,EPS,errorResult,linearBoundClose} from './models'
import type {LP,Options,Resource,Solution,Trace} from './models'

type Relation=LP['rows'][number]['op']
const flip=(op:Relation):Relation=>op==='='?'=':op==='<='?'>=':'<='
const show=(x:number)=>Number(x.toPrecision(6)).toString()

export function resources(model:LP,values:number[]):Resource[]{
 return model.rows.map(row=>{
  const used=dot(row.a,values)
  return {label:row.label,used,limit:row.b,slack:row.op==='>='?used-row.b:row.b-used,binding:linearBoundClose(row.a,values,used,row.b)}
 })
}

export function dualForm(m:LP){
 const max=m.sense==='max'
 return [
  (max?'Minimize ':'Maximize ')+m.rows.map((r,i)=>show(r.b)+'·y'+(i+1)).join(' + '),
  ...m.variables.map((v,j)=>m.rows.map((r,i)=>show(r.a[j])+'·y'+(i+1)).join(' + ')+' '+(max?'≥':'≤')+' '+show(m.objective[j])+'  ('+v+')'),
  ...m.rows.map((r,i)=>'y'+(i+1)+' '+(r.op==='='?'is unrestricted':(r.op==='<=')===max?'≥ 0':'≤ 0')+'  ('+r.label+')')
 ]
}

export function solveLP(model:LP,opts:Options,trace=true):Solution{
 const {rows,variables,objective,sense}=model
 // Test constant rows exactly before tolerances in the numeric methods.
 const contradiction=rows.find(r=>r.a.every(v=>v===0)&&(r.op==='='?r.b!==0:r.op==='<='?r.b<0:r.b>0))
 if(contradiction)return errorResult('infeasible','The constant row “'+contradiction.label+'” excludes zero.')
 if(opts.method==='graphical')return graphical(model,opts)
 const n=variables.length
 const maximize=sense==='max'?1:-1
 const goalScale=Math.max(...objective.map(Math.abs))||1
 const dual=opts.method==='dual'
 const big=opts.method==='big-m'
 if(dual && (rows.some(r=>r.op!=='<=') || objective.some(c=>maximize*c>0)))return errorResult('invalid','Dual simplex needs ≤ rows and a dual-feasible slack basis. For maximization, objective coefficients must be nonpositive. For minimization, they must be nonnegative.')
 const sign=rows.map(r=>!dual && r.b<0?-1:1)
 const scales=rows.map((r,i)=>sign[i]/(Math.max(...r.a.map(Math.abs))||1))
 const relations=rows.map((r,i)=>sign[i]<0?flip(r.op):r.op)
 if(opts.method==='simplex' && relations.some(op=>op!=='<='))return errorResult('invalid','Standard simplex needs a feasible slack basis. Select Two-Phase Simplex or Symbolic Big M for this model.')
 const headers=[...variables]
 const artificial=new Set<number>()
 const basis:number[]=[]
 const table=rows.map((r,i)=>r.a.map(v=>v*scales[i]))
 const rhs=rows.map((r,i)=>r.b*scales[i])
 const transforms=rows.map((_,i)=>rows.map((__,j):number=>Number(i===j)))
 const steps:Trace[]=trace?[{title:'Original model',detail:'Decision variables are nonnegative. The objective and bounds below are the original units.',headers:[...variables,'Bound'],rows:['Objective',...rows.map(r=>r.label+' '+r.op)],table:[[...objective,0],...rows.map(r=>[...r.a,r.b])]}]:[]
 let active=rows.map((_,i)=>i)
 const addColumn=(header:string,row:number,coefficient:number)=>{
  const col=headers.push(header)-1
  table.forEach((line,i)=>line.push(i===row?coefficient:0))
  return col
 }
 relations.forEach((op,i)=>{
  if(op==='<=')basis[i]=addColumn('s'+(i+1),i,1)
  if(op==='>=')addColumn('u'+(i+1),i,-1)
  if(op!=='<='){
   basis[i]=addColumn('a'+(i+1),i,1)
   artificial.add(basis[i])
  }
 })
 let allowed=headers.map((_,i)=>i)
 let cost=headers.map((_,j)=>j<n?maximize*objective[j]/goalScale:0)
 let penalty=headers.map((_,j)=>artificial.has(j)?-1:0)
 let iterations=0
 const start=performance.now()
 const rc=(c:number[],j:number)=>c[j]-basis.reduce((v,b,i)=>v+c[b]*table[i][j],0)
 // Scale the tolerance by the terms in this column. An unrelated large
 // objective coefficient must not erase an otherwise improving direction.
 const pricingTolerance=(c:number[],j:number)=>64*Number.EPSILON*(Math.abs(c[j])+basis.reduce((v,b,i)=>v+Math.abs(c[b]*table[i][j]),0))
 const score=(c:number[])=>dot(basis.map(b=>c[b]),rhs)
 const snapshot=(title:string,detail:string,pivot?:[number,number],ratios?:Array<number|null>,operations?:string[],symbolic=false)=>{
  if(!trace)return
  steps.push({title,detail,headers:[...allowed.map(j=>headers[j]),'RHS'],rows:[...basis.map(b=>headers[b]),'Cj − Zj'],table:[...table.map((r,i)=>[...allowed.map(j=>r[j]),rhs[i]]),[...allowed.map(j=>rc(cost,j)),score(cost)]],pivot:pivot&&[pivot[0],allowed.indexOf(pivot[1])],ratios,operations,symbolic:symbolic?[...allowed.map(j=>rc(penalty,j)),score(penalty)]:undefined})
 }
 const pivot=(row:number,col:number)=>{
  const p=table[row][col]
  table[row]=table[row].map(v=>v/p)
  rhs[row]/=p
  transforms[row]=transforms[row].map(v=>v/p)
  table.forEach((line,i)=>{
   if(i===row)return
   const factor=line[col]
   if(factor===0)return
   table[i]=line.map((v,j)=>v-factor*table[row][j])
   table[i][col]=0
   rhs[i]-=factor*rhs[row]
   transforms[i]=transforms[i].map((v,j)=>v-factor*transforms[row][j])
  })
  table[row][col]=1
  basis[row]=col
 }
 const limits=()=>{
  if(performance.now()-start>opts.seconds*1000)return errorResult('time-limit','The educational solver reached the time limit.',steps)
  if(iterations>=opts.limit)return errorResult('iteration-limit','The educational solver reached the pivot limit.',steps)
 }
 const run=(symbolic=false):Solution|undefined=>{
  for(;;){
   if(rhs.some(x=>!Number.isFinite(x))||table.some(r=>r.some(x=>!Number.isFinite(x))))return errorResult('numerical-error','The tableau exceeded numerical precision.',steps)
   let row=-1,col=-1
   let ratios:Array<number|null>=[]
   if(dual){
    row=rhs.map((v,i)=>({v,i})).filter(x=>x.v < -EPS).sort((a,b)=>basis[a.i]-basis[b.i])[0]?.i??-1
    if(row<0)return
    let best=Infinity
    allowed.forEach(j=>{
     if(table[row][j]>=-EPS || basis.includes(j))return
     const ratio=rc(cost,j)/table[row][j]
     if(ratio<best-EPS){best=ratio;col=j}
    })
    if(col<0)return errorResult('infeasible','A negative basic value cannot be repaired by any entering column.',steps)
   }else{
    const candidates=allowed.filter(j=>!basis.includes(j))
    if(symbolic){
     col=candidates.find(j=>rc(penalty,j)>EPS)??-1
     if(col<0 && basis.some((b,i)=>artificial.has(b)&&rhs[i]>EPS)){
      return errorResult('infeasible','The symbolic M objective cannot eliminate all artificial variables.',steps)
     }
    }
    if(col<0)col=candidates.find(j=>(!symbolic||Math.abs(rc(penalty,j))<=EPS)&&rc(cost,j)>pricingTolerance(cost,j))??-1
    if(col<0)return
    ratios=table.map((r,i)=>r[col]>EPS?Math.max(0,rhs[i])/r[col]:null)
    let best=Infinity
    ratios.forEach((v,i)=>{
     if(v!==null&&(v<best-EPS || (Math.abs(v-best)<=EPS && (row<0||basis[i]<basis[row])))){best=v;row=i}
    })
    if(row<0)return errorResult('unbounded','The entering variable can improve the objective without a finite leaving bound.',steps)
   }
   const limit=limits()
   if(limit)return limit
   const value=table[row][col]
   const ops=trace?['R'+(row+1)+' ← R'+(row+1)+' / '+show(value),...table.flatMap((r,i)=>i!==row && Math.abs(r[col])>EPS?['R'+(i+1)+' ← R'+(i+1)+' − ('+show(r[col])+') × R'+(row+1)]:[])]:undefined
   snapshot('Pivot '+(++iterations),headers[col]+' enters and '+headers[basis[row]]+' leaves. Pivot element = '+show(value)+'.', [row,col],ratios,ops,symbolic)
   pivot(row,col)
   snapshot('Updated tableau '+iterations,'The pivot column is now a unit column in the leaving row.',undefined,undefined,undefined,symbolic)
  }
 }
 if(artificial.size&&!big)cost=[...penalty]
 snapshot('Initial tableau',dual?'This basis has feasible reduced costs. Repair negative basic values using dual pivots.':artificial.size?(big?'Artificial variables carry a symbolic −M in the maximization objective.':'Phase I maximizes the negative sum of artificial variables.'):'A slack variable is added to every inequality. Select the first improving nonbasic column by Bland’s rule.',undefined,undefined,undefined,big)
 let stopped=run(big)
 if(stopped)return stopped
 if(artificial.size){
  if(basis.some((b,i)=>artificial.has(b)&&rhs[i]>EPS))return errorResult('infeasible','A positive artificial variable remains at the optimum of the feasibility objective.',steps)
  for(let i=basis.length-1;i>=0;i--){
   if(!artificial.has(basis[i]))continue
   const col=allowed.find(j=>!artificial.has(j)&&!basis.includes(j)&&Math.abs(table[i][j])>EPS)
   if(col!==undefined){
    const limit=limits()
    if(limit)return limit
    snapshot('Remove artificial basic variable',headers[col]+' replaces '+headers[basis[i]]+' at zero.',[i,col],undefined,undefined,big)
    pivot(i,col)
    iterations++
   }else{
    table.splice(i,1); rhs.splice(i,1); transforms.splice(i,1); basis.splice(i,1); active.splice(i,1)
   }
  }
  allowed=allowed.filter(j=>!artificial.has(j))
  cost=headers.map((_,j)=>j<n?maximize*objective[j]/goalScale:0)
  penalty=headers.map(()=>0)
  snapshot(big?'Original objective restored':'Phase II begins','Artificial columns are removed and reduced costs are recomputed for the original objective.')
  stopped=run()
  if(stopped)return stopped
 }
 const values=variables.map((_,j)=>Math.max(0,rhs[basis.indexOf(j)]??0))
 const use=resources(model,values)
 if(use.some((r,i)=>!r.binding && (rows[i].op==='='||r.slack<0)))return errorResult('numerical-error','The candidate failed feasibility in the original units.',steps)
 if(!trace)return {status:'optimal',message:'An optimal feasible solution was found.',values,objective:dot(objective,values),steps}
 const reduced=variables.map((_,j)=>maximize*goalScale*rc(cost,j))
 const objectiveRanges=variables.map((_,j)=>{
  const basic=basis.indexOf(j)
  let lower=-Infinity,upper=Infinity
  for(const col of allowed){
   if(basis.includes(col))continue
   const rate=maximize*(Number(col===j)-(basic<0?0:table[basic][col]))
   if(Math.abs(rate)<=EPS)continue
   const bound=-Math.min(0,rc(cost,col))*goalScale/rate
   if(rate>0)upper=Math.min(upper,bound)
   else lower=Math.max(lower,bound)
  }
  return {lower:objective[j]+lower,upper:objective[j]+upper}
 })
 const objectiveValue=dot(objective,values)
 if(!Number.isFinite(objectiveValue))return errorResult('numerical-error','The objective cannot be represented as a finite number.',steps)
 if(active.length===rows.length && !basis.some((b,i)=>rhs[i]<-EPS||artificial.has(b))){
  use.forEach((r,j)=>{
   const direction=transforms.map(t=>t[j]*scales[j])
   let low=-Infinity,high=Infinity
   direction.forEach((d,i)=>{
    if(d>EPS*Math.abs(scales[j]))low=Math.max(low,-Math.max(0,rhs[i])/d)
    if(d< -EPS*Math.abs(scales[j]))high=Math.min(high,-Math.max(0,rhs[i])/d)
   })
   r.shadow=maximize*goalScale*dot(basis.map(b=>cost[b]),direction)
   r.lower=r.limit+low
   r.upper=r.limit+high
  })
 }
 const alternate=allowed.some(j=>!basis.includes(j)&&Math.abs(rc(cost,j))<=pricingTolerance(cost,j) &&
  (j<n || basis.some((b,i)=>b<n&&Math.abs(table[i][j])>EPS)) &&
  table.every((r,i)=>r[j]<=EPS||rhs[i]/r[j]>EPS))
 snapshot('Optimality test','No eligible improvement remains. The displayed decision is feasible in the original model.')
 if(trace)steps.push({title:'Solution in original units',detail:'The total equals the sum of decision quantities multiplied by their objective coefficients.',headers:[...variables,'Objective'],rows:['Solution'],table:[[...values,objectiveValue]]})
 return {status:'optimal',message:'An optimal feasible solution was found.',values,objective:objectiveValue,steps,resources:use,reduced,objectiveRanges,alternate,degenerate:rhs.some(v=>Math.abs(v)<=EPS),dual:dualForm(model),vertices:trace&&n===2?geometry(model).vertices:undefined}
}

export function geometry(m:LP){
 const lines=m.rows.flatMap(r=>{
  const factor=Math.max(...r.a.map(Math.abs))||1
  const a=r.a[0]/factor,b=r.a[1]/factor,c=r.b/factor
  return [...(r.op!=='>='?[[a,b,c]]:[]),...(r.op!=='<='?[[-a,-b,-c]]:[])]
 }).concat([[-1,0,0],[0,-1,0]])
 const feasible=(x:number,y:number,recession=false)=>lines.every(([a,b,c])=>{
  const actual=a*x+b*y,bound=recession?0:c
  return actual<=bound+EPS*Math.max(Math.abs(a*x),Math.abs(b*y),Math.abs(bound))
 })
 const vertices:number[][]=[]
 lines.forEach(([a,b,c],i)=>lines.slice(i+1).forEach(([d,e,f])=>{
  const determinant=a*e-b*d
  if(Math.abs(determinant)<=EPS)return
  const x=(c*e-b*f)/determinant,y=(a*f-c*d)/determinant
  if(feasible(x,y)&&!vertices.some(v=>conserved(v[0],x)&&conserved(v[1],y)))vertices.push([Math.max(0,x),Math.max(0,y)])
 }))
 const directions=[[0,1],[1,0],...lines.flatMap(([a,b])=>Math.abs(a-b)>EPS?[[-b/(a-b),a/(a-b)]]:[])].filter(([x,y])=>x>=-EPS&&y>=-EPS&&feasible(x,y,true))
 return {vertices,directions}
}

function graphical(m:LP,opts:Options):Solution{
 if(m.variables.length!==2)return errorResult('invalid','The graphical method requires exactly two decision variables.')
 const {vertices,directions}=geometry(m)
 const step:Trace={title:'Feasible corner points',detail:'Intersect constraint boundaries and axes. Retain points that satisfy every original constraint.',headers:[...m.variables,'Objective'],rows:vertices.map((_,i)=>'Corner '+(i+1)),table:vertices.map(v=>[...v,dot(m.objective,v)])}
 if(!vertices.length)return errorResult('infeasible','No feasible corner exists in the nonnegative quadrant.',[step])
 const sense=m.sense==='max'?1:-1
 const directionTolerance=(d:number[])=>EPS*d.reduce((total,value,i)=>total+Math.abs(m.objective[i]*value),0)
 if(directions.some(d=>sense*dot(m.objective,d)>directionTolerance(d)))return errorResult('unbounded','A feasible recession direction improves the objective indefinitely.',[step])
 const order=[...vertices].sort((a,b)=>sense*(dot(m.objective,b)-dot(m.objective,a)))
 const values=order[0],objective=dot(m.objective,values)
 const solved=solveLP(m,{...opts,method:'two-phase'})
 // A tie can choose a different point from the tableau’s basis.
 const certificate=solved.status==='optimal'&&solved.values?.every((v,i)=>close(v,values[i]))?solved:undefined
 return {status:'optimal',message:'The best feasible corner optimizes the objective.',values,objective,vertices,resources:certificate?resources(m,values).map((r,i)=>({...r,shadow:certificate.resources?.[i].shadow,lower:certificate.resources?.[i].lower,upper:certificate.resources?.[i].upper})):resources(m,values),reduced:certificate?.reduced,objectiveRanges:certificate?.objectiveRanges,dual:dualForm(m),alternate:order.slice(1).some(v=>close(dot(m.objective,v),objective))||directions.some(d=>Math.abs(dot(m.objective,d))<=directionTolerance(d)),steps:[step,{title:'Optimal corner',detail:'No recession direction improves the objective. Compare the objective values at the feasible vertices to choose an optimum.',headers:[...m.variables,'Objective'],table:[[...values,objective]]}]}
}
