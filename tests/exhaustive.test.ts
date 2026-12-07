import {expect,it} from 'vitest'
import {hungarian,transportation} from '../src/core/matrix'
import {branchBound} from '../src/core/integer'
import {solveLP} from '../src/core/lp'
import type {Assignment,LP,Method,Transport} from '../src/core/models'

const options=(method:Method)=>({method,limit:300,seconds:5})
const costs=[-2,3,null] as const

function matrices(rows:number,columns:number){
 return Array.from({length:costs.length**(rows*columns)},(_,index)=>
  Array.from({length:rows},(_,i)=>
   Array.from({length:columns},(_,j)=>costs[Math.floor(index/costs.length**(i*columns+j))%costs.length])))
}

function assignmentOracle(m:Assignment){
 const size=Math.max(m.agents.length,m.tasks.length)
 const totals:number[]=[]
 function enumerate(row:number,columns:number[],total:number){
  if(row===size){totals.push(total);return}
  for(const col of columns){
   const cost=row<m.agents.length&&col<m.tasks.length?m.costs[row][col]:0
   if(cost!==null)enumerate(row+1,columns.filter(j=>j!==col),total+cost)
  }
 }
 enumerate(0,Array.from({length:size},(_,i)=>i),0)
 return totals.length?(m.sense==='max'?Math.max(...totals):Math.min(...totals)):undefined
}

function transportationOracle(m:Transport){
 const s=[...m.supply],d=[...m.demand],cost=m.costs.map(r=>[...r])
 const gap=s.reduce((a,b)=>a+b)-d.reduce((a,b)=>a+b)
 if(gap>0){d.push(gap);cost.forEach(r=>r.push(0))}
 if(gap<0){s.push(-gap);cost.push(d.map(()=>0))}
 let best=Infinity
 function enumerate(index:number,total:number){
  if(index===s.length*d.length){
   if(s.every(v=>v===0)&&d.every(v=>v===0))best=Math.min(best,total)
   return
  }
  const i=Math.floor(index/d.length),j=index%d.length,c=cost[i][j]
  const maximum=c===null?0:Math.min(s[i],d[j])
  for(let q=0;q<=maximum;q++){
   s[i]-=q;d[j]-=q
   enumerate(index+1,total+q*(c??0))
   s[i]+=q;d[j]+=q
  }
 }
 enumerate(0,0)
 return Number.isFinite(best)?best:undefined
}

it('checks all 2-by-3 and 3-by-2 matrices with three edge values in both senses',()=>{
 let count=0
 for(const [rows,columns] of [[2,3],[3,2]]){
  const agents=Array.from({length:rows},(_,i)=>'A'+i),tasks=Array.from({length:columns},(_,i)=>'T'+i)
  for(const matrix of matrices(rows,columns))for(const sense of ['min','max'] as const){
   const m:Assignment={kind:'assignment',name:'Enumerated assignment',unit:'',agents,tasks,costs:matrix,sense}
   const expected=assignmentOracle(m),result=hungarian(m,options('hungarian'))
   if(result.objective!==expected || result.status!==(expected===undefined?'infeasible':'optimal'))throw Error(JSON.stringify({m,expected,result}))
   count++
  }
 }
 expect(count).toBe(2916)
})

it('checks all 2-by-2 transport tables with three edge values and capacities 0–2',()=>{
 const methods=['vogel','northwest','least-cost','stepping-stone'] as const
 const capacities=Array.from({length:9},(_,i)=>[Math.floor(i/3),i%3])
 let count=0
 for(const matrix of matrices(2,2))for(const supply of capacities)for(const demand of capacities){
  const m:Transport={kind:'transport',name:'Enumerated transport',unit:'',sources:['A','B'],destinations:['X','Y'],supply,demand,costs:matrix}
  const expected=transportationOracle(m)
  for(const method of methods){
   const result=transportation(m,options(method))
   if(result.objective!==expected || result.status!==(expected===undefined?'infeasible':'optimal'))throw Error(JSON.stringify({m,method,expected,result}))
   count++
  }
 }
 expect(count).toBe(26244)
})

it('checks bounded discrete models through lattice enumeration',()=>{
 let count=0
 for(const x of ['binary','integer'] as const)for(const y of ['binary','integer'] as const)
 for(const c1 of [-2,0,3])for(const c2 of [-2,0,3])for(const op of ['<=','>=','='] as const)
 for(const k of [-2,-1,0,1,2])for(const sense of ['min','max'] as const){
  const m:LP={kind:'lp',name:'Enumerated lattice',unit:'',variables:['x','y'],domains:[x,y],objective:[c1,c2],sense,rows:[
   {label:'X cap',a:[1,0],op:'<=',b:3},{label:'Y cap',a:[0,1],op:'<=',b:3},{label:'Difference',a:[1,-1],op,b:k+.5},
  ]}
  const values:number[]=[]
  for(let i=0;i<=(x==='binary'?1:3);i++)for(let j=0;j<=(y==='binary'?1:3);j++){
   const gap=i-j,limit=k+.5
   if(op==='<='?gap<=limit:op==='>='?gap>=limit:gap===limit)values.push(c1*i+c2*j)
  }
  const expected=values.length?(sense==='max'?Math.max(...values):Math.min(...values)):undefined
  const result=branchBound(m,options('branch-bound'))
  if(result.objective!==expected || result.status!==(expected===undefined?'infeasible':'optimal'))throw Error(JSON.stringify({m,expected,result}))
  count++
 }
 expect(count).toBe(1080)
})

it('agrees on bounded LP slopes, signs, alternate optima and feasible boundaries',()=>{
 let count=0
 for(const c1 of [-3,0,1,5])for(const c2 of [-3,0,1,5])for(const b of [0,.5,1,2,4,6])
 for(const sense of ['min','max'] as const){
  const m:LP={kind:'lp',name:'Enumerated polygon',unit:'',variables:['x','y'],objective:[c1,c2],sense,rows:[
   {label:'X cap',a:[1,0],op:'<=',b:2},{label:'Y cap',a:[0,1],op:'<=',b:3},{label:'Sum cap',a:[1,1],op:'<=',b},
  ]}
  const points=[[0,0],[Math.min(2,b),0],[Math.min(2,b),Math.min(3,Math.max(0,b-2))],[Math.min(2,Math.max(0,b-3)),Math.min(3,b)],[0,Math.min(3,b)]]
  const scores=points.map(([x,y])=>c1*x+c2*y)
  const expected=sense==='max'?Math.max(...scores):Math.min(...scores)
  for(const method of ['simplex','two-phase','big-m','graphical'] as const){
   const result=solveLP(m,options(method))
   if(result.status!=='optimal'||Math.abs((result.objective??NaN)-expected)>1e-8||result.objective===undefined)throw Error(JSON.stringify({m,method,expected,result}))
   count++
  }
 }
 expect(count).toBe(768)
})

it('solves simple instances at the 40-variable and 40-row input limits',()=>{
 const labels=Array.from({length:40},(_,i)=>'v'+(i+1))
 const continuous:LP={kind:'lp',name:'Maximum input dimensions',unit:'',variables:labels,objective:labels.map(()=>1),sense:'max',rows:labels.map((label,i)=>({label,op:'<=',b:i+1,a:labels.map((_,j)=>Number(i===j))}))}
 expect(solveLP(continuous,options('simplex'))).toMatchObject({status:'optimal',objective:820})
 const costs=labels.map((_,i)=>labels.map((__,j)=>i===j?2:null))
 const matching:Assignment={kind:'assignment',name:'Maximum matching dimensions',unit:'',agents:labels,tasks:labels,costs,sense:'min'}
 expect(hungarian(matching,options('hungarian'))).toMatchObject({status:'optimal',objective:80})
 const shipment:Transport={kind:'transport',name:'Maximum transportation dimensions',unit:'',sources:labels,destinations:labels,supply:labels.map(()=>1),demand:labels.map(()=>1),costs}
 expect(transportation(shipment,options('vogel'))).toMatchObject({status:'optimal',objective:80})
})
