import type {TSP,TSPCity} from './models'
import {ticks} from './networkGraph'

function distance(a:TSPCity,b:TSPCity){
 const dx=ticks(a.x)-ticks(b.x),dy=ticks(a.y)-ticks(b.y)
 const square=dx*dx+dy*dy
 // Compare exact integers across the half-tick boundary.
 const root=Math.floor(Math.sqrt(square))
 return 4*square>=(2*root+1)**2?root+1:root
}

export function tspCosts(model:TSP){
 return model.cities.map((city,i)=>model.cities.map((other,j)=>{
  if(i===j||model.costs[i][j]===null||model.mode==='euclidean'&&model.costs[j][i]===null)return Infinity
  return model.mode==='euclidean'?distance(city,other):ticks(model.costs[i][j]!)
 }))
}

export function tourCost(costs:number[][],route:number[]){
 let total=0
 for(let i=1;i<route.length;i++)total+=costs[route[i-1]][route[i]]
 return total
}
