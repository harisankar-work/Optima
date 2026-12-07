import type {Model,Solution} from './models'
import {modelSchema,tspLimits} from './models'
import {tspMatrix} from './tspExamples'
import {backupSchema,maxBackupProjects,projectSchema} from './storage'
import type {Project} from './storage'

type Value=string|number
type Sheet=Value[][]
const maxBytes=2*1024*1024
const formulaPrefix=(s:string)=>/^'*[\s\uFEFF]*[=+\-@]/.test(s)||/^'*[\r\n\t]/.test(s)
const spreadsheetText=(s:Value):Value=>typeof s==='string'&&formulaPrefix(s)?"'"+s:s
const unescapeField=(s:Value)=>typeof s==='string'&&s.startsWith("'")&&formulaPrefix(s.slice(1))?s.slice(1):s
export function encode(m:Model):Sheet{
 if(m.kind==='tsp')return [
  ['Optima',1,m.kind,m.name,m.unit,m.mode,m.start],
  ['ID','City','X','Y',...m.cities.map(city=>city.id)],
  ...m.cities.map((city,i)=>[city.id,city.label,city.x,city.y,...m.costs[i].map(value=>value??'X')])
 ]
 if(m.kind==='network')return [
  ['Optima',1,m.kind,m.name,m.unit,m.directed?'directed':'undirected',m.source,m.target,m.flowUnit,m.costUnit],
  ['Node ID','Node label','Net supply','X','Y','Edge ID','From','To','Weight','Capacity','Cost'],
  ...Array.from({length:Math.max(m.nodes.length,m.edges.length)},(_,i)=>{
   const node=m.nodes[i],edge=m.edges[i]
   return [...(node?[node.id,node.label,node.balance,node.x,node.y]:['','','','','']),...(edge?[edge.id,edge.from,edge.to,edge.weight,edge.capacity,edge.cost]:['','','','','',''])]
  })
 ]
 if(m.kind==='schedule')return [
  ['Optima',1,m.kind,m.name,m.unit,m.costUnit,m.deadline??''],
  ['ID','Activity','Predecessors','Duration','Optimistic','Most likely','Pessimistic','Minimum duration','Crash cost per time unit'],
  ...m.activities.map(a=>[a.id,a.label,a.predecessors.join(','),a.duration,a.optimistic,a.likely,a.pessimistic,a.minimum,a.crashRate])
 ]
 const meta=['Optima',1,m.kind,m.name,m.unit,m.kind==='transport'?'min':m.sense]
 if(m.kind==='lp')return [meta,['Variables',...m.variables],['Objective',...m.objective],...(m.domains?[['Variable domains',...m.domains]]:[]),...m.rows.map(r=>[r.label,r.op,r.b,...r.a])]
 if(m.kind==='transport')return [meta,['Destinations',...m.destinations],['Demand',...m.demand],...m.sources.map((s,i)=>[s,m.supply[i],...m.costs[i].map(v=>v??'X')])]
 return [meta,['Tasks',...m.tasks],...m.agents.map((a,i)=>[a,...m.costs[i].map(v=>v??'X')])]
}
export function decode(sheet:Sheet,escaped=true):Model{
 const field=escaped?unescapeField:(value:Value)=>value
 const [meta,head,...body]=sheet
 if(!meta||!head)throw Error('Use an Optima spreadsheet template or labelled tour matrix.')
 if(meta[0]!=='Optima')return decodeTourMatrix(sheet,field)
 if(String(meta[1])!=='1')throw Error('Use an Optima spreadsheet template with the original header.')
 const numeric=(s:Value|undefined)=>s===undefined||String(s).trim()===''?NaN:Number(s)
 const name=String(field(meta[3]??'')),unit=String(field(meta[4]??''))
 const kind=meta[2],sense=meta[5]
 const names=head.slice(1).map(s=>String(field(s)))
 const cost=(v:Value)=>String(v).trim().toUpperCase()==='X'?null:numeric(v)
 let model:unknown
 if(kind==='lp'){
  const [objective,...entries]=body
  const hasDomains=entries[0]?.[0]==='Variable domains'&&entries[0].slice(1).every(d=>['continuous','integer','binary'].includes(String(d)))
  const rows=hasDomains?entries.slice(1):entries
  const domains=hasDomains?entries[0].slice(1):undefined
  model={kind,domains,name,unit,sense,variables:names,objective:objective?.slice(1).map(numeric),rows:rows.map(r=>({label:String(field(r[0])),op:r[1],b:numeric(r[2]),a:r.slice(3).map(numeric)}))}
 }else if(kind==='transport'){
  const [demand,...rows]=body
  model={kind,name,unit,destinations:names,demand:demand?.slice(1).map(numeric),sources:rows.map(r=>String(field(r[0]))),supply:rows.map(r=>numeric(r[1])),costs:rows.map(r=>r.slice(2).map(cost))}
 }else if(kind==='tsp'){
  if(head[0]!=='ID'||head.length!==body.length+4||body.some((row,i)=>row.length!==head.length||String(row[0])!==String(head[i+4])))
   throw Error('Use the original square tour table with matching city IDs.')
  model={kind,name,unit,mode:meta[5],start:String(meta[6]??''),
   cities:body.map(row=>({id:String(row[0]),label:String(field(row[1])),x:numeric(row[2]),y:numeric(row[3])})),
   costs:body.map(row=>row.slice(4).map(cost))}
 }else if(kind==='network'){
  if(head.length!==11||head[0]!=='Node ID'||head[5]!=='Edge ID'||!['directed','undirected'].includes(String(meta[5]))||body.some(row=>row.length>11))
   throw Error('Use the original eleven-column network table.')
  model={kind,name,unit,directed:meta[5]==='directed',source:String(meta[6]??''),target:String(meta[7]??''),flowUnit:String(field(meta[8]??'')),costUnit:String(field(meta[9]??'')),
   nodes:body.filter(row=>row.slice(0,5).some(value=>value!=='')).map(([id,label,balance,x,y])=>({id:String(id),label:String(field(label??'')),balance:numeric(balance),x:numeric(x),y:numeric(y)})),
   edges:body.filter(row=>row.slice(5).some(value=>value!=='')).map(row=>({id:String(row[5]??''),from:String(row[6]??''),to:String(row[7]??''),weight:numeric(row[8]),capacity:numeric(row[9]),cost:numeric(row[10])}))}
 }else if(kind==='schedule'){
  if(head[0]!=='ID'||body.some(row=>row.length!==9))throw Error('Use the original nine-column activity table.')
  model={kind,name,unit,costUnit:String(field(meta[5]??'')),deadline:String(meta[6]??'').trim()===''?undefined:numeric(meta[6]),
   activities:body.map(([id,label,predecessors,duration,optimistic,likely,pessimistic,minimum,crashRate])=>({
    id:String(id),label:String(field(label)),predecessors:String(predecessors).split(',').map(value=>value.trim()).filter(Boolean),
    duration:numeric(duration),optimistic:numeric(optimistic),likely:numeric(likely),pessimistic:numeric(pessimistic),minimum:numeric(minimum),crashRate:numeric(crashRate)
   }))}
 }else if(kind==='assignment')model={kind,name,unit,sense,tasks:names,agents:body.map(r=>String(field(r[0]))),costs:body.map(r=>r.slice(1).map(cost))}
 else throw Error('This spreadsheet uses an unsupported solver type.')
 const parsed=modelSchema.safeParse(model)
 if(!parsed.success)throw Error('Invalid spreadsheet. '+parsed.error.issues[0].message)
 return parsed.data
}
function decodeTourMatrix(sheet:Sheet,field:(value:Value)=>Value):Model{
 const [head,...body]=sheet
 const names=head.slice(1).map(cell=>String(field(cell)).trim())
 const marker=String(head[0]).trim().toLowerCase()
 if(!['','city','from/to','from / to'].includes(marker)||names.length<2||names.length>tspLimits.cities||
  new Set(names).size!==names.length||names.some(name=>!name)||body.length!==names.length||
  body.some((row,i)=>row.length!==head.length||String(field(row[0])).trim()!==names[i]))
  throw Error('Use an Optima spreadsheet or a square tour matrix with matching city labels.')
 const costs=body.map((row,i)=>row.slice(1).map((value,j)=>{
  const text=String(value).trim().toUpperCase()
  if(text==='X')return null
  if(!text)return i===j?0:NaN
  return Number(value)
 }))
 const symmetric=costs.every((row,i)=>row.every((value,j)=>value===costs[j][i]))
 const model=tspMatrix('Imported Tour',costs,symmetric?'symmetric':'asymmetric')
 const parsed=modelSchema.safeParse({...model,cities:model.cities.map((city,i)=>({...city,label:names[i]}))})
 if(!parsed.success)throw Error('Invalid tour matrix. Enter finite costs with up to three decimal places or X.')
 return parsed.data
}
export async function importFile(file:File):Promise<{model:Model;project?:Project}|{backup:Project[]}>{
 if(file.size>maxBytes)throw Error('Choose a file under 2 MiB.')
 const extension=file.name.split('.').pop()?.toLowerCase()
 if(extension==='json'){
  const value:unknown=JSON.parse(await file.text())
  const backup=backupSchema.safeParse(value)
  if(backup.success)return {backup:backup.data.projects}
  const p=projectSchema.safeParse(value)
  if(p.success)return {model:p.data.model,project:p.data}
  const model=modelSchema.safeParse(value)
  if(model.success)return {model:model.data}
  throw Error('This JSON does not contain a valid Optima project.')
 }
 if(extension==='csv'){
  const {default:Papa}=await import('papaparse')
  const parsed=Papa.parse<string[]>(await file.text(),{delimiter:',',skipEmptyLines:'greedy'})
  if(parsed.errors.length||parsed.data.length>44||parsed.data.some(r=>r.length>43))throw Error('Invalid or oversized CSV table.')
  return {model:decode(parsed.data)}
 }
 if(extension==='xlsx'){
  const {readWorkbook}=await import('./workbook')
  return {model:decode(readWorkbook(await file.arrayBuffer()),false)}
 }
 throw Error('Choose a CSV, XLSX, or JSON file.')
}

function jsonBlob(value:unknown){
 const blob=new Blob([JSON.stringify(value)],{type:'application/json'})
 if(blob.size>maxBytes)throw Error('This export exceeds the 2 MiB import limit.')
 return blob
}

export function createBackup(projects:Project[]){
 if(projects.length>maxBackupProjects)throw Error('A backup can restore at most 200 projects. Export projects individually.')
 return jsonBlob({format:'optima-backup-v1',projects})
}

export function download(data:Blob,name:string){
 const url=URL.createObjectURL(data)
 const a=document.createElement('a')
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function exportFile(p:Project,format:'json'|'csv'|'xlsx',r?:Solution){
 const name=p.model.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)||'optima'
 if(format==='json'){download(jsonBlob(p),name+'.json');return}
 const rows=encode(p.model)
 // XLSX uses typed strings. CSV needs formula-prefix escaping.
 if(format==='csv'){
  const {default:Papa}=await import('papaparse')
  download(new Blob([Papa.unparse(rows.map(row=>row.map(spreadsheetText)))],{type:'text/csv;charset=utf-8'}),name+'.csv')
  return
 }
 const {writeWorkbook}=await import('./workbook')
 const sheets=[{name:'Model',rows}]
 if(r){
  const solution:Sheet=[['Status',r.status],['Objective',r.objective??''],...(r.values??[]).map((v,i)=>[p.model.kind==='lp'?p.model.variables[i]:String(i+1),v])]
  if(r.tsp){
   if(r.tsp.lowerBound!==undefined)solution.push(['Certified lower bound',r.tsp.lowerBound])
   if(r.tsp.segments)solution.push(['Departure','Arrival','Cost'],...r.tsp.segments.map(leg=>[leg.from,leg.to,leg.cost]))
  }
  if(r.network&&p.model.kind==='network'){
   const {path,selectedEdges,flow,cut,distances}=r.network
   if(path)solution.push(['Path',path.join(' → ')])
   if(selectedEdges.length)solution.push(['Selected edges',...selectedEdges])
   if(cut)solution.push(['Cut capacity',cut.capacity],['Source side',...cut.sourceSide])
   if(flow)solution.push(['Edge','Flow','Capacity'],...p.model.edges.map((edge,i)=>[edge.id,flow[i],edge.capacity]))
   if(distances)solution.push(['Node','Distance'],...p.model.nodes.map((node,i)=>[node.id,Number.isFinite(distances[i])?distances[i]:distances[i]===Infinity?'Unreachable':'Unbounded']))
  }
  if(r.schedule){
   solution.push(['Project duration',r.schedule.duration],['Critical path',r.schedule.criticalPath.join(' → ')],
    ['ID','Activity','Duration','Early start','Early finish','Late start','Late finish','Total float','Free float','Critical','Reduction','Variance'],
    ...r.schedule.activities.map(a=>[a.id,a.label,a.duration,a.es,a.ef,a.ls,a.lf,a.totalFloat,a.freeFloat,a.critical?'Yes':'No',a.reduction??'',a.variance??'']))
  }
  if(r.matrix)solution.push(['Allocation',...(r.colNames??[])],...r.matrix.map((row,i)=>[r.rowNames?.[i]??String(i+1),...row]))
  sheets.push({name:'Solution',rows:solution})
 }
 const bytes=writeWorkbook(sheets)
 download(new Blob([bytes.buffer as ArrayBuffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name+'.xlsx')
}
