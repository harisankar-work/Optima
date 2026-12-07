import {beforeAll,describe,expect,it} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {decode,encode,importFile} from '../src/core/files'
import {networkExamples,newNetworkEdge,newNetworkNode} from '../src/core/networkExamples'
import type {Network,NetworkMethod} from '../src/core/models'
import {educate} from '../src/core/solve'
import {makeProject} from '../src/core/storage'
import {verify} from '../src/core/verification'

let highs:Highs
beforeAll(async()=>{highs=await load()})
const solve=(model:Network,method:NetworkMethod,limit=300)=>educate(model,{method,limit,seconds:5},async(lp,r,options)=>verify(lp,r,options,highs))
type Edge=[string,string,number,number?,number?]
function make(ids:string[],arcs:Edge[],options:Partial<Network>={}):Network{
 return {
  kind:'network',name:'Network fixture',unit:'km',flowUnit:'units',costUnit:'₹',directed:true,source:ids[0],target:ids.at(-1)!,
  nodes:ids.map(id=>newNetworkNode(id)),edges:arcs.map(([from,to,weight,capacity,cost],i)=>({...newNetworkEdge('E'+i,from,to),weight,capacity:capacity??weight,cost:cost??0})),
  ...options
 }
}

function random(seed:number){
 return (limit:number)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return Math.floor(seed/2**32*limit)
 }
}

describe('shortest paths',()=>{
 it.each(['dijkstra','bellman-ford','floyd-warshall'] as const)('verifies route and edge witness with %s',async(method)=>{
  const m=make(['A','B','C'],[['A','B',2],['A','B',1],['B','C',3],['A','C',4],['B','B',0]])
  m.nodes[1].label=m.nodes[0].label
  const r=await solve(m,method)
  expect(r).toMatchObject({status:'optimal',objective:4,verification:{matches:true},network:{distances:[0,1,4]}})
  expect(r.network?.selectedEdges).toEqual(r.network?.path?.length===2?['E3']:['E1','E2'])
  expect(r.steps.some(step=>step.table&&step.network)).toBe(true)
 })
 it('distinguishes a relevant cycle, a reachable dead-end cycle and an unreachable cycle',async()=>{
  const ids=['S','A','B','C','D','T']
  const m=make(ids,[['S','A',2],['A','B',1],['B','A',-2,0],['C','C',-1,0],['S','T',7]])
  for(const method of ['bellman-ford','floyd-warshall'] as const){
   expect(await solve(m,method)).toMatchObject({status:'optimal',objective:7,network:{affected:['A','B']}})
   expect(await solve({...m,target:'D'},method)).toMatchObject({status:'unreachable',verification:{matches:true}})
   const connected={...m,edges:[...m.edges,newNetworkEdge('Out','B','T')]}
   expect(await solve(connected,method)).toMatchObject({status:'unbounded',verification:{matches:true},network:{affected:['A','B','T']}})
  }
  expect(await solve(m,'dijkstra')).toMatchObject({status:'unsupported'})
  expect(await solve(make(['A'],[['A','A',-1,0]]),'bellman-ford')).toMatchObject({status:'unbounded'})
 })
 it('handles exact decimal ties and bounded negative paths on the supported scale',async()=>{
  const m=make(['S','A','T'],[['S','A',.1],['A','T',.2],['S','T',.3]])
  expect(await solve(m,'dijkstra')).toMatchObject({status:'optimal',objective:.3})
  expect(await solve(make(['S','A','T'],[['S','A',10000],['A','T',-9999.999,0]]),'bellman-ford')).toMatchObject({status:'optimal',objective:.001})
  expect(await solve(make(['A','B'],[['A','B',.0001]]),'dijkstra')).toMatchObject({status:'invalid'})
  expect(await solve(make(['A','B'],[['A','missing',1]]),'dijkstra')).toMatchObject({status:'invalid'})
 })
 it('compares 80 seeded DAGs against independent exhaustive route lengths',async()=>{
  const next=random(7812), ids=['A','B','C','D','E']
  for(let test=0;test<80;test++){
   const edges:Edge[]=[]
   for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    if(next(3)!==0)edges.push([ids[i],ids[j],next(15)-7,0])
   }
   const paths=(node:string):number[]=>node==='E'?[0]:edges.filter(([from])=>from===node).flatMap(([,to,d])=>paths(to).map(s=>s+d))
   const expected=Math.min(...paths('A'))
   for(const method of ['bellman-ford','floyd-warshall'] as const){
    const r=await solve(make(ids,edges),method)
    expect(r).toMatchObject(expected===Infinity?{status:'unreachable',verification:{matches:true}}:{status:'optimal',objective:expected,verification:{matches:true}})
   }
  }
 })
})

describe('spanning forests',()=>{
 it.each(['prim','kruskal'] as const)('labels a disconnected optimum, includes an isolated node and rejects loops with %s',async method=>{
  const m=make(['A','B','C','D','E','F'],[['A','B',3],['A','B',1],['B','C',2],['A','C',2],['D','E',-2,0],['A','A',-7,0]],{directed:false})
  const r=await solve(m,method)
  expect(r).toMatchObject({status:'optimal',objective:1,verification:{matches:true}})
  expect(r.message).toContain('forest')
  expect(r.network?.selectedEdges).not.toContain('E5')
  expect(r.network?.components?.map(group=>group.length)).toEqual([3,2,1])
  expect(await solve({...m,directed:true},method)).toMatchObject({status:'unsupported'})
 })
 it('compares 50 seeded connected graphs with exhaustive independent spanning-tree enumeration',async()=>{
  const next=random(2234), ids=['A','B','C','D','E']
  const pairs=ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[a,b] as const))
  for(let test=0;test<50;test++){
   const edges:Edge[]=pairs.flatMap(([a,b])=>a==='A'||next(2)?[[a,b,next(13)-6,0]]:[])
   let best=Infinity
   for(let mask=0;mask<2**edges.length;mask++){
    const chosen=edges.filter((_,i)=>mask&(1<<i))
    if(chosen.length!==ids.length-1)continue
    const reached=new Set(['A'])
    for(const _ of ids)for(const [a,b] of chosen)if(reached.has(a)||reached.has(b)){reached.add(a);reached.add(b)}
    if(reached.size===ids.length)best=Math.min(best,chosen.reduce((sum,[,,weight])=>sum+weight,0))
   }
   for(const method of ['prim','kruskal'] as const)
    expect(await solve(make(ids,edges,{directed:false}),method)).toMatchObject({status:'optimal',objective:best,verification:{matches:true}})
  }
 })
})

describe('flows',()=>{
 it('uses reverse arcs to reroute an earlier augmentation and verifies the minimum cut with HiGHS',async()=>{
  const m=make(['S','A','B','C','D','T'],[['S','A',1],['S','B',1],['A','C',1],['A','D',1],['B','C',1],['C','T',1],['D','T',1]])
  const r=await solve(m,'max-flow')
  expect(r).toMatchObject({status:'optimal',objective:2,network:{cut:{capacity:2},flow:[1,1,0,1,1,1,1],balances:[2,0,0,0,0,-2]}})
  expect(r.steps.some(step=>step.operations?.some(line=>line.includes('cancel 1')))).toBe(true)
  expect(r.verification?.reason).toContain('HiGHS LP objective agrees')
 })
 it('compares 50 seeded networks with exhaustive cuts, including loops, parallel edges and zero capacities',async()=>{
  const next=random(92318), ids=['S','A','B','C','T']
  for(let test=0;test<50;test++){
   const edges:Edge[]=Array.from({length:9},()=>[ids[next(5)],ids[next(5)],next(5)])
   let best=Infinity
   for(let mask=0;mask<8;mask++){
    const side=new Set(['S',...ids.slice(1,-1).filter((_,i)=>mask&(1<<i))])
    best=Math.min(best,edges.filter(([from,to])=>side.has(from)&&!side.has(to)).reduce((sum,[,,cap])=>sum+cap,0))
   }
   expect(await solve(make(ids,edges),'max-flow')).toMatchObject({status:'optimal',objective:best,verification:{matches:true},network:{cut:{capacity:best}}})
  }
  expect(await solve(make(ids,[]),'max-flow')).toMatchObject({status:'optimal',objective:0})
  expect(await solve(make(ids,[],{directed:false}),'max-flow')).toMatchObject({status:'unsupported'})
  expect(await solve(make(['S'],[]),'max-flow')).toMatchObject({status:'invalid'})
 })
 it('optimizes disconnected negative-cost circulation and fractional shipments',async()=>{
  const m=make(['S','T','A'],[['S','T',1,.3,2],['S','T',1,.2,1],['A','A',1,.125,-4]])
  m.nodes[0].balance=.3;m.nodes[1].balance=-.3
  const r=await solve(m,'min-cost-flow')
  expect(r).toMatchObject({status:'optimal',objective:-.1,network:{flow:[.1,.2,.125],balances:[.3,-.3,0]},verification:{matches:true}})
  expect(r.verification?.reason).toContain('HiGHS LP objective agrees')
  expect(r.steps.some(step=>step.title==='Cancel negative-cost cycle')).toBe(true)
  expect(await solve(m,'min-cost-flow',1)).toMatchObject({status:'feasible',objective:.6,verification:{matches:false}})
  const split={...m,edges:m.edges.map((edge,i)=>i===0?{...edge,capacity:.15}:edge)}
  const limited=await solve(split,'min-cost-flow',1)
  expect(limited.status).toBe('iteration-limit')
  expect(limited.objective).toBeUndefined()
  const costLimit=make(['S','A','T'],[['S','T',1,1,5],['S','A',1,1,1],['A','T',1,1,1]])
  costLimit.nodes[0].balance=1;costLimit.nodes[2].balance=-1
  expect(await solve(costLimit,'min-cost-flow',1)).toMatchObject({status:'feasible',verification:{matches:false}})
 })
 it('proves unbalanced and capacity-blocked supplies infeasible',async()=>{
  const m=make(['S','T'],[['S','T',1]])
  m.nodes[0].balance=2
  expect(await solve(m,'min-cost-flow')).toMatchObject({status:'infeasible',message:expect.stringMatching(/Total supply/)})
  m.nodes[1].balance=-2
  expect(await solve(m,'min-cost-flow')).toMatchObject({status:'infeasible',verification:{matches:true,reason:expect.stringMatching(/HiGHS/)}})
 })
 it('compares 60 seeded bounded flows with independent exhaustive shipment and cost enumeration',async()=>{
  const next=random(991), ids=['A','B','C']
  for(let test=0;test<60;test++){
   const edges:Edge[]=Array.from({length:5},()=>[ids[next(3)],ids[next(3)],1,next(3),next(9)-4])
   const m=make(ids,edges)
   m.nodes[0].balance=1;m.nodes[2].balance=-1
   let best=Infinity
   function combinations(index:number,balance:number[],cost:number){
    if(index===edges.length){
     if(balance.join(',')==='1,0,-1')best=Math.min(best,cost)
     return
    }
    const [from,to,,capacity,rate]=edges[index]
    for(let value=0;value<=capacity!;value++){
     const nextBalance=[...balance]
     nextBalance[ids.indexOf(from)]+=value;nextBalance[ids.indexOf(to)]-=value
     combinations(index+1,nextBalance,cost+value*rate!)
    }
   }
   combinations(0,[0,0,0],0)
   const r=await solve(m,'min-cost-flow')
   expect(r).toMatchObject(best===Infinity?{status:'infeasible',verification:{matches:true}}:{status:'optimal',objective:best,verification:{matches:true}})
  }
 })
 it('preserves safe integer arithmetic at the supported largest cost product',async()=>{
  const m=make(['S','T'],Array.from({length:40},()=>['S','S',0,10000,-10000]))
  expect(await solve(m,'min-cost-flow')).toMatchObject({status:'optimal',objective:-4e9,verification:{matches:true}})
 })
})

it.each(networkExamples.map(e=>[e.model.name,e] as const))('checks %s against its worked result and file round-trip',async(_,e)=>{
 expect(await solve(e.model,e.method)).toMatchObject({status:'optimal',objective:e.expected,verification:{matches:true}})
 expect(decode(encode(e.model))).toEqual(e.model)
 const project=makeProject(e.model,e.method)
 expect(await importFile(new File([JSON.stringify(project)],'network.json'))).toEqual({model:e.model,project})
})
