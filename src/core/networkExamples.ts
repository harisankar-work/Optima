import type {Network,NetworkEdge,NetworkMethod,NetworkNode} from './models'

export function newNetworkNode(id:string,x=500,y=500):NetworkNode{
 return {id,label:id,balance:0,x,y}
}

export function newNetworkEdge(id:string,from:string,to:string):NetworkEdge{
 return {id,from,to,weight:1,capacity:1,cost:0}
}

type Route=[string,string,number,number?]
const network=(name:string,labels:string[],routes:Route[],directed=true,balances:number[]=[]):Network=>{
 const nodes=labels.map((label,i)=>({...newNetworkNode(String.fromCharCode(65+i),
  i===0?65:i===labels.length-1?935:390+i*80,
  i===0||i===labels.length-1?500:i%2===0?760:245),label,balance:balances[i]??0}))
 return {kind:'network',name,unit:'km',flowUnit:'units',costUnit:'₹',directed,source:nodes[0].id,target:nodes.at(-1)!.id,nodes,
  edges:routes.map(([from,to,value,cost],i)=>({...newNetworkEdge('E'+(i+1),from,to),weight:value,capacity:Math.max(0,value),cost:cost??0}))}
}

export const emptyNetwork:Network={kind:'network',name:'Untitled Network',unit:'',flowUnit:'',costUnit:'',directed:true,source:'A',target:'B',
 nodes:[newNetworkNode('A',150,500),newNetworkNode('B',850,500)],edges:[]}

export const networkExamples:{model:Network;method:NetworkMethod;expected:number;description:string;assumption:string;interpretation:string}[]=[
 {model:network('Delivery Route Optimization',['Depot','North junction','South junction','Customer'],[['A','B',4],['A','C',2],['C','B',1],['B','D',3],['C','D',8]]),
  method:'dijkstra',expected:6,description:'Find the shortest distance from the depot to a delivery stop.',assumption:'One-way links have fixed nonnegative distances. Compare path sums after each relaxation.',interpretation:'Drive A → C → B → D. The route covers 2 + 1 + 3 = 6 km.'},
 {model:network('Warehouse-to-Store Distribution',['Warehouse','East hub','West hub','Stores'],[['A','B',5],['A','C',4],['B','D',4],['C','D',4],['B','C',2]]),
  method:'max-flow',expected:8,description:'Find the maximum number of units that can reach a group of stores.',assumption:'Hubs conserve flow. The last two links deliver at most 4 units each.',interpretation:'Up to 8 units can arrive. The two links into the stores cap total delivery.'},
 {model:network('Telecommunications Infrastructure',['Exchange','North tower','South tower','Remote tower'],[['A','B',4],['A','C',2],['B','C',1],['C','D',3],['B','D',6]],false),
  method:'kruskal',expected:6,description:'Connect four sites while minimizing total installed cable length.',assumption:'Links are undirected and interchangeable. Extra cycles do not improve connectivity.',interpretation:'Install B–C, A–C and C–D for 1 + 2 + 3 = 6 km.'},
 {model:{...network('Road Network Planning',['Junction 1','Transfer 1','Transfer 2','Terminal'],[['A','B',4],['A','C',5],['B','C',-2],['C','D',3],['B','D',6]]),unit:'score units'},
  method:'floyd-warshall',expected:5,description:'Compare travel scores among all destinations when a transfer gives a credit.',assumption:'Scores include a −2 transfer credit. There is no cycle, so no credit can be repeated.',interpretation:'The best A-to-D score is 4 − 2 + 3 = 5 via B and C. Read the final all-pairs matrix for other routes.'},
 {model:{...network('Pipeline Network Capacity',['Inlet','Station A','Station B','Outlet'],[['A','B',7],['A','C',4],['B','D',5],['C','D',6],['B','C',3]]),flowUnit:'m³/min'},
  method:'max-flow',expected:11,description:'Determine steady throughput through a small pipeline network.',assumption:'Arc capacity is fixed and flow is conserved at stations. Inlet capacity totals 11.',interpretation:'The network can deliver 11 m³/min. The source and outlet cuts both cap throughput at 11.'},
 {model:network('Supply Chain Bottleneck Identification',['Plant','Sorting hub','Lane East','Lane West','Market'],[['A','B',10],['B','C',3],['B','D',2],['C','E',7],['D','E',7]]),
  method:'max-flow',expected:5,description:'Identify the lanes limiting delivery from the plant to a market.',assumption:'The two arcs leaving the sorting hub have combined capacity 5. Every other cut has capacity at least 5.',interpretation:'The two sorting-hub exits are the bottleneck. Increasing plant capacity alone cannot improve the current 5-unit flow.'},
 {model:network('Minimum-Cost Logistics Distribution',['Plant 1','Plant 2','Store 1','Store 2'],[['A','C',4,1],['A','D',4,3],['B','C',3,4],['B','D',3,1]],true,[4,3,-2,-5]),
  method:'min-cost-flow',expected:11,description:'Meet both store demands at the lowest total shipping cost.',assumption:'Supply and demand total 7. Routes have capacities and constant per-unit costs.',interpretation:'Send 2 from A to C, 2 from A to D and 3 from B to D. The cost is 2 × ₹1 + 2 × ₹3 + 3 × ₹1 = ₹11.'}
]
