import type {LP} from './models'
export function domainRows(m:LP):LP['rows']{
 return m.variables.flatMap((name,i)=>m.domains?.[i]==='binary'?[{label:name+' binary upper bound',a:m.variables.map((_,j)=>Number(i===j)),op:'<=' as const,b:1}]:[])
}
