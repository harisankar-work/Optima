import {beforeAll,describe,expect,it} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {decode,encode,importFile} from '../src/core/files'
import {launchSchedule,newActivity,scheduleExamples} from '../src/core/examples'
import type {Method,Schedule} from '../src/core/models'
import {educate} from '../src/core/solve'
import {verify} from '../src/core/verification'
import {makeProject,projectSchema} from '../src/core/storage'

let highs:Highs
beforeAll(async()=>{highs=await load()})
const solve=(model:Schedule,method:Method,independent=true)=>educate(model,{method,limit:300,seconds:5},independent?async(lp,r,options)=>verify(lp,r,options,highs):undefined)
const launch=(change:Partial<Schedule>={})=>({...structuredClone(launchSchedule),...change})
const activity=(id:string,duration:number,predecessors:string[]=[],minimum=duration,crashRate=0)=>({...newActivity(id),duration,predecessors,minimum,crashRate})

describe('project scheduling',()=>{
 it('matches the hand-calculated forward pass, backward pass and floats for a diamond',async()=>{
  const r=await solve(launch(),'cpm')
  expect(r).toMatchObject({status:'optimal',objective:9,verification:{matches:true},schedule:{criticalPath:['A','B','D'],criticalCount:'1'}})
  expect(r.schedule?.activities.map(({id,es,ef,ls,lf,totalFloat,freeFloat})=>[id,es,ef,ls,lf,totalFloat,freeFloat])).toEqual([
   ['A',0,3,0,3,0,0],['B',3,7,3,7,0,0],['C',3,5,5,7,2,2],['D',7,9,7,9,0,0]
  ])
  expect(r.steps.map(step=>step.title)).toContain('Backward pass and float')
 })
 it('uses the common project finish for disconnected components and zero-length events',async()=>{
  const r=await solve(launch({activities:[activity('D',0,['A']),activity('B',4),activity('A',1.125)]}),'cpm')
  expect(r.schedule).toMatchObject({duration:4,criticalPath:['B'],criticalCount:'1'})
  expect(r.schedule?.activities.find(a=>a.id==='D')).toMatchObject({es:1.125,ef:1.125,ls:4,lf:4,freeFloat:2.875,totalFloat:2.875})
 })
 it('does not classify a zero-float predecessor link as critical when its finish precedes the successor start',async()=>{
  const r=await solve(launch({activities:[activity('A',2),activity('B',3),activity('C',2,['B','A']),activity('D',3,['A'])]}),'cpm')
  expect(r.schedule?.criticalCount).toBe('2')
  expect(r.schedule?.activities.every(a=>a.critical)).toBe(true)
  expect(r.schedule?.criticalPath).toEqual(['A','D'])
 })
 it('reports a circular, duplicate or unresolved predecessor as invalid',async()=>{
  for(const [activities,reason] of [
   [[activity('A',1,['B']),activity('B',1,['A'])],/cycle/],
   [[activity('A',1,['missing'])],/Unknown predecessor/],
   [[activity('A',1),activity('B',1,['A','A'])],/once/],
   [[activity('A',1),activity('A',1)],/unique/]
  ] as const){
   expect(await solve(launch({activities:[...activities]}),'cpm')).toMatchObject({status:'invalid',message:expect.stringMatching(reason)})
  }
 })
 it('compares 64 small DAGs against an independent exhaustive path enumerator',async()=>{
  for(let mask=0;mask<64;mask++){
   const lengths=[1,2,2,1]
   const pairings=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]
   const edges=pairings.filter((_,i)=>Boolean(mask&(1<<i)))
   const paths=(i:number):number[][]=>{
    const next=edges.filter(([from])=>from===i).map(([,to])=>to)
    return next.length?next.flatMap(j=>paths(j).map(tail=>[i,...tail])):[[i]]
   }
   const all=lengths.flatMap((_,i)=>edges.some(([,to])=>to===i)?[]:paths(i))
   const values=all.map(path=>path.reduce((sum,i)=>sum+lengths[i],0))
   const expected=Math.max(...values)
   const r=await solve(launch({activities:lengths.map((d,i)=>activity('A'+i,d,edges.filter(([,to])=>to===i).map(([from])=>'A'+from)))}),'cpm')
   expect(r).toMatchObject({status:'optimal',objective:expected,schedule:{criticalCount:String(values.filter(value=>value===expected).length)}})
  }
 })
 it('uses the PERT weighted mean, path variance and a known normal quantile',async()=>{
  const a={...activity('A',10),optimistic:1,likely:4,pessimistic:13}
  const r=await solve(launch({activities:[a],deadline:7}),'pert')
  expect(r.objective).toBe(5)
  expect(r.schedule?.pert).toMatchObject({variance:4,deviation:2})
  expect(r.schedule?.pert?.probability).toBeCloseTo(.841344746,6)
  expect(r.steps[0].table).toEqual([[1,4,13,5,4]])
 })
 it('keeps sixths through timing comparisons and suppresses tied, deterministic and missing deadline estimates',async()=>{
  const a={...activity('A',1),optimistic:0,likely:0,pessimistic:.001}
  const b={...a,id:'B'}
  const tie=await solve(launch({activities:[a,b],deadline:1}),'pert')
  expect(tie.schedule).toMatchObject({duration:1/6000,criticalCount:'2'})
  expect(tie.schedule?.pert?.probability).toBeUndefined()
  expect((await solve(launch({activities:[activity('A',1)],deadline:1}),'pert')).schedule?.pert?.probability).toBeUndefined()
  expect((await solve(launch({activities:[a],deadline:undefined}),'pert')).schedule?.pert?.probability).toBeUndefined()
  expect(await solve(launch({activities:[{...a,optimistic:2}]}),'pert')).toMatchObject({status:'invalid'})
 })
})

describe('project crashing',()=>{
 it('verifies a fractional reduction with the original duration, bounds and costs',async()=>{
  const r=await solve(launch({deadline:8.5}),'crash')
  expect(r).toMatchObject({status:'optimal',objective:40,verification:{matches:true},schedule:{duration:8.5,crash:{normalDuration:9,fastestDuration:5,cost:40}}})
  expect(r.schedule?.activities.find(a=>a.id==='B')).toMatchObject({duration:3.5,reduction:.5})
 })
 it('shortens both tied branches when reducing only one leaves the finish unchanged',async()=>{
  const model=launch({deadline:4,activities:[activity('A',5,[],3,3),activity('B',5,[],3,5)]})
  const expected=Math.min(...[0,1,2].flatMap(a=>[0,1,2].flatMap(b=>Math.max(5-a,5-b)<=4?[3*a+5*b]:[])))
  const r=await solve(model,'crash')
  expect(r).toMatchObject({status:'optimal',objective:expected,schedule:{criticalCount:'2',duration:4}})
  expect(r.schedule?.activities.map(a=>a.reduction)).toEqual([1,1])
 })
 it('matches exhaustive decisions on a changing-critical-path network',async()=>{
  for(const deadline of [5,6,7,8,9]){
   let best=Infinity
   for(const a of [0,1])for(const b of [0,1,2])for(const c of [0,1])for(const d of [0,1])
    if(3-a+Math.max(4-b,2-c)+2-d<=deadline)best=Math.min(best,100*a+80*b+50*c+120*d)
   const r=await solve(launch({deadline}),'crash')
   expect(r).toMatchObject({status:'optimal',objective:best,verification:{matches:true}})
  }
 })
 it('keeps mathematical claims within the verifier and validates input limits',async()=>{
  expect(await solve(launch({deadline:4}),'crash')).toMatchObject({status:'infeasible',verification:{matches:true}})
  expect(await solve(launch({deadline:undefined}),'crash')).toMatchObject({status:'invalid'})
  expect(await solve(launch(),'crash',false)).toMatchObject({status:'feasible',verification:{matches:false}})
  expect(await solve(launch({activities:[activity('A',1,[],2)]}),'crash')).toMatchObject({status:'invalid'})
  const chain=Array.from({length:40},(_,i)=>activity('A'+i,1,i?['A'+(i-1)]:[],0,5))
  expect(await solve(launch({activities:chain,deadline:39}),'crash')).toMatchObject({status:'invalid',message:expect.stringMatching(/complete paths/)})
  const layers=Array.from({length:16},(_,i)=>activity('A'+i,2,i<2?[]:['A'+(i-i%2-2),'A'+(i-i%2-1)],1,i+1))
  expect(await solve(launch({activities:layers,deadline:15}),'crash')).toMatchObject({status:'invalid',message:expect.stringMatching(/complete paths/)})
  expect(await solve(launch({activities:layers}),'cpm')).toMatchObject({status:'optimal',schedule:{criticalCount:'256'}})
 })
 it.each(scheduleExamples.map(e=>[e.model.name,e] as const))('checks %s and its exchange formats',async(_,e)=>{
  expect(await solve(e.model,e.method)).toMatchObject({status:'optimal',objective:e.expected,verification:{matches:true}})
  expect(decode(encode(e.model))).toEqual(e.model)
  const project=makeProject(e.model,e.method)
  expect(projectSchema.parse(project)).toEqual(project)
  expect(await importFile(new File([JSON.stringify(project)],'schedule.json'))).toEqual({model:e.model,project})
 })
})
