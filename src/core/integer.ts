import {domainRows} from './integerBounds'
import {close,dot,linearBoundClose,errorResult} from './models'
import type {BranchNode,LP,Options,Solution,Trace} from './models'
import {resources,solveLP} from './lp'

type Node={id:number;parent?:number;depth:number;condition:string;rows:LP['rows']}
const integral=(x:number)=>Math.abs(x-Math.round(x))<=1e-7
const feasible=(model:LP,x:number[])=>model.rows.every(r=>{
 const activity=dot(r.a,x)
 return linearBoundClose(r.a,x,activity,r.b)||(r.op==='<='?activity<r.b:r.op==='>='&&activity>r.b)
})

export function branchBound(model:LP,options:Options):Solution{
 const start=performance.now()
 const discrete=model.variables.flatMap((_,i)=>model.domains?.[i]&&model.domains[i]!=='continuous'?[i]:[])
 const signs=model.sense==='max'?1:-1
 const initial:LP={...model,rows:[...model.rows,...domainRows(model)]}
 const pending:Node[]=[{id:1,depth:0,condition:'Root relaxation',rows:initial.rows}]
 const steps:Trace[]=[]
 const tree:BranchNode[]=[]
 let incumbent:{objective:number;values:number[]}|undefined
 let nextId=2

 const record=(node:Node,status:BranchNode['status'],detail:string,bound?:number,x?:number[])=>{
  tree.push({id:node.id,parent:node.parent,depth:node.depth,condition:node.condition,status,bound})
  steps.push({title:'Node '+node.id+' · '+node.condition,detail,headers:x?[...model.variables,'Relaxation objective']:undefined,rows:x?['Relaxed solution']:undefined,table:x&&bound!==undefined?[[...x,bound]]:undefined})
 }
 const limited=(status:'iteration-limit'|'time-limit'|'numerical-error',message:string):Solution=>incumbent?{
  status:'feasible',message,steps,tree,...incumbent,resources:resources(initial,incumbent.values)
 }:{...errorResult(status,message,steps),tree}

 while(pending.length){
  const remaining=options.seconds-(performance.now()-start)/1000
  if(remaining<=0)return limited('time-limit','The search reached its time limit before proving optimality.')
  if(tree.length>=options.limit)return limited('iteration-limit','The search reached its node limit before proving optimality.')
  const node=pending.pop()!
  const relaxation=solveLP({...model,rows:node.rows},{method:'two-phase',limit:options.limit,seconds:remaining},false)
  if(relaxation.status==='infeasible'){
   record(node,'infeasible','The continuous relaxation is infeasible. Prune this branch.')
   continue
  }
  if(relaxation.status!=='optimal'||!relaxation.values||relaxation.objective===undefined){
   record(node,'limited','The relaxation returned '+relaxation.status+'. This branch remains unresolved.')
   if(relaxation.status==='unbounded'){
    const remainingNodes=options.limit-tree.length
    const remainingSeconds=options.seconds-(performance.now()-start)/1000
    if(!incumbent&&(remainingNodes<1||remainingSeconds<=0))return limited(remainingNodes<1?'iteration-limit':'time-limit','The unbounded relaxation still needs an integer feasibility check.')
    const certificate=incumbent?undefined:branchBound({...model,objective:model.objective.map(()=>0)},{...options,limit:remainingNodes,seconds:remainingSeconds})
    if(incumbent||certificate?.values){
     steps.push({title:'Unboundedness certificate',detail:'An integer-feasible point exists and a continuous relaxation has an improving recession ray. With rational model coefficients, an integer multiple of the ray preserves the discrete coordinates.'})
     return {...errorResult('unbounded','The integer model has an improving recession direction and an integer-feasible point.',steps),tree}
    }
    if(certificate?.status==='infeasible')return {...errorResult('infeasible','The independent integer feasibility search ruled out every integer decision.',[...steps,...certificate.steps]),tree}
    return limited(certificate?.status==='time-limit'?'time-limit':'iteration-limit','The search could not establish integer feasibility for the unbounded relaxation.')
   }
   const status=relaxation.status==='time-limit'||relaxation.status==='iteration-limit'?relaxation.status:'numerical-error'
   return limited(status,'The search stopped when a relaxation reached '+relaxation.status+'.')
  }
  const x=relaxation.values,bound=relaxation.objective
  if(incumbent&&signs*bound<=signs*incumbent.objective){
   record(node,'pruned','This relaxation cannot improve the incumbent objective.',bound,x)
   continue
  }
  const j=discrete.find(i=>!integral(x[i]))
  if(j===undefined){
   const values=x.map((v,i)=>discrete.includes(i)?Math.round(v):v)
   if(!feasible(initial,values))return limited('numerical-error','A near-integer relaxation failed feasibility after rounding.')
   const objective=dot(model.objective,values)
   if(!close(objective,bound,1e-9))return limited('numerical-error','Rounding an almost-integer relaxation changed the objective beyond tolerance.')
   if(!incumbent||signs*objective>signs*incumbent.objective)incumbent={objective,values}
   record(node,'incumbent','The relaxation satisfies all integer domains and updates the best feasible solution.',bound,x)
   continue
  }
  const floor=Math.floor(x[j]),ceil=floor+1
  const depth=node.depth+1,parent=node.id,name=model.variables[j]
  const a=model.variables.map((_,i)=>Number(i===j))
  const left:Node={id:nextId++,parent,depth,condition:name+' ≤ '+floor,rows:[...node.rows,{label:name+' upper branch',a,op:'<=',b:floor}]}
  const right:Node={id:nextId++,parent,depth,condition:name+' ≥ '+ceil,rows:[...node.rows,{label:name+' lower branch',a,op:'>=',b:ceil}]}
  pending.push(right,left)
  record(node,'branched',name+' has a fractional value. Branch into '+left.condition+' and '+right.condition+'.',bound,x)
 }
 if(!incumbent)return {...errorResult('infeasible','Every leaf of the branch-and-bound search is infeasible.',steps),tree}
 return {status:'optimal',message:'All branches were resolved and the best integer-feasible decision is optimal.',steps,tree,...incumbent,resources:resources(initial,incumbent.values)}
}
