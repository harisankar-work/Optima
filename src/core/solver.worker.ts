import type {Highs} from 'highs'
import type {Model,OptimizationModel,Options,Solution} from './models'
import {educate} from './solve'

let runtime:Promise<Highs>|undefined
async function check(model:OptimizationModel,result:Solution,options:Options){
 runtime??=Promise.all([import('highs'),import('highs/runtime?url')]).then(([loader,wasm])=>loader.default({locateFile:()=>wasm.default}))
 try{
  const [highs,{verify}]=await Promise.all([runtime,import('./verification')])
  return verify(model,result,options,highs)
 }catch(error){runtime=undefined;throw error}
}
self.onmessage=async (e:MessageEvent<{model:Model; options:Options}>)=>{
 const start=performance.now()
 const {model,options}=e.data
 try{
  const result=await educate(model,options,(lp,solution,settings)=>{
   self.postMessage({stage:'verification'})
   return check(lp,solution,settings)
  })
  const generic=model.kind!=='schedule'&&model.kind!=='network'&&model.kind!=='tsp'
  if(generic)self.postMessage({stage:'verification'})
  if(generic&&['optimal','infeasible','unbounded'].includes(result.status)){
   try{
    result.verification=await check(model,result,options)
   }catch(error){
    runtime=undefined
    result.verification={status:'unavailable',matches:false,reason:error instanceof Error?error.message:'Verification unavailable.'}
   }
   if(!result.verification.matches){
    const candidateStatus=result.status
    result.status=candidateStatus==='optimal'&&['unavailable','time-limit','iteration-limit','unconfirmed'].includes(result.verification.status)?'feasible':'numerical-error'
    result.message='Educational result: '+candidateStatus+'. Independent verification: '+result.verification.status+'.'
   }
  }
  result.elapsed=performance.now()-start
  self.postMessage({stage:'done',result})
 }catch(error){
  const result:Solution={status:'numerical-error',message:error instanceof Error?error.message:'An unexpected solver error occurred.',steps:[]}
  self.postMessage({stage:'done',result})
 }
}
