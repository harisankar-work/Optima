import type {TSP,TSPCity,TSPMethod} from './models'

export function tspCity(id:string,x:number,y:number,label=id):TSPCity{
 return {id,label,x,y}
}

export function tspLayout(size:number){
 return Array.from({length:size},(_,i)=>({
  x:Math.round(80*Math.sin(i*2*Math.PI/size))||0,
  y:Math.round(55*Math.cos(i*2*Math.PI/size))||0
 }))
}

export function tspMatrix(name:string,costs:TSP['costs'],mode:TSP['mode']='symmetric',unit='',coordinates?:[number,number][]):TSP{
 const layout=tspLayout(costs.length)
 const cities=layout.map(({x,y},i)=>{
  const id=i<26?String.fromCharCode(65+i):'C'+(i+1)
  const point=coordinates?.[i]
  return tspCity(id,point?.[0]??x,point?.[1]??y)
 })
 return {kind:'tsp',name,mode,unit,start:cities[0].id,cities,costs}
}

export const emptyTSP=tspMatrix('Untitled Tour',[[0,1],[1,0]])
export const tspSymmetric=tspMatrix('Delivery Vehicle Routing',[[0,10,15,20],[10,0,35,25],[15,35,0,30],[20,25,30,0]],'symmetric','km')
export const tspAsymmetric=tspMatrix('Salesperson Visit Scheduling',[[0,3,8,9],[7,0,2,6],[5,4,0,1],[2,7,6,0]],'asymmetric','minutes')
const euclidean=(name:string,points:[number,number][],unit:string)=>tspMatrix(name,points.map(()=>points.map(()=>0)),'euclidean',unit,points)
export const tspSquare=euclidean('Manufacturing Tool-Path Optimization',[[0,0],[1,0],[1,1],[0,1]],'m')
export const tspExamples:{model:TSP;method:TSPMethod;expected:number;description:string;assumption:string;interpretation:string}[]=[
 {model:tspSymmetric,method:'held-karp',expected:80,description:'Visit three customers and return to the depot.',assumption:'One vehicle, symmetric distances, each stop visited once, no loading limits or time windows.',interpretation:'A → B → D → C → A uses 10 + 25 + 30 + 15 = 80 km.'},
 {model:tspAsymmetric,method:'tsp-branch',expected:8,description:'Plan a closed schedule across four offices with one-way travel costs.',assumption:'Direction changes travel time. Visits have no appointment windows.',interpretation:'A → B → C → D → A takes 3 + 2 + 1 + 2 = 8 minutes. Each departure already uses its cheapest edge.'},
 {model:euclidean('Warehouse Picking',[[0,0],[1,0],[3,0],[4,0],[6,0]],'m'),method:'held-karp',expected:12,
  description:'Tour picking stations on a straight warehouse aisle.',assumption:'Straight-line travel, one picker, unlimited carrying capacity and no congestion.',interpretation:'A closed tour must reach both endpoints, a separation of 6 m. Walking out and back achieves 12 m.'},
 {model:tspMatrix('Field-Service Technician Routing',[[0,2,null,13,10],[8,0,3,null,12],[11,10,0,2,null],[null,9,8,0,4],[1,null,13,6,0]],'asymmetric','travel units'),
  method:'tsp-branch',expected:12,description:'Visit service calls around unavailable one-way links.',assumption:'One technician, one visit per site, no service durations or time windows.',interpretation:'A → B → C → D → E → A uses every row minimum and totals 12.'},
 {model:tspSquare,method:'tsp-enumeration',expected:4,description:'Visit corner positions and return the tool to its origin.',assumption:'The tool moves along straight segments. Acceleration, clearance and operation time are excluded.',interpretation:'The four sides of the unit square sum to 4 m. Each visited link costs at least 1 m.'},
 {model:tspMatrix('Multi-City Business Travel',[[0,3,5],[3,0,4],[5,4,0]],'symmetric','cost units'),
  method:'tsp-enumeration',expected:12,description:'Compare a closed three-city business itinerary.',assumption:'Prices are fixed and symmetric. Airport connections, schedules and stays are excluded.',interpretation:'Any closed tour uses all three links and costs 3 + 4 + 5 = 12.'}
]

export function generateTSP(model:TSP,seed:number){
 let state=seed>>>0
 const next=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2**32}
 const costs=model.cities.map((_,i)=>model.cities.map((__,j)=>i===j?0:1+Math.floor(99*next())))
 if(model.mode==='symmetric')costs.forEach((row,i)=>row.forEach((_,j)=>{if(j<i)row[j]=costs[j][i]}))
 const cities=model.cities.map(city=>model.mode==='euclidean'?{...city,x:Math.floor(100*next()),y:Math.floor(100*next())}:city)
 return {...model,costs,cities}
}
