import {z} from 'zod'

const num = z.number().finite().min(-1e12).max(1e12)
const quantity = num.min(0)
const label = z.string().trim().min(1).max(80)
const labels = z.array(label).min(1).max(40)
const vector = z.array(num).min(1).max(40)
const costs = z.array(z.array(num.nullable()).min(1).max(40)).min(1).max(40)
const named = {name:label, unit:z.string().max(40)}
const scheduleNumber=z.number().finite().min(0).max(1e6).refine(value=>
 Math.abs(value-Math.round(value*1000)/1000)<=Number.EPSILON*value,'Use up to three decimal places.')
const activityId=z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,15}$/,'Use a valid activity ID.')
const activitySchema=z.object({
 id:activityId,label,predecessors:z.array(activityId).max(39),duration:scheduleNumber,
 optimistic:scheduleNumber,likely:scheduleNumber,pessimistic:scheduleNumber,
 minimum:scheduleNumber,crashRate:scheduleNumber
})
export const scheduleSchema=z.object({...named,kind:z.literal('schedule'),costUnit:z.string().max(40),deadline:scheduleNumber.optional(),activities:z.array(activitySchema).min(1).max(40)})
export const modelSchema = z.discriminatedUnion('kind',[
  z.object({...named, kind:z.literal('lp'), sense:z.enum(['max','min']), variables:labels, domains:z.array(z.enum(['continuous','integer','binary'])).max(40).optional(), objective:vector, rows:z.array(z.object({label, a:vector, op:z.enum(['<=','>=','=']), b:num})).min(1).max(40)}),
  z.object({...named, kind:z.literal('transport'), sources:labels, destinations:labels, supply:z.array(quantity).max(40), demand:z.array(quantity).max(40), costs}),
  z.object({...named, kind:z.literal('assignment'), sense:z.enum(['max','min']), agents:labels, tasks:labels, costs}),
  scheduleSchema,
]).superRefine((m,ctx)=>{
  const error = (message:string)=>ctx.addIssue({code:'custom',message})
  if(m.kind==='lp'){
    if(new Set(m.variables).size!==m.variables.length)error('Variable names must be unique.')
    if(m.domains&&m.domains.length!==m.variables.length)error('Each variable requires a domain.')
    if(m.objective.length!==m.variables.length || m.rows.some(r=>r.a.length!==m.variables.length))error('Every row must match the number of variables.')
  } else if(m.kind==='schedule'){
    if(new Set(m.activities.map(a=>a.id)).size!==m.activities.length)error('Activity IDs must be unique.')
  } else {
    const rows=m.kind==='transport'?m.sources.length:m.agents.length
    const cols=m.kind==='transport'?m.destinations.length:m.tasks.length
    if(m.costs.length!==rows || m.costs.some(r=>r.length!==cols))error('The cost matrix must match the row and column labels.')
    if(m.kind==='transport' && (m.supply.length!==rows || m.demand.length!==cols))error('Supply and demand must match the table dimensions.')
  }
})
export type Model=z.infer<typeof modelSchema>
export type Schedule=Extract<Model,{kind:'schedule'}>
export type Activity=Schedule['activities'][number]
export type OptimizationModel=Exclude<Model,Schedule>
export type LP=Extract<Model,{kind:'lp'}>
export type Transport=Extract<Model,{kind:'transport'}>
export type Assignment=Extract<Model,{kind:'assignment'}>
export type Method='cpm'|'pert'|'crash'|'branch-bound'|'simplex'|'two-phase'|'big-m'|'dual'|'graphical'|'northwest'|'least-cost'|'vogel'|'stepping-stone'|'hungarian'
export type Status='optimal'|'feasible'|'infeasible'|'unbounded'|'iteration-limit'|'time-limit'|'numerical-error'|'invalid'
export type Trace={title:string; detail:string; headers?:string[]; rows?:string[]; table?:number[][]; symbolic?:number[]; ratios?:Array<number|null>; pivot?:[number,number]; operations?:string[]}
export type Verification={status:string; matches:boolean; objective?:number; reason?:string}
export type Resource={label:string; used:number; limit:number; slack:number; binding:boolean; shadow?:number; lower?:number; upper?:number}
export type BranchNode={id:number;parent?:number;depth:number;condition:string;status:'branched'|'incumbent'|'pruned'|'infeasible'|'limited';bound?:number}
export type Solution={
  status:Status; message:string; objective?:number; values?:number[]; matrix?:number[][]; rowNames?:string[]; colNames?:string[];
  steps:Trace[]; resources?:Resource[]; reduced?:number[]; objectiveRanges?:{lower:number;upper:number}[]; alternate?:boolean; degenerate?:boolean; verification?:Verification;
  schedule?:ScheduleReport; vertices?:number[][]; tree?:BranchNode[]; elapsed?:number; dual?:string[]
}
export type ScheduleTiming={id:string; label:string; predecessors:string[]; duration:number; es:number; ef:number; ls:number; lf:number; totalFloat:number; freeFloat:number; critical:boolean; variance?:number; reduction?:number}
export type ScheduleReport={
 mode:'cpm'|'pert'|'crash'; activities:ScheduleTiming[]; duration:number; criticalPath:string[]; criticalCount:string;
 pert?:{variance:number; deviation:number; deadline?:number; probability?:number};
 crash?:{normalDuration:number; fastestDuration:number; deadline:number; cost?:number}
}
export type Options={method:Method; limit:number; seconds:number}
export const EPS=1e-8
export const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
export const dot=(a:number[],b:number[])=>sum(a.map((v,i)=>v*b[i]))
export const close=(a:number,b:number,tol=1e-7)=>Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b))
// Material flows are nonnegative. A zero shipment cannot satisfy a small positive balance.
export const conserved=(a:number,b:number)=>Math.abs(a-b)<=1e-7*Math.max(Math.abs(a),Math.abs(b))
export function linearBoundClose(a:number[],x:number[],activity:number,bound:number){
 const roundoff=64*Number.EPSILON*a.reduce((total,coefficient,i)=>total+Math.abs(coefficient*x[i]),0)
 return Math.abs(activity-bound)<=1e-7*Math.max(Math.abs(activity),Math.abs(bound))+roundoff
}
export const errorResult=(status:Status,message:string,steps:Trace[]=[]):Solution=>({status,message,steps})
export const methods:Record<Model['kind'],{value:Method;label:string}[]>={
 lp:[{value:'simplex',label:'Simplex'},{value:'two-phase',label:'Two-Phase Simplex'},{value:'big-m',label:'Symbolic Big M'},{value:'dual',label:'Dual Simplex'},{value:'graphical',label:'Graphical Method'},{value:'branch-bound',label:'Branch and Bound'}],
 transport:[{value:'vogel',label:'Vogel + MODI'},{value:'northwest',label:'Northwest Corner + MODI'},{value:'least-cost',label:'Least Cost + MODI'},{value:'stepping-stone',label:'Vogel + Stepping Stone'}],
 assignment:[{value:'hungarian',label:'Hungarian Method'}],
 schedule:[{value:'cpm',label:'Critical Path Method (CPM)'},{value:'pert',label:'PERT'},{value:'crash',label:'Project crashing'}]
}
