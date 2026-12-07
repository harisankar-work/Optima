import {describe,expect,it,beforeAll} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {product,examples,starter} from '../src/core/examples'
import {solveLP} from '../src/core/lp'
import {educate} from '../src/core/solve'
import {verify} from '../src/core/verification'
import {decode,encode,importFile} from '../src/core/files'
import type {LP,Method,Options,OptimizationModel,Transport,Assignment} from '../src/core/models'

const opts=(method:Method,limit=300):Options=>({method,limit,seconds:12})
let highs:Highs
beforeAll(async()=>{highs=await load()})
const solve=async(m:OptimizationModel,method:Method)=>{
 const options=opts(method)
 const r=await educate(m,options)
 expect(verify(m,r,options,highs),JSON.stringify({status:r.status,message:r.message,value:r.objective})).toMatchObject({matches:true})
 return r
}
const lp=(patch:Partial<LP>):LP=>({...product,...patch})
describe('linear programming',()=>{
 it.each(['simplex','two-phase','big-m','graphical'] as const)('verifies the product mix using %s',async method=>{
  const r=await solve(product,method)
  expect(r.objective).toBeCloseTo(1000)
  expect(r.values).toEqual([10,20])
  expect(r.resources?.map(x=>x.shadow)).toEqual(expect.arrayContaining([expect.closeTo(50/3),expect.closeTo(20/3)]))
  expect(r.resources?.every(x=>x.binding)).toBe(true)
  expect(r.resources?.[0].lower).toBeCloseTo(25)
  expect(r.resources?.[0].upper).toBeCloseTo(100)
  expect(r.objectiveRanges?.[0].lower).toBeCloseTo(15)
  expect(r.objectiveRanges?.[0].upper).toBeCloseTo(60)
  expect(r.steps.length).toBeGreaterThan(1)
 })
 it.each(['two-phase','big-m','graphical'] as const)('solves minimization, fractions and negative RHS using %s',async method=>{
  const m=lp({sense:'min',variables:['x','y'],objective:[1,3],rows:[{label:'Demand',op:'>=',a:[.5,1],b:2},{label:'Negative RHS',op:'<=',a:[-1,0],b:-1},{label:'Equality',op:'=',a:[1,1],b:6},{label:'Redundant',op:'=',a:[2,2],b:12}]})
  const r=await solve(m,method);expect(r.objective).toBeCloseTo(6)
  if(method==='big-m')expect(r.steps.some(s=>s.symbolic?.some(x=>x!==0))).toBe(true)
 })
 it('handles an initially infeasible primal basis using dual simplex',async()=>{
  const r=await solve(lp({sense:'min',objective:[1,2],rows:[{label:'Minimum',op:'<=',a:[-1,-1],b:-4}]}),'dual')
  expect(r.objective).toBeCloseTo(4)
 })
 it.each(['two-phase','big-m','graphical'] as const)('verifies infeasibility and unboundedness using %s',async method=>{
  const bad=lp({rows:[{label:'Lower',op:'>=',a:[1,0],b:4},{label:'Upper',op:'<=',a:[1,0],b:2}]})
  expect((await solve(bad,method)).status).toBe('infeasible')
  const unbounded=lp({rows:[{label:'Cap',op:'<=',a:[1,0],b:2}]})
  expect((await solve(unbounded,method)).status).toBe('unbounded')
 })
 it('recognizes alternate vertices and zero-value basics',async()=>{
  const r=await solve(lp({objective:[1,1],rows:[{label:'Cap',op:'<=',a:[1,1],b:3},{label:'Duplicate cap',op:'<=',a:[2,2],b:6}]}),'simplex')
  expect(r.alternate).toBe(true);expect(r.degenerate).toBe(true)
 })
 it('exits on invalid methods, invalid input and configured bounds',async()=>{
  expect((await educate(lp({objective:[1]}),opts('simplex'))).status).toBe('invalid')
  expect((await educate(lp({variables:['same','same']}),opts('simplex'))).status).toBe('invalid')
  expect(solveLP(product,opts('simplex',1)).status).toBe('iteration-limit')
  expect(solveLP(product,{...opts('simplex'),seconds:0}).status).toBe('time-limit')
  expect((await educate(lp({rows:[{label:'Minimum',op:'>=',a:[1,0],b:2}]}),opts('simplex'))).status).toBe('invalid')
 })
 it('works with small cost units and large coefficients',async()=>{
  const r=await solve(lp({objective:[1e-5,0],rows:[{label:'Cap',op:'<=',a:[1e10,0],b:5e10},{label:'Constant',op:'<=',a:[0,0],b:0}]}),'two-phase')
  expect(r.objective).toBeCloseTo(.00005,10)
 })
})
describe('transportation and assignment',()=>{
 it.each(['northwest','least-cost','vogel','stepping-stone'] as const)('optimizes the same distribution using %s',async method=>{
  const r=await solve(starter.transport,method);expect(r.objective).toBe(755)
 })
 it('finds an allowed residual path when direct greedy selection would fail',async()=>{
  const model:Transport={kind:'transport',name:'Residual test',unit:'',sources:['A','B'],destinations:['C','D'],supply:[2,2],demand:[2,2],costs:[[3,1],[2,null]]}
  const r=await solve(model,'vogel')
  expect(r.matrix).toEqual([[0,2],[2,0]])
  expect(r.objective).toBe(6)
  expect((await solve({...model,costs:[[3,null],[2,null]]},'vogel')).status).toBe('infeasible')
  expect((await solve({...model,supply:[6,2]},'vogel')).colNames).toContain('Dummy destination')
 })
 it('solves minimum, maximum, rectangular, and prohibited assignments',async()=>{
  const m=starter.assignment as Assignment
  expect((await solve(m,'hungarian')).objective).toBe(9)
  expect((await solve({...m,sense:'max'},'hungarian')).objective).toBe(21)
  const r=await solve({...m,agents:['A','B'],costs:[[null,-2,6],[7,3,null]],sense:'max'},'hungarian')
  expect(r.objective).toBe(13);expect(r.rowNames).toContain('Vacant task')
  expect((await solve({...m,costs:m.costs.map(()=>[1,null,null])},'hungarian')).status).toBe('infeasible')
 })
})
describe('templates and import',()=>{
 it.each(examples.map(e=>[e.model.name,e] as const))('verifies %s against its published objective',async(_,e)=>{
  const r=await solve(e.model,e.model.kind==='lp'?(e.model.domains?'branch-bound':'two-phase'):e.model.kind==='transport'?'vogel':'hungarian')
  expect(r.objective).toBeCloseTo(e.expected)
  expect(decode(encode(e.model))).toEqual(e.model)
 })
 it('normalizes safe formula prefixes and rejects malformed or oversized files',async()=>{
  const m=decode([['Optima',1,'lp',"'=example",'₹','min'],['Variables','x'],['Objective',1],['Constraint','>=',0,1]])
  expect(m.name).toBe('=example')
  await expect(importFile(new File(['broken'],'bad.csv'))).rejects.toThrow()
  await expect(importFile(new File(['x'.repeat(2100000)],'huge.json'))).rejects.toThrow('2 MiB')
  await expect(importFile(new File(['invalid'],'bad.xlsx'))).rejects.toThrow('Invalid Excel')
 })
})

describe('deterministic cross-engine coverage',()=>{
 it('agrees on 48 bounded mixed-relation and fractional LP solves',async()=>{
  let state=47
  const random=(n:number)=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state%n}
  for(let k=0;k<24;k++){
   const anchor=[1+random(8),1+random(8),1+random(8)]
   const rows:LP['rows']=anchor.map((value,i)=>({label:'Cap '+i,a:anchor.map((_,j)=>Number(i===j)),op:'<=',b:value+5}))
   for(let i=0;i<5;i++){
    const a=anchor.map(()=> (random(19)-9)/2)
    const center=a.reduce((sum,c,j)=>sum+c*anchor[j],0)
    const op=(['<=','>=','='] as const)[random(3)]
    rows.push({label:'Row '+i,a,op,b:center+(op==='<='?random(4):op==='>='?-random(4):0)})
   }
   const model=lp({variables:['x','y','z'],sense:k%2?'max':'min',objective:anchor.map(()=>(random(23)-11)/3),rows})
   for(const method of ['two-phase','big-m'] as const)expect((await solve(model,method)).status).toBe('optimal')
  }
 })
 it('agrees on sparse transportation and matching instances with a guaranteed feasible solution',async()=>{
  let state=983
  const random=(n:number)=>{state=(Math.imul(22695477,state)+1)>>>0;return state%n}
  for(let k=0;k<18;k++){
   const labels=['A','B','C','D','E']
   const supply=labels.map(()=>1+random(12))
   const costs=labels.map((_,i)=>labels.map((__,j)=>i!==j&&random(5)<2?null:random(30)-8))
   const t:Transport={kind:'transport',name:'Sparse network',unit:'',sources:labels,destinations:labels,supply,demand:supply,costs}
   const a:Assignment={kind:'assignment',name:'Sparse matching',unit:'',agents:labels,tasks:labels,costs,sense:k%2?'max':'min'}
   expect((await solve(t,k%2?'vogel':'stepping-stone')).status).toBe('optimal')
   expect((await solve(a,'hungarian')).status).toBe('optimal')
  }
 })
})

describe('branch and bound',()=>{
 it('solves and verifies a fractional mixed-integer problem',async()=>{
  const m=lp({domains:['integer','continuous'],objective:[7,2],rows:[{label:'Limit',a:[2,1],op:'<=',b:5}]})
  const r=await solve(m,'branch-bound')
  expect(r.objective).toBeCloseTo(16)
  expect(r.values).toEqual([2,1])
  expect(r.tree?.map(n=>n.status)).toContain('branched')
  expect(r.tree?.map(n=>n.status)).toContain('infeasible')
  expect(r.resources?.every(resource=>resource.shadow===undefined)).toBe(true)
  expect((await educate(m,opts('simplex'))).status).toBe('invalid')
  expect((await educate(m,opts('branch-bound',1))).status).toBe('iteration-limit')
 })
 it('detects integer infeasibility from a feasible relaxation',async()=>{
  const m=lp({domains:['integer','continuous'],objective:[1,0],rows:[{label:'Half',a:[1,0],op:'=',b:.5}]})
  expect((await solve(m,'branch-bound')).status).toBe('infeasible')
 })
 it('certifies an unbounded integer model with an integer-feasible anchor',async()=>{
  const m=lp({domains:['integer','integer'],objective:[1,0],rows:[{label:'Lower bound',a:[1,0],op:'>=',b:2}]})
  expect((await solve(m,'branch-bound')).status).toBe('unbounded')
 })
})
