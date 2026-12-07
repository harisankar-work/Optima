import {beforeAll,describe,expect,it} from 'vitest'
import load from 'highs'
import type {Highs} from 'highs'
import {educate} from '../src/core/solve'
import {verify} from '../src/core/verification'
import type {LP,Options,Solution} from '../src/core/models'

const opts:Options={method:'two-phase',limit:300,seconds:10}
let highs:Highs
beforeAll(async()=>{highs=await load()})
const row=(a:number[],op:LP['rows'][number]['op'],b:number,label='Capacity')=>({a,op,b,label})
function lp(objective:number[],rows:LP['rows'],sense:LP['sense']='max'):LP{
 return {kind:'lp',name:'Release numerical fixture',unit:'',variables:objective.map((_,i)=>'x'+i),objective,rows,sense}
}
const candidate=(values:number[],objective:number):Solution=>({values,objective,status:'optimal',message:'',steps:[]})

describe('release numerical certificates',()=>{
 it('retains the exact original mixed-scale release fixture',async()=>{
  const model=lp([1e12,1],[row([1,0],'<=',0),row([0,1],'<=',1)])
  const result=await educate(model,{...opts,method:'simplex'})
  expect(result).toMatchObject({status:'optimal',values:[0,1],objective:1})
  expect(verify(model,result,opts,highs).matches).toBe(true)
 })
 it('rejects a candidate whose value is correct only for a nearly redundant looser bound',()=>{
  const upper=1-1e-9
  // The lower of two directly stated bounds is the exact optimum.
  const model=lp([1],[row([1],'<=',1,'Loose'),row([1],'<=',upper,'Tight')])
  expect(verify(model,candidate([1],1),opts,highs).matches).toBe(false)
 })
 it('rejects objective agreement that hides a one-unit loss next to 10^12',()=>{
  const model=lp([1e12,1],[row([1,0],'=',1),row([0,1],'<=',1)])
  // A fixed first decision contributes 10^12. Taking the second decision adds one.
  expect(verify(model,candidate([1,0],1e12),opts,highs).matches).toBe(false)
 })
 it('rejects agreement at the wrong corner when both solvers tolerate a small improving direction',async()=>{
  const better=1+1e-9
  const model=lp([1,better],[row([1,1],'<=',1)])
  const result=await educate(model,opts)
  if(result.objective===better)expect(result.values).toEqual([0,1])
  else expect(verify(model,result,opts,highs).matches).toBe(false)
  expect(verify(model,candidate([1,0],1),opts,highs).matches).toBe(false)
 })
 it('handles equivalent rows expressed in vastly different units',async()=>{
  const model=lp([3,5],[row([1e-18,0],'<=',1e-18,'Tiny units'),row([0,5e11],'<=',1e12,'Large units')])
  // The box is x ∈ [0,1], y ∈ [0,2]. A positive objective takes its top corner.
  const result=await educate(model,opts)
  expect(result).toMatchObject({status:'optimal',values:[1,2],objective:13})
  expect(verify(model,result,opts,highs).matches).toBe(true)
 })
 it('rejects a near-zero false objective against a true nonzero optimum',()=>{
  const model=lp([1e-20],[row([1],'<=',1)])
  expect(verify(model,candidate([0],0),opts,highs).matches).toBe(false)
 })
 it('accepts different decisions on a genuinely alternate optimal face',()=>{
  const model=lp([1,1],[row([1,1],'<=',2)])
  expect(verify(model,candidate([0.5,1.5],2),opts,highs).matches).toBe(true)
 })
 it('checks cancellation near a zero optimum in original units',()=>{
  const model=lp([1e12,-1e12],[row([1,0],'=',1),row([0,1],'=',1)],'min')
  expect(verify(model,candidate([1,1],0),opts,highs).matches).toBe(true)
  expect(verify(model,candidate([1,1],1),opts,highs).matches).toBe(false)
 })
})

it('uses exact dyadic costs as an oracle for seeded mixed-scale corner problems',async()=>{
 let seed=0x1427e9
 for(let i=0;i<32;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const exponent=12+(seed%29)
  const denominator=2n**BigInt(exponent)
  const winner=(seed>>>8)&1
  const bound=1+((seed>>>10)%8)
  const signedCosts=[denominator,denominator]
  signedCosts[winner]+=1n
  const coefficients=signedCosts.map(cost=>Number(cost)/Number(denominator))
  const units=2**((seed%61)-55)
  const model=lp(coefficients,[row([units,units],'<=',units*bound)])
  const optimum=Number((denominator+1n)*BigInt(bound))/Number(denominator)
  const valid=winner===0?[bound,0]:[0,bound]
  const rejected=winner===0?[0,bound]:[bound,0]
  const result=await educate(model,opts)
  expect(result).toMatchObject({status:'optimal',values:valid,objective:optimum})
  // A verifier may decline to certify when its own floating-point solver
  // settles on the other corner. It must never certify that inferior corner.
  expect(verify(model,candidate(rejected,bound),opts,highs).matches).toBe(false)
 }
})

it('declines verification when scaling would erase a nonzero subnormal objective term',()=>{
 const model=lp([1e12,Number.MIN_VALUE],[row([1,0],'=',0),row([0,1],'<=',1)])
 // x is fixed at zero. The best representable objective is Number.MIN_VALUE at y=1.
 expect(verify(model,candidate([0,0],0),opts,highs).matches).toBe(false)
})
