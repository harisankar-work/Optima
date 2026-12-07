import {tspSymmetric} from './tspExamples'
import {networkExamples} from './networkExamples'
import type {Activity,LP,Method,OptimizationModel,Schedule} from './models'
export const product:LP={kind:'lp',name:'Manufacturing Product Mix',unit:'₹',sense:'max',variables:['Chairs','Tables'],objective:[40,30],rows:[{label:'Machine hours',a:[2,1],op:'<=',b:40},{label:'Assembly hours',a:[1,2],op:'<=',b:50}]}
const transport:OptimizationModel={kind:'transport',name:'Warehouse Distribution',unit:'₹',sources:['North depot','South depot','East depot'],destinations:['Pune','Mumbai','Nashik'],supply:[30,40,20],demand:[20,35,35],costs:[[8,6,10],[9,12,13],[14,9,7]]}
const assignment:OptimizationModel={kind:'assignment',name:'Employee Assignment',unit:'hours',sense:'min',agents:['Analyst A','Analyst B','Analyst C'],tasks:['Planning','Forecasting','Reporting'],costs:[[9,2,7],[6,4,3],[5,8,1]]}
export function newActivity(id:string):Activity{
 return {id,label:'Activity '+id,predecessors:[],duration:1,optimistic:1,likely:1,pessimistic:1,minimum:1,crashRate:0}
}
const task=(id:string,label:string,predecessors:string[],duration:number,minimum:number,crashRate:number):Activity=>({
 id,label,predecessors,duration,minimum,crashRate,optimistic:Math.max(0,duration-1),likely:duration,pessimistic:duration+1
})
export const launchSchedule:Schedule={
 kind:'schedule',name:'Product Launch Schedule',unit:'days',costUnit:'₹',deadline:8,
 activities:[task('A','Outline',[],3,2,100),task('B','Build',['A'],4,2,80),task('C','Prepare campaign',['A'],2,1,50),task('D','Launch',['B','C'],2,1,120)]
}
export const starter={lp:product,transport,assignment,schedule:launchSchedule,network:networkExamples[0].model,tsp:tspSymmetric}
export const scheduleExamples:{model:Schedule;method:Method;description:string;assumption:string;expected:number}[]=[
 {model:launchSchedule,method:'cpm',description:'Coordinate a product launch and identify activities with scheduling flexibility.',assumption:'Activities start after their predecessors finish. Resources are available when needed.',expected:9},
 {model:{...launchSchedule,name:'Supplier Onboarding PERT',deadline:9,activities:launchSchedule.activities.map((a,i)=>({...a,label:['Scope work','Qualify supplier','Prepare contract','Activate supplier'][i]}))},method:'pert',description:'Estimate onboarding time from optimistic, likely and pessimistic durations.',assumption:'The deadline estimate uses a normal approximation for one critical path and assumes independent durations.',expected:9},
 {model:{...launchSchedule,name:'Accelerated Product Launch'},method:'crash',description:'Meet an eight-day launch deadline at the lowest additional direct cost.',assumption:'Activity reductions are divisible and costs are linear up to the minimum duration.',expected:80}
]
export const examples:{model:OptimizationModel;description:string; assumption:string; expected:number}[]=[
 {model:product,description:'Choose how many chairs and tables to make with limited machine and assembly hours.',assumption:'Production is divisible and profit per unit stays constant.',expected:1000},
 {model:transport,description:'Meet demand in three cities while minimizing the cost of shipments from three depots.',assumption:'Shipping costs are constant per unit on each route.',expected:755},
 {model:assignment,description:'Assign analysts to tasks to minimize total completion time.',assumption:'Each task requires one analyst, and each analyst can complete one task.',expected:9},
 {model:{...product,name:'Factory Production Planning',variables:['Standard units','Premium units'],objective:[20,30],rows:[{label:'Production hours',a:[1,2],op:'<=',b:100},{label:'Premium demand',a:[0,1],op:'<=',b:30}]},description:'Allocate production hours between standard and premium units.',assumption:'Hours and production volumes are divisible.',expected:2000},
 {model:{...product,name:'Marketing Budget Allocation',unit:'leads',variables:['Search packages','Social packages'],objective:[30,20],rows:[{label:'Budget',a:[5,2],op:'<=',b:100},{label:'Social reach limit',a:[0,1],op:'<=',b:25}]},description:'Distribute a campaign budget to maximize expected leads.',assumption:'Packages are divisible, with constant marginal lead rates.',expected:800},
 {model:{...product,name:'Supplier Selection',sense:'min',variables:['Supplier A','Supplier B'],objective:[6,9],rows:[{label:'Total demand',a:[1,1],op:'=',b:100},{label:'Supplier A capacity',a:[1,0],op:'<=',b:65}]},description:'Allocate purchase volumes between two vendors at minimum cost.',assumption:'Purchases are divisible and unit prices are fixed.',expected:705},
 {model:{...product,name:'Portfolio Allocation',unit:'return units',variables:['Fund A','Fund B'],objective:[.08,.05],rows:[{label:'Capital',a:[1,1],op:'=',b:100},{label:'Allocation cap for Fund A',a:[1,0],op:'<=',b:40}]},description:'Maximize modeled expected return subject to an allocation cap.',assumption:'Linear expected returns, no short sales, fees, uncertainty model, or covariance term.',expected:6.2},
 {model:{...transport,name:'Transportation Cost Minimization'},description:'Find a minimum-cost shipment plan for a balanced network.',assumption:'Routes are available with constant shipping costs.',expected:755},
 {model:{...product,name:'Workforce Scheduling',unit:'staff-hours',sense:'min',variables:['Day shift','Overlap shift','Evening shift'],domains:['integer','integer','integer'],objective:[8,6,8],rows:[{label:'Day coverage',a:[1,1,0],op:'>=',b:4},{label:'Evening coverage',a:[0,1,1],op:'>=',b:5},{label:'Overlap staffing cap',a:[0,1,0],op:'<=',b:3}]},description:'Choose whole-person staffing counts for two coverage periods and an overlap shift.',assumption:'Shift coverage and staffing-hour costs are fixed. Workers within a shift are interchangeable.',expected:42},
 {model:{...product,name:'Capital Budget Knapsack',unit:'benefit points',variables:['Project A','Project B','Project C'],domains:['binary','binary','binary'],objective:[12,11,9],rows:[{label:'Capital budget',a:[6,5,4],op:'<=',b:10}]},description:'Choose a set of indivisible initiatives within a fixed budget.',assumption:'Each initiative may be selected once. Benefits are additive and independent.',expected:21},
 {model:{...transport,name:'Supply Chain Allocation'},description:'Allocate inventory across demand points while honoring available stock.',assumption:'Supply, demand and costs are known for one planning period.',expected:755},
]
