import {beforeAll,expect,it,describe} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {decode,encode,importFile} from '../src/core/files'
import type {TSP,TSPMethod} from '../src/core/models'
import {educate} from '../src/core/solve'
import {makeProject} from '../src/core/storage'
import {tspCosts} from '../src/core/tspCosts'
import {generateTSP,tspAsymmetric,tspExamples,tspMatrix,tspSquare,tspSymmetric} from '../src/core/tspExamples'
import {verify} from '../src/core/verification'

let highs:Highs
beforeAll(async()=>{highs=await load()})
const exact=['tsp-enumeration','held-karp','tsp-branch'] as const
const heuristics=['nearest-neighbour','multi-start','cheapest-insertion','two-opt'] as const
const solve=(model:TSP,method:TSPMethod,limit=300,seconds=5,independent=true)=>educate(model,{method,limit,seconds},independent?async(lp,result,options)=>verify(lp,result,options,highs):undefined)
const clone=(model:TSP):TSP=>structuredClone(model)

function assertTour(model:TSP,route:string[],objective:number){
 const ids=model.cities.map(city=>city.id)
 expect(route[0]).toBe(model.start)
 expect(route.at(-1)).toBe(model.start)
 expect([...route.slice(0,-1)].sort()).toEqual([...ids].sort())
 let cost=0
 for(let i=1;i<route.length;i++){
  const from=ids.indexOf(route[i-1]),to=ids.indexOf(route[i])
  expect(model.costs[from][to]).not.toBeNull()
  if(model.mode==='euclidean'){
   const a=model.cities[from],b=model.cities[to]
   cost+=Math.round(Math.hypot(a.x-b.x,a.y-b.y)*1000)
  }else cost+=Math.round(model.costs[from][to]!*1000)
 }
 expect(objective).toBe(cost/1000)
}

function permutations(board:TSP){
 const start=board.cities.findIndex(c=>c.id===board.start)
 function visit(from:number,remaining:number[],cost:number):number{
  if(!remaining.length)return board.costs[from][start]===null?Infinity:cost+Math.round(board.costs[from][start]!*1000)
  return Math.min(...remaining.map((city,i)=>{
   const edge=board.costs[from][city]
   return edge===null?Infinity:visit(city,remaining.filter((_,j)=>i!==j),cost+Math.round(edge*1000))
  }))
 }
 return visit(start,board.cities.flatMap((_,i)=>i===start?[]:[i]),0)/1000
}

describe('exact travelling salesman',()=>{
 it.each(exact)('checks the three independently supplied fixtures with %s',async method=>{
  for(const [m,objective] of [[tspSymmetric,80],[tspAsymmetric,8],[tspSquare,4]] as const){
   const r=await solve(m,method)
   expect(r).toMatchObject({status:'optimal',objective,verification:{matches:true,reason:expect.stringContaining('HiGHS independently confirmed')}})
   assertTour(m,r.tsp!.route!,r.objective!)
  }
 })
 it('uses directed return costs for two cities and rejects an unavailable return',async()=>{
  const m=tspMatrix('Two directed stops',[[0,4],[6,0]],'asymmetric')
  m.start='B'
  for(const method of exact){
   expect(await solve(m,method)).toMatchObject({status:'optimal',objective:10,tsp:{route:['B','A','B']}})
   expect(await solve({...m,costs:[[0,4],[null,0]]},method)).toMatchObject({status:'infeasible',verification:{matches:true}})
  }
 })
 it('handles zero costs, symmetry ties, equal coordinates and thousandth precision',async()=>{
  const aliased=clone(tspSquare)
  aliased.cities[1]={...aliased.cities[1],x:0,y:0}
  aliased.cities[2]={...aliased.cities[2],x:.001,y:.001}
  aliased.cities[3]={...aliased.cities[3],x:.001,y:0}
  for(const method of exact){
   const r=await solve(aliased,method)
   expect(r).toMatchObject({status:'optimal',objective:.003})
   assertTour(aliased,r.tsp!.route!,r.objective!)
  }
  expect(await solve(tspMatrix('Zero tours',Array.from({length:3},()=>[0,0,0])),'held-karp')).toMatchObject({objective:0})
  expect(await solve(tspMatrix('Exact large sums',[[0,9999.999,10000],[10000,0,-10000],[.002,0,0]],'asymmetric'),'held-karp')).toMatchObject({status:'optimal',objective:.001})
 })
 it('keeps the assignment subtour bound separate and proves two disconnected cycles infeasible',async()=>{
  const cheap=[[0,1,10,10],[1,0,10,10],[10,10,0,1],[10,10,1,0]]
  const model=tspMatrix('Twin pairs',cheap)
  const r=await solve(model,'tsp-branch')
  expect(r).toMatchObject({status:'optimal',objective:22,verification:{matches:true,reason:expect.stringContaining('HiGHS')}})
  expect(r.steps.some(s=>s.title==='Assignment relaxation'&&s.operations?.includes('Lower bound = 4'))).toBe(true)
  expect(r.steps.some(s=>s.title==='Independent HiGHS subtour elimination'&&s.operations?.includes('6 order inequalities between non-start cities'))).toBe(true)
  const disconnected=tspMatrix('Disconnected pairs',cheap.map(row=>row.map(value=>value===10?null:value)))
  for(const method of exact)expect(await solve(disconnected,method)).toMatchObject({status:'infeasible',verification:{matches:true,reason:expect.stringContaining('HiGHS')}})
 })
 it('suppresses the optimum and gap when independent verification disagrees',async()=>{
  const result=await educate(tspSymmetric,{method:'held-karp',limit:300,seconds:5},
   async()=>({status:'numerical-error',matches:false,reason:'Independent certificate disagrees.'}))
  expect(result.status).toBe('numerical-error')
  expect(result.objective).toBeUndefined()
  expect(result.tsp?.gap).toBeUndefined()
  expect(result.tsp?.lowerBound).toBeUndefined()
 })
 it('compares 40 seeded signed and sparse matrices with independent permutations',async()=>{
  let seed=93812
  const next=(limit:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/2**32*limit)}
  for(let sample=0;sample<40;sample++){
   const n=3+next(5),m=tspMatrix('Seeded',Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:next(5)===0?null:(next(27)-9)/10)),'asymmetric')
   m.start=m.cities[next(n)].id
   const expected=permutations(m)
   for(const method of exact){
    const r=await solve(m,method,500,5,false)
    if(expected===Infinity)expect(r.status).toBe('infeasible')
    else {
     expect(r).toMatchObject({status:'optimal',objective:expected})
     assertTour(m,r.tsp!.route!,r.objective!)
    }
   }
   for(const method of heuristics){
    const r=await solve(m,method,500,5,false)
    expect(r.status).not.toBe('optimal')
    if(r.objective!==undefined){
     expect(r.objective).toBeGreaterThanOrEqual(expected)
     expect(r.tsp!.lowerBound!).toBeLessThanOrEqual(r.objective)
     assertTour(m,r.tsp!.route!,r.objective)
    }
   }
  }
 })
 it('retains an incumbent on iteration and time limits and rejects unsupported size',async()=>{
  const n=14,model=tspMatrix('Longer cycle',Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:j===(i+1)%n?1:25)),'asymmetric')
  const result=await solve(model,'held-karp',1,5,false)
  expect(result).toMatchObject({status:'iteration-limit',objective:14,verification:{matches:false}})
  assertTour(model,result.tsp!.route!,14)
  expect(await solve(model,'held-karp',500,.000001,false)).toMatchObject({status:'time-limit'})
  const unsupported=await solve(model,'tsp-enumeration')
  expect(unsupported.status).toBe('unsupported')
  expect(unsupported.objective).toBeUndefined()
 })
 it('completes each exact method at its supported maximum on a certified ring',async()=>{
  for(const [method,n] of [['tsp-enumeration',9],['held-karp',14],['tsp-branch',14]] as const){
   const m=tspMatrix('Maximum size',Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:j===(i+1)%n?1:20)),'asymmetric')
   expect(await solve(m,method,500,10,method!=='tsp-enumeration')).toMatchObject({status:'optimal',objective:n})
  }
 })
})

describe('tour heuristics and formats',()=>{
 it.each(heuristics)('labels %s as feasible and compares a small tour with an exact baseline',async method=>{
  const r=await solve(tspSymmetric,method)
  expect(r).toMatchObject({status:'feasible',verification:{matches:false},tsp:{exactReference:80}})
  assertTour(tspSymmetric,r.tsp!.route!,r.objective!)
  expect(r.tsp!.gap).toBe(r.objective!-80)
 })
 it('uses actual reverse-direction costs in a 2-opt improvement',async()=>{
  const model=tspMatrix('Directed reversal',[
   [0,4,12,10,19,3],[22,0,18,28,19,26],[28,15,0,26,3,2],[7,14,29,0,10,1],[9,20,6,4,0,31],[24,7,5,16,17,0]
  ],'asymmetric')
  const r=await solve(model,'two-opt')
  expect(r.status).toBe('feasible')
  assertTour(model,r.tsp!.route!,r.objective!)
  expect(r.tsp!.initial!.cost).toBe(49)
  expect(r.objective).toBe(42)
  const iteration=r.steps.find(s=>s.title.startsWith('Reverse '))
  expect(iteration).toBeDefined()
  const costs=tspCosts(model)
  const path=iteration!.tour!.map(id=>model.cities.findIndex(city=>city.id===id))
  const expected=path.slice(1).reduce((sum,j,i)=>sum+costs[path[i]][j],0)/1000
  expect(iteration?.operations).toContain('After: '+expected)
 })
 it('keeps a heuristic dead end distinct from infeasibility',async()=>{
  const m=tspMatrix('No greedy seed',[[0,1,null],[null,0,1],[1,null,0]],'asymmetric')
  expect(await solve(m,'cheapest-insertion')).toMatchObject({status:'unconfirmed'})
  expect(await solve(m,'tsp-branch')).toMatchObject({status:'optimal',objective:3})
 })
 it('supports 30 cities in a reproducible heuristic workflow and validates malformed data',async()=>{
  const n=30,m=tspMatrix('Large tour',Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:1)))
  const generated=generateTSP(m,891)
  expect(generateTSP(m,891)).toEqual(generated)
  const result=await solve(generated,'multi-start')
  expect(result.status).toBe('feasible')
  assertTour(generated,result.tsp!.route!,result.objective!)
  expect(await solve({...m,start:'missing'},'nearest-neighbour')).toMatchObject({status:'invalid'})
  expect(await solve(tspMatrix('Bad symmetry',[[0,1],[2,0]]),'held-karp')).toMatchObject({status:'invalid'})
  expect(await solve(tspMatrix('Tiny',[[0,.0001],[.0001,0]]),'held-karp')).toMatchObject({status:'invalid'})
 })
 it('imports a conventional labelled CSV matrix',async()=>{
  const result=await importFile(new File([',Depot,Shop\nDepot,0,7\nShop,5,0\n'],'matrix.csv'))
  expect(result).toMatchObject({model:{kind:'tsp',mode:'asymmetric',costs:[[0,7],[5,0]]}})
 })
 it.each(tspExamples.map(example=>[example.model.name,example] as const))('checks %s and round-trips its data',async(_,example)=>{
  const {model,method,expected}=example,r=await solve(model,method)
  expect(r).toMatchObject({status:'optimal',objective:expected,verification:{matches:true}})
  expect(decode(encode(model))).toEqual(model)
  const project=makeProject(model,method)
  expect(await importFile(new File([JSON.stringify(project)],'tour.json'))).toEqual({model,project})
 })
})
