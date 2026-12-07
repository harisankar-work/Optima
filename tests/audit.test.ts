import {beforeAll,describe,expect,it} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {educate} from '../src/core/solve'
import {verify} from '../src/core/verification'
import {makeProject,makeScenario,projectSchema} from '../src/core/storage'
import type {LP,Method,Transport,Assignment} from '../src/core/models'
import {product} from '../src/core/examples'
import {createBackup,importFile} from '../src/core/files'

const settings=(method:Method)=>({method,limit:300,seconds:10})
let highs:Highs
beforeAll(async()=>{highs=await load()})
const row=(label:string,a:number[],op:LP['rows'][number]['op'],b:number)=>({label,a,op,b})
function lp(name:string,objective:number[],rows:LP['rows'],sense:LP['sense']='max'):LP{
 return {kind:'lp',name,unit:'',variables:['x','y'],objective,rows,sense}
}

describe('independent audit fixtures',()=>{
 const cases=[
  {model:lp('LP-01',[3,5],[row('X',[1,0],'<=',4),row('Y',[0,1],'<=',6),row('Capacity',[3,2],'<=',18)]),objective:36,x:[2,6],primal:true},
  {model:lp('LP-02',[3,2],[row('Minimum',[1,1],'>=',4),row('Coverage',[1,3],'>=',6)],'min'),objective:8,x:[0,4]},
  {model:lp('LP-03',[1,1],[row('Maximum',[1,1],'<=',2),row('Minimum',[1,1],'>=',5)]),status:'infeasible'},
  {model:lp('LP-04',[1,1],[row('Difference',[1,-1],'>=',1)]),status:'unbounded'},
  {model:lp('LP-05',[2,2],[row('Maximum',[1,1],'<=',6)]),objective:12,alternate:true,primal:true},
  {model:lp('LP-06',[4,3],[row('Demand',[1,1],'=',5),row('Maximum',[1,0],'<=',3)]),objective:18,x:[3,2]},
  {model:lp('LP-07',[2,1],[row('X',[1,0],'<=',2),row('Y',[0,1],'<=',2),row('Maximum',[1,1],'<=',2)]),objective:4,x:[2,0],primal:true,degenerate:true},
  {model:lp('LP-08',[1,1],[row('Minimum',[-1,0],'<=',-2),row('Maximum',[1,1],'<=',5),row('Y',[0,1],'<=',2)]),objective:5,alternate:true},
  {model:lp('LP-09',[.5,.75],[row('Maximum',[1,1],'<=',8),row('X',[1,0],'<=',6),row('Y',[0,1],'<=',5)]),objective:5.25,x:[3,5],primal:true},
  {model:product,objective:1000,x:[10,20],primal:true}
 ]
 for(const [i,c] of cases.entries()){
  const methods:Method[]=['two-phase','big-m','graphical',...(c.primal?['simplex' as const]:[])]
  for(const method of methods)it('LP-'+String(i+1).padStart(2,'0')+' · '+method,async()=>{
   const result=await educate(c.model,settings(method))
   expect(result.status).toBe(c.status??'optimal')
   if(c.objective!==undefined)expect(result.objective).toBeCloseTo(c.objective,9)
   if(c.x)c.x.forEach((x,j)=>expect(result.values?.[j]).toBeCloseTo(x,9))
   if(c.alternate)expect(result.alternate).toBe(true)
   if(c.degenerate&&method!=='graphical')expect(result.degenerate).toBe(true)
   expect(verify(c.model,result,settings(method),highs).matches).toBe(true)
  })
 }
 const distribution:Transport={kind:'transport',name:'Audit transportation',unit:'',sources:['S1','S2'],destinations:['D1','D2','D3'],supply:[30,40],demand:[20,30,20],costs:[[2,3,1],[5,4,8]]}
 for(const method of ['northwest','least-cost','vogel','stepping-stone'] as const)it('transportation · '+method,async()=>{
  const r=await educate(distribution,settings(method))
  expect(r).toMatchObject({status:'optimal',objective:210,matrix:[[10,0,20],[10,30,0]]})
  expect(verify(distribution,r,settings(method),highs).matches).toBe(true)
 })
 it('Hungarian finds the specified matching',async()=>{
  const model:Assignment={kind:'assignment',name:'Audit assignment',unit:'',agents:['A','B','C'],tasks:['1','2','3'],sense:'min',costs:[[9,2,7],[6,4,3],[5,8,1]]}
  const r=await educate(model,settings('hungarian'))
  expect(r).toMatchObject({status:'optimal',objective:9,matrix:[[0,1,0],[1,0,0],[0,0,1]]})
  expect(verify(model,r,settings('hungarian'),highs).matches).toBe(true)
 })
 it('separates the integer optimum from the continuous relaxation',async()=>{
  const continuous=lp('Audit integer',[5,4],[row('A',[6,4],'<=',24),row('B',[1,2],'<=',6)])
  const integer:LP={...continuous,domains:['integer','integer']}
  const relaxed=await educate(continuous,settings('two-phase'))
  expect(relaxed.status).toBe('optimal')
  expect(relaxed.values?.[0]).toBeCloseTo(3,10)
  expect(relaxed.values?.[1]).toBeCloseTo(1.5,10)
  expect(relaxed.objective).toBeCloseTo(21,10)
  const result=await educate(integer,settings('branch-bound'))
  expect(result).toMatchObject({status:'optimal',values:[4,0],objective:20})
  expect(verify(integer,result,settings('branch-bound'),highs).matches).toBe(true)
 })
})

describe('release-blocking regressions',()=>{
 it('keeps a low-cost decision active when a large objective term is fixed to zero',async()=>{
  const model=lp('Mixed cost scale',[1e12,1],[row('X fixed',[1,0],'<=',0),row('Y cap',[0,1],'<=',1)])
  const result=await educate(model,settings('simplex'))
  const check=verify(model,result,settings('simplex'),highs)
  expect({objective:result.objective,verification:check.objective,matches:check.matches}).toEqual({objective:1,verification:1,matches:true})
 })
 it('rejects a fabricated optimum differing by one in original objective units',()=>{
  const model=lp('Independent objective check',[1e12,1],[row('X fixed',[1,0],'<=',0),row('Y cap',[0,1],'<=',1)])
  const candidate={status:'optimal' as const,message:'',values:[0,0],objective:0,steps:[]}
  expect(verify(model,candidate,settings('simplex'),highs).matches).toBe(false)
 })
 it('keeps projects readable after saving a scenario with generated binary bounds',async()=>{
  const variables=Array.from({length:21},(_,i)=>'x'+i)
  const model:LP={...product,variables,domains:variables.map(()=> 'binary'),objective:variables.map(()=>0),rows:Array.from({length:20},(_,i)=>row('Capacity '+i,variables.map(()=>1),'<=',21))}
  const r=await educate(model,settings('branch-bound'))
  expect(r.status).toBe('optimal')
  expect(r.resources).toHaveLength(41)
  const project=makeProject(model,'branch-bound')
  project.scenarios.push(makeScenario('Baseline',model,r))
  expect(projectSchema.safeParse(project)).toMatchObject({success:true})
 })
})

describe('trace and sensitivity certificates',()=>{
 for(const method of ['simplex','two-phase','big-m','dual'] as const)it('replays each displayable pivot for '+method,async()=>{
  const model=method==='simplex'?product:method==='dual'
   ?lp('Dual trace',[1,2],[row('Demand',[-1,-1],'<=',-4)],'min')
   :lp('Artificial trace',[3,2],[row('Minimum',[1,1],'>=',4),row('Coverage',[1,3],'>=',6)],'min')
  const result=await educate(model,settings(method))
  expect(result.status).toBe('optimal')
  const pivots=result.steps.filter(step=>/^Pivot \d+$/.test(step.title))
  expect(pivots.length).toBeGreaterThan(0)
  for(const step of pivots){
   const [i,j]=step.pivot!,before=step.table!,after=result.steps[result.steps.indexOf(step)+1].table!
   const p=before[i][j],rhs=before[i].length-1,normalized=before[i].map(v=>v/p)
   normalized.forEach((v,k)=>expect(after[i][k]).toBeCloseTo(v,10))
   for(let r=0;r<before.length;r++){
    if(r===i)continue
    for(let c=0;c<=rhs;c++){
     const sign=r===before.length-1&&c===rhs?1:-1
     expect(after[r][c]).toBeCloseTo(before[r][c]+sign*before[r][j]*normalized[c],10)
    }
   }
   if(step.ratios?.length){
    const ratios=before.slice(0,-1).map(line=>line[j]>1e-8?Math.max(0,line[rhs])/line[j]:null)
    expect(step.ratios).toEqual(ratios)
    expect(ratios[i]).toBe(Math.min(...ratios.flatMap(n=>n===null?[]:[n])))
   }
   if(step.symbolic){
    const next=result.steps[result.steps.indexOf(step)+1].symbolic!
    for(let c=0;c<=rhs;c++)expect(next[c]).toBeCloseTo(step.symbolic[c]+(c===rhs?1:-1)*step.symbolic[j]*normalized[c],10)
   }
  }
 })
 it('matches RHS and objective coefficient sensitivity with independent re-solves inside and outside the range',async()=>{
  const base=await educate(product,settings('simplex'))
  const rhsInside={...product,rows:product.rows.map((r,i)=>i===0?{...r,b:46}:r)}
  const rhsOutside={...product,rows:product.rows.map((r,i)=>i===0?{...r,b:110}:r)}
  const cInside={...product,objective:[45,30]}
  const cOutside={...product,objective:[70,30]}
  const a=await educate(rhsInside,settings('two-phase')),b=await educate(rhsOutside,settings('two-phase'))
  const c=await educate(cInside,settings('two-phase')),d=await educate(cOutside,settings('two-phase'))
  expect(a.objective).toBeCloseTo(1000+6*base.resources![0].shadow!,9)
  expect(b.objective).toBeCloseTo(2000,9)
  expect(c.objective).toBeCloseTo(1050,9)
  expect(d.objective).toBeCloseTo(1400,9)
  for(const [model,result] of [[rhsInside,a],[rhsOutside,b],[cInside,c],[cOutside,d]] as const){
   expect(verify(model,result,settings('two-phase'),highs).matches).toBe(true)
  }
 })
 it('does not attach another corner’s sensitivity to a graphical optimum',async()=>{
  const model=lp('Alternate optimum',[2,2],[row('Capacity',[1,1],'<=',6)])
  const graphical=await educate(model,settings('graphical'))
  const simplex=await educate(model,settings('two-phase'))
  expect(graphical.objective).toBe(12)
  expect(graphical.values).not.toEqual(simplex.values)
  expect(graphical.objectiveRanges).toBeUndefined()
  expect(graphical.resources?.[0].shadow).toBeUndefined()
 })
 it.each(['simplex','two-phase','big-m','dual','graphical'] as const)('detects an impossible constant row using %s',async method=>{
  const model=lp('Contradictory constant',[0,0],[row('Impossible',[0,0],'<=',-1e-12)])
  const r=await educate(model,settings(method))
  expect(r.status).toBe('infeasible')
  expect(verify(model,r,settings(method),highs).matches).toBe(true)
 })
})

describe('additional adversarial numerical cases',()=>{
 it('terminates the classical Beale cycling example with Bland ordering',async()=>{
  const model:LP={...product,name:'Beale cycling example',variables:['x1','x2','x3','x4'],objective:[10,-57,-9,-24],rows:[
   row('A',[.5,-5.5,-2.5,9],'<=',0),row('B',[.5,-1.5,-.5,1],'<=',0),row('C',[1,0,0,0],'<=',1),
  ]}
  const r=await educate(model,settings('simplex'))
  expect(r.status).toBe('optimal')
  expect(r.objective).toBeCloseTo(1,9)
  expect(r.steps.find(step=>step.pivot)?.ratios).toContain(0)
  expect(verify(model,r,settings('simplex'),highs).matches).toBe(true)
 })
 it('does not certify a zero shipment against small positive balances',async()=>{
  const model:Transport={kind:'transport',name:'Small positive balances',unit:'',sources:['A'],destinations:['B'],supply:[1e-9],demand:[1e-9],costs:[[1e12]]}
  const options=settings('vogel')
  const result=await educate(model,options)
  if(result.status==='optimal'){
   expect(result.matrix?.[0][0]).toBeCloseTo(1e-9,17)
   expect(result.objective).toBeCloseTo(1000,9)
  }else expect(result.status).toBe('numerical-error')
  expect(verify(model,{status:'optimal',message:'',objective:0,matrix:[[0]],steps:[]},options,highs).matches).toBe(false)
 })
})


it('exports a restorable backup and rejects backups beyond the import constraints',async()=>{
 const starter=makeProject(product,'simplex')
 const good=createBackup([starter])
 await expect(importFile(new File([good],'backup.json'))).resolves.toMatchObject({backup:[starter]})
 expect(()=>createBackup(Array.from({length:201},()=>starter))).toThrow(/200 projects/)
 const variables=Array.from({length:40},(_,i)=>'x'+i)
 const rows=variables.map(v=>row(v,variables.map(()=>123456789.12345),'<=',1e12))
 const dense:LP={...product,variables,rows,objective:variables.map(()=>0)}
 const denseProject=makeProject(dense,'simplex')
 const projects=Array.from({length:100},()=>({...denseProject,id:crypto.randomUUID()}))
 const previouslyExported=new Blob([JSON.stringify({format:'optima-backup-v1',projects},null,2)])
 expect(previouslyExported.size).toBeGreaterThan(2*1024*1024)
 await expect(importFile(new File([previouslyExported],'backup.json'))).rejects.toThrow(/2 MiB/)
 expect(()=>createBackup(projects)).toThrow(/2 MiB/)
})

it('does not certify an optimum between incompatible small bounds',async()=>{
 const model=lp('Disjoint small bounds',[0,0],[row('Upper',[1,0],'<=',1e-12),row('Lower',[1,0],'>=',2e-12)])
 for(const method of ['two-phase','big-m','graphical'] as const){
  const result=await educate(model,settings(method))
  expect(result.status).not.toBe('optimal')
 }
 const impossible={status:'optimal' as const,message:'',objective:0,values:[0,0],steps:[]}
 expect(verify(model,impossible,settings('two-phase'),highs).matches).toBe(false)
})
