import type {Highs,ModelData} from 'highs'
import {close,dot,sum} from './models'
import type {Model,Options,Solution,Verification} from './models'
import {balanced} from './matrix'
import {domainRows} from './integerBounds'

function scaleObjective(model:Model){
 return model.kind==='lp'?(Math.max(...model.objective.map(Math.abs))||1):(Math.max(...model.costs.flat().map(c=>Math.abs(c??0)))||1)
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
 rows.forEach(row=>{
  row.forEach((v,j)=>{if(v!==0){indices.push(j);values.push(v)}})
  starts.push(indices.length)
 })
 const objectiveScale=scaleObjective(model)
 return {numCols,numRows,sense:maximize?h.constants.objectiveSense.maximize:h.constants.objectiveSense.minimize,
  colCost:columns.map(value=>value/objectiveScale),colLower:columns.map(()=>0),colUpper:columns.map((_,i)=>model.kind==='lp'&&model.domains?.[i]==='binary'?1:infinity),integrality:model.kind==='lp'?model.domains?.map(d=>d==='continuous'?h.constants.variableType.continuous:h.constants.variableType.integer):undefined,rowLower,rowUpper,
  matrix:{format:'csr',numCols,numRows,starts,indices,values}}
}

function feasible(model:Model,result:Solution){
 if(model.kind==='lp'){
  const x=result.values
  return x&&x.every((v,i)=>Number.isFinite(v)&&v>=0&&(!model.domains?.[i]||model.domains[i]==='continuous'||Number.isInteger(v)))&&[...model.rows,...domainRows(model)].every(r=>{
   const actual=dot(r.a,x)
   return close(actual,r.b)||(r.op==='<='?actual<r.b:r.op==='>='&&actual>r.b)
  })&&close(dot(model.objective,x),result.objective!)
 }
 const {supply,demand,costs}=balanced(model)
 const x=result.matrix
 return x&&x.every((row,i)=>close(sum(row),supply[i])&&row.every((v,j)=>Number.isFinite(v)&&v>=0&&(model.kind!=='assignment'||v===0||v===1)&&(costs[i][j]!==null||v===0)))&&
 demand.every((d,j)=>close(sum(x.map(r=>r[j])),d))&&close(sum(x.flatMap((r,i)=>r.map((v,j)=>v*(costs[i][j]??0)))),result.objective!)
}

export function verify(model:Model,result:Solution,options:Options,h:Highs):Verification{
 const statuses=h.constants.modelStatus
 const data=prepareModel(model,h)
 if(!data.numCols){
  const emptyFeasible=Array.from(data.rowLower).every(v=>v<=0)&&Array.from(data.rowUpper).every(v=>v>=0)
  const matches=emptyFeasible?result.status==='optimal'&&result.objective===0:result.status==='infeasible'
  return {status:emptyFeasible?'optimal':'infeasible',matches,reason:'No permitted lanes. The row bounds determine feasibility directly.'}
 }
 const start=performance.now()
 const run=(input:ModelData)=>h.withModel(input,instance=>{
  instance.options.set({output_flag:false,time_limit:Math.max(0,options.seconds-(performance.now()-start)/1000),simplex_iteration_limit:options.limit,allow_unbounded_or_infeasible:false,mip_rel_gap:0,mip_abs_gap:0,mip_max_nodes:options.limit})
  instance.run()
  const code=instance.getModelStatus()
  return {code,objective:code===statuses.optimal?instance.getObjectiveValue():undefined}
 })
 const primary=run(data)
 let code=primary.code
 const normalized=primary.objective
 if(code===statuses.unboundedOrInfeasible&&data.integrality){
  // An integer-feasible anchor plus an unbounded rational LP ray proves MIP unboundedness.
  const feasibility=run({...data,colCost:Array<number>(data.numCols).fill(0)})
  if(feasibility.code===statuses.infeasible)code=statuses.infeasible
  else if(feasibility.code===statuses.optimal){
   const relaxation=run({...data,integrality:undefined})
   if(relaxation.code===statuses.unbounded)code=statuses.unbounded
  }
 }
 if(code===statuses.optimal&&normalized!==undefined){
  const objectiveScale=scaleObjective(model)
  const objective=normalized*objectiveScale
  const matches=result.status==='optimal'&&result.objective!==undefined&&close(result.objective/objectiveScale,normalized)&&Boolean(feasible(model,result))
  return {status:'optimal',matches,objective,reason:matches?undefined:'Objective or feasibility disagrees with the independent solve.'}
 }
 const status=code===statuses.infeasible?'infeasible':code===statuses.unbounded?'unbounded':code===statuses.timeLimit?'time-limit':code===statuses.iterationLimit?'iteration-limit':'unconfirmed'
 return {status,matches:(status==='infeasible'||status==='unbounded')&&status===result.status}
}
