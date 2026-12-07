import type {Highs} from 'highs'
import type {Model,Options,Solution} from './models'
import {educate} from './solve'

let runtime:Promise<Highs>|undefined
self.onmessage=async (e:MessageEvent<{model:Model; options:Options}>)=>{
 const start=performance.now()
 const {model,options}=e.data
 try{
  const result=await educate(model,options)
  self.postMessage({stage:'verification'})
  if(['optimal','infeasible','unbounded'].includes(result.status)){
   try{
    runtime??=Promise.all([import('highs'),import('highs/runtime?url')]).then(([loader,wasm])=>loader.default({locateFile:()=>wasm.default}))
    const [highs,{verify}]=await Promise.all([runtime,import('./verification')])
    result.verification=verify(model,result,options,highs)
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
