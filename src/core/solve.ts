import {modelSchema,errorResult,methods} from './models'
import type {LP,Model,Options,Solution,Verification} from './models'

export async function educate(input:Model,options:Options,checkLP?:(model:LP,result:Solution,options:Options)=>Promise<Verification>):Promise<Solution>{
 const parsed=modelSchema.safeParse(input)
 if(!parsed.success)return errorResult('invalid',parsed.error.issues.map(i=>i.message).join(' '))
 if(!Number.isInteger(options.limit)||options.limit<1||options.limit>500||!Number.isFinite(options.seconds)||options.seconds<=0||options.seconds>30)return errorResult('invalid','Enter 1–500 iterations and a time limit of up to 30 seconds.')
 const m=parsed.data
 if(!methods[m.kind].some(method=>method.value===options.method))return errorResult('invalid','Select a method for this model type.')
 if(m.kind==='tsp')return (await import('./tsp')).solveTSP(m,options,checkLP)
 if(m.kind==='network')return (await import('./network')).solveNetwork(m,options,checkLP)
 if(m.kind==='schedule')return (await import('./schedule')).solveSchedule(m,options,checkLP)
 if(m.kind==='lp'){
  const integer=m.domains?.some(x=>x!=='continuous')
  if(integer&&options.method!=='branch-bound')return errorResult('invalid','Choose Branch and Bound to enforce integer or binary decision variables.')
  if(options.method==='branch-bound'){
   if(!integer)return errorResult('invalid','Set at least one decision variable to Integer or Binary.')
   return (await import('./integer')).branchBound(m,options)
  }
  const {solveLP}=await import('./lp')
  return solveLP(m,options)
 }
 const lib=await import('./matrix')
 return m.kind==='transport'?lib.transportation(m,options):lib.hungarian(m,options)
}
