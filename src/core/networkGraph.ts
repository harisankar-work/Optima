import type {Network} from './models'

// With at most 40 edges and 10^7 ticks per input, the sum of all
// flow × cost products is at most 4 × 10^15, below MAX_SAFE_INTEGER.
export const scale=1000
export const ticks=(value:number)=>Math.round(value*scale)
export const units=(value:number)=>value/scale

export type Arc={id:string; index:number; from:number; to:number; weight:number; capacity:number; cost:number}
export function graph(model:Network){
 const ids=model.nodes.map(node=>node.id)
 const labels=model.nodes.map(node=>node.id+' · '+node.label)
 const index=new Map(ids.map((id,i)=>[id,i]))
 const arcs=model.edges.map((edge,i)=>({
  id:edge.id,index:i,from:index.get(edge.from)!,to:index.get(edge.to)!,
  weight:ticks(edge.weight),capacity:ticks(edge.capacity),cost:ticks(edge.cost)
 }))
 const oriented=model.directed?arcs:arcs.flatMap(arc=>arc.from===arc.to?[arc]:[arc,{...arc,from:arc.to,to:arc.from}])
 const outgoing:Arc[][]=ids.map(()=>[])
 for(const arc of oriented)outgoing[arc.from].push(arc)
 return {ids,labels,arcs,oriented,outgoing,size:ids.length,source:index.get(model.source)!,target:index.get(model.target)!}
}
export type Graph=ReturnType<typeof graph>

export function reachable(starts:number[],outgoing:number[][]){
 const visited=new Set(starts), queue=[...visited]
 for(const node of queue){
  for(const next of outgoing[node])if(!visited.has(next)){visited.add(next);queue.push(next)}
 }
 return visited
}

// Read the matrix from the previous phase. Even with negative cycles,
// magnitude grows by at most a factor of two per phase.
export function allPairs(size:number,arcs:readonly Pick<Arc,'from'|'to'|'weight'>[],observe?:(k:number,distances:number[][],changes:[number,number,number,number][])=>void){
 let distances=Array.from({length:size},(_,i)=>Array.from({length:size},(_,j)=>i===j?0:Infinity))
 for(const arc of arcs)distances[arc.from][arc.to]=Math.min(distances[arc.from][arc.to],arc.weight)
 for(let k=0;k<size;k++){
  const changes:[number,number,number,number][]=[]
  const previous=distances
  distances=previous.map((row,i)=>row.map((value,j)=>{
   const via=row[k]+previous[k][j]
   if(via>=value)return value
   if(observe)changes.push([i,j,value,via])
   return via
  }))
  observe?.(k,distances,changes)
 }
 return distances
}

export function findPath<T extends {from:number;to:number}>(size:number,source:number,target:number,arcs:readonly T[]){
 const adjacency:T[][]=Array.from({length:size},()=>[])
 for(const arc of arcs)adjacency[arc.from].push(arc)
 const queue=[source], endpoints=new Map<number,T>()
 const visited=new Set(queue)
 for(let i=0;i<queue.length&&!visited.has(target);i++){
  for(const arc of adjacency[queue[i]])if(!visited.has(arc.to)){
   visited.add(arc.to);endpoints.set(arc.to,arc);queue.push(arc.to)
  }
 }
 if(!visited.has(target))return {path:undefined,visited:queue}
 const path:T[]=[]
 for(let node=target;node!==source;){
  const arc=endpoints.get(node)!
  path.unshift(arc);node=arc.from
 }
 return {path,visited:queue}
}
