import type {Highs,ModelData,Solution as HighsSolution} from 'highs'
import {sum} from './models'
import type {OptimizationModel as Model,Options,Solution,Verification} from './models'
import {balanced} from './matrix'
import {domainRows} from './integerBounds'

// Bound accumulated rounding by the terms that actually contribute. A global
// coefficient, or a fixed absolute floor, could mask a meaningful residual.
const rounding=64*Number.EPSILON
const magnitude=(terms:number[])=>sum(terms.map(Math.abs))
const agrees=(a:number,b:number,scale:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Number.isFinite(scale)&&Math.abs(a-b)<=rounding*Math.max(Math.abs(a),Math.abs(b),scale)
const originalCosts=(model:Model)=>model.kind==='lp'?model.objective:balanced(model).costs.flatMap(row=>row.flatMap(value=>value===null?[]:[value]))

function binaryScale(values:number[]){
 const max=Math.max(0,...values.map(Math.abs))
 return max===0?1:2**Math.min(1023,Math.floor(Math.log2(max)))
}
export function prepareModel(model:Model,h:Highs):ModelData{
 const infinity=h.infinity
 let columns:number[], rows:number[][], rowLower:number[], rowUpper:number[], maximize=false
 if(model.kind==='lp'){
  columns=model.objective
  rows=model.rows.map(r=>r.a)
  rowLower=model.rows.map(r=>r.op==='<='?-infinity:r.b)
  rowUpper=model.rows.map(r=>r.op==='>='?infinity:r.b)
  maximize=model.sense==='max'
 }else{
  const t=balanced(model)
  const routes=t.costs.flatMap((row,i)=>row.flatMap((cost,j)=>cost===null?[]:[{i,j,cost}]))
  columns=routes.map(r=>r.cost)
  rows=[...t.rows.map((_,i)=>routes.map(r=>Number(r.i===i))),...t.cols.map((_,j)=>routes.map(r=>Number(r.j===j)))]
  rowLower=[...t.supply,...t.demand]
  rowUpper=rowLower
  maximize=model.kind==='assignment'&&model.sense==='max'
 }
 const numCols=columns.length,numRows=rows.length
 const indices:number[]=[], values:number[]=[], starts=[0]
 rows.forEach((row,i)=>{
  // Powers of two keep row scaling exact except at the exponent limits.
  const divisor=binaryScale(row)
  const scaled=row.map(v=>v/divisor)
  const lo=rowLower[i]/divisor,hi=rowUpper[i]/divisor
  const representable=row.every((v,j)=>scaled[j]*divisor===v)&&
   lo*divisor===rowLower[i]&&hi*divisor===rowUpper[i]
  if(representable){rowLower[i]=lo;rowUpper[i]=hi}
  const coefficients=representable?scaled:row
  coefficients.forEach((v,j)=>{if(v!==0){indices.push(j);values.push(v)}})
  starts.push(indices.length)
 })
 const objectiveScale=binaryScale(columns)
 return {numCols,numRows,sense:maximize?h.constants.objectiveSense.maximize:h.constants.objectiveSense.minimize,
  colCost:columns.map(value=>value/objectiveScale),colLower:columns.map(()=>0),colUpper:columns.map((_,i)=>model.kind==='lp'&&model.domains?.[i]==='binary'?1:infinity),integrality:model.kind==='lp'?model.domains?.map(d=>d==='continuous'?h.constants.variableType.continuous:h.constants.variableType.integer):undefined,rowLower,rowUpper,
  matrix:{format:'csr',numCols,numRows,starts,indices,values}}
}

type Decision=Pick<Solution,'values'|'matrix'>
function assess(model:Model,decision:Decision){
 let contributions:number[]
 if(model.kind==='lp'){
  const x=decision.values
  if(!x||x.length!==model.variables.length||x.some((v,i)=>!Number.isFinite(v)||v<0||(model.domains?.[i]&&model.domains[i]!=='continuous'&&!Number.isSafeInteger(v))))return
  for(const row of [...model.rows,...domainRows(model)]){
   const terms=row.a.map((v,i)=>v*x[i])
   const actual=sum(terms)
   if(!agrees(actual,row.b,magnitude(terms))&&!(row.op==='<='?actual<row.b:row.op==='>='&&actual>row.b))return
  }
  contributions=model.objective.map((v,i)=>v*x[i])
 }else{
  const {supply,demand,costs}=balanced(model)
  const x=decision.matrix
  if(!x||x.length!==supply.length||x.some((row,i)=>row.length!==demand.length||!agrees(sum(row),supply[i],magnitude(row))||
   row.some((v,j)=>!Number.isFinite(v)||v<0||(model.kind==='assignment'&&v!==0&&v!==1)||(costs[i][j]===null&&v!==0))))return
  if(demand.some((d,j)=>!agrees(sum(x.map(row=>row[j])),d,d)))return
  contributions=x.flatMap((row,i)=>row.map((v,j)=>v*(costs[i][j]??0)))
 }
 const objective=sum(contributions),scale=magnitude(contributions)
 if(Number.isFinite(objective)&&Number.isFinite(scale))return {objective,scale}
}

function decodeDecision(model:Model,values:Float64Array):Decision{
 if(model.kind==='lp')return {values:Array.from(values)}
 const {costs}=balanced(model)
 let j=0
 return {matrix:costs.map(row=>row.map(cost=>cost===null?0:values[j++]))}
}

function dualCertificate(data:ModelData,rows:Float64Array,objective:number,scale:number,maximize:boolean){
 const matrix=data.matrix
 if(matrix.format!=='csr'||rows.length!==data.numRows)return false
 const direction=maximize?-1:1
 const projections=Array<number>(data.numCols).fill(0)
 const sizes=Array<number>(data.numCols).fill(0)
 const bounds:number[]=[]
 for(let i=0;i<rows.length;i++){
  const price=direction*rows[i]
  if(!Number.isFinite(price))return false
  if(price===0)continue
  const bound=price>0?data.rowLower[i]:data.rowUpper[i]
  if(!Number.isFinite(bound))return false
  bounds.push(price*bound)
  for(let j=matrix.starts[i];j<matrix.starts[i+1];j++){
   const col=matrix.indices[j],term=price*matrix.values[j]
   projections[col]+=term
   sizes[col]+=Math.abs(term)
  }
 }
 // Continuous models have nonnegative columns and no finite column upper bounds.
 // A valid dual must bound every allowed column, even a low-cost unused one.
 if(projections.some((price,j)=>{
  const cost=direction*data.colCost[j]
  return !Number.isFinite(price)||!Number.isFinite(sizes[j])||(price>cost&&!agrees(price,cost,sizes[j]+Math.abs(cost)))
 }))return false
 return agrees(direction*objective,sum(bounds),scale+magnitude(bounds))
}

export function verify(model:Model,result:Solution,options:Options,h:Highs):Verification{
 const statuses=h.constants.modelStatus
 const data=prepareModel(model,h)
 const matrix=data.matrix
 if(matrix.format==='csr'&&Array.from(data.rowLower).some((lower,i)=>matrix.starts[i]===matrix.starts[i+1]&&(lower>0||data.rowUpper[i]<0))){
  return {status:'infeasible',matches:result.status==='infeasible',reason:'An empty constraint row excludes zero.'}
 }
 if(!data.numCols){
  const emptyFeasible=Array.from(data.rowLower).every(v=>v<=0)&&Array.from(data.rowUpper).every(v=>v>=0)
  const matches=emptyFeasible?result.status==='optimal'&&result.objective===0&&assess(model,result)?.objective===0:result.status==='infeasible'
  return {status:emptyFeasible?'optimal':'infeasible',matches,reason:'No permitted lanes. The row bounds determine feasibility directly.'}
 }
 const costs=originalCosts(model)
 const divisor=binaryScale(costs)
 if(costs.some((cost,j)=>data.colCost[j]*divisor!==cost)){
  return {status:'numerical-error',matches:false,reason:'Scaling the objective would discard nonzero information. Rescale the objective before using this result.'}
 }
 const start=performance.now()
 const run=(input:ModelData)=>h.withModel(input,instance=>{
  instance.options.set({output_flag:false,time_limit:Math.max(0,options.seconds-(performance.now()-start)/1000),simplex_iteration_limit:options.limit,allow_unbounded_or_infeasible:false,mip_rel_gap:0,mip_abs_gap:0,mip_max_nodes:options.limit})
  instance.run()
  const code=instance.getModelStatus()
  return {code,solution:code===statuses.optimal?instance.getSolution():undefined}
 })
 const primary=run(data)
 let code=primary.code
 if(code===statuses.unboundedOrInfeasible&&data.integrality){
  // An integer-feasible anchor plus an unbounded rational LP ray proves MIP unboundedness.
  const feasibility=run({...data,colCost:Array<number>(data.numCols).fill(0)})
  if(feasibility.code===statuses.infeasible)code=statuses.infeasible
  else if(feasibility.code===statuses.optimal){
   const relaxation=run({...data,integrality:undefined})
   if(relaxation.code===statuses.unbounded)code=statuses.unbounded
  }
 }
 if(code===statuses.optimal&&primary.solution){
  const independent=assess(model,decodeDecision(model,primary.solution.colValue))
  const educational=assess(model,result)
  const objective=independent?.objective
  const fail=(reason:string):Verification=>({status:'numerical-error',matches:false,objective,reason})
  if(!independent||!educational||result.status!=='optimal'||result.objective===undefined||
   !agrees(result.objective,educational.objective,educational.scale)||
   !agrees(educational.objective,independent.objective,independent.scale+educational.scale)){
   return fail('The candidate and independent solve do not certify the same feasible objective in the original units.')
  }
  const discrete=model.kind==='lp'&&model.domains?.some(d=>d!=='continuous')
  if(discrete){
   const hasSmallTerms=(values:ArrayLike<number>)=>Array.from(values).some(v=>v!==0&&Math.abs(v)<1e-9)
   if(hasSmallTerms(data.colCost)||hasSmallTerms(data.matrix.values)||Array.from(data.rowLower).concat(Array.from(data.rowUpper)).some(bound=>bound!==0&&Number.isFinite(bound)&&Math.abs(bound)<1e-9)){
    return fail('The mixed-integer model has scaled terms below the reliable verification range. Rescale the model before relying on the objective.')
   }
  }else{
   const maximize=model.kind!=='transport'&&model.sense==='max'
   if(!dualCertificate(data,primary.solution.rowDual,independent.objective/divisor,independent.scale/divisor,maximize)){
    return fail('HiGHS did not provide a dual bound that verifies optimality at the original numerical scale.')
   }
  }
  return {status:'optimal',matches:true,objective}
 }
 const status=code===statuses.infeasible?'infeasible':code===statuses.unbounded?'unbounded':code===statuses.timeLimit?'time-limit':code===statuses.iterationLimit?'iteration-limit':'unconfirmed'
 return {status,matches:(status==='infeasible'||status==='unbounded')&&status===result.status}
}
