import {z} from 'zod'
import {modelSchema,networkMethods,tspMethods} from './models'
import type {Method,Model,Solution} from './models'

export const scenarioVerificationVersion=1
const solverMethod=z.enum([...networkMethods,...tspMethods,'cpm','pert','crash','branch-bound','simplex','two-phase','big-m','dual','graphical','northwest','least-cost','vogel','stepping-stone','hungarian'])
export const scenarioSchema=z.object({name:z.string().min(1).max(80),model:modelSchema,method:solverMethod.optional(),objective:z.number().finite().optional(),values:z.array(z.number().finite()).max(40).optional(),binding:z.array(z.string()).max(80).optional(),resources:z.array(z.object({label:z.string(),used:z.number().finite(),limit:z.number().finite(),binding:z.boolean()})).max(80).optional(),status:z.string().max(30),verificationVersion:z.literal(scenarioVerificationVersion).optional()})
const versionSchema=z.object({name:z.string().min(1).max(80),created:z.number().min(0).max(8.64e15),model:modelSchema,method:solverMethod})
export const projectSchema=z.object({id:z.string().min(1).max(100),updated:z.number().min(0).max(8.64e15),revision:z.uuid().optional(),model:modelSchema,method:solverMethod,scenarios:z.array(scenarioSchema).max(30),history:z.array(versionSchema).max(20).default([])})
export const maxBackupProjects=200
export const backupSchema=z.object({format:z.literal('optima-backup-v1'),projects:z.array(projectSchema).max(maxBackupProjects)})
export type Scenario=z.infer<typeof scenarioSchema>
export type Project=z.infer<typeof projectSchema>
export const makeProject=(model:Model,method:Method):Project=>({id:crypto.randomUUID(),model:structuredClone(model),method,updated:Date.now(),scenarios:[],history:[]})
export const makeScenario=(name:string,model:Model,r:Solution):Scenario=>({name,model:structuredClone(model),objective:r.objective,values:r.values,binding:r.resources?.filter(x=>x.binding).map(x=>x.label),resources:r.resources?.map(({label,used,limit,binding})=>({label,used,limit,binding})),status:r.status,verificationVersion:r.status==='optimal'&&r.verification?.matches?scenarioVerificationVersion:undefined})

let pending:Promise<IDBDatabase>|undefined
function db(){
 pending??=new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open('optima-local',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('projects',{keyPath:'id'})
  let blocked=false
  request.onsuccess=()=>{
   if(blocked){request.result.close();return}
   request.result.onversionchange=()=>{request.result.close();pending=undefined}
   resolve(request.result)
  }
  request.onerror=()=>reject(request.error)
  request.onblocked=()=>{blocked=true;reject(new Error('Close other Optima tabs to update local storage.'))}
 }).catch(error=>{pending=undefined;throw error})
 return pending
}
async function operate<T>(mode:IDBTransactionMode,fn:(s:IDBObjectStore)=>IDBRequest<T>){
 const database=await db()
 return new Promise<T>((resolve,reject)=>{
  const tx=database.transaction('projects',mode)
  const request=fn(tx.objectStore('projects'))
  tx.oncomplete=()=>resolve(request.result)
  tx.onabort=()=>reject(tx.error??new Error('Local storage transaction was interrupted.'))
  tx.onerror=()=>reject(tx.error??new Error('Local storage is unavailable.'))
 })
}
export async function put(p:Project,previous?:Pick<Project,'revision'>){
 const project=projectSchema.parse(p)
 if(previous===undefined){await operate('readwrite',store=>store.add(project));return}
 const database=await db()
 // Read and write within one transaction so editors in other tabs cannot
 // overwrite a newer revision or resurrect a deleted project.
 return new Promise<void>((resolve,reject)=>{
  const tx=database.transaction('projects','readwrite')
  const store=tx.objectStore('projects')
  const existing=store.get(project.id)
  let conflict=false
  existing.onsuccess=()=>{
   if(!existing.result||existing.result.revision!==previous.revision){conflict=true;tx.abort();return}
   store.put(project)
  }
  tx.oncomplete=()=>resolve()
  tx.onabort=()=>reject(conflict?new Error('This project was deleted or changed in another tab. Export this draft before reopening the saved version.'):tx.error??new Error('Local storage transaction was interrupted.'))
 })
}
export async function putAll(items:Project[]){
 if(!items.length)return
 await operate('readwrite',store=>{
  let request=store.add(projectSchema.parse(items[0]))
  for(const p of items.slice(1))request=store.add(projectSchema.parse(p))
  return request
 })
}
export const remove=(id:string)=>operate('readwrite',s=>s.delete(id))
export const clear=()=>operate('readwrite',s=>s.clear())
export async function projects(){
 const all:unknown[]=await operate('readonly',s=>s.getAll())
 return all.flatMap(p=>{const r=projectSchema.safeParse(p);return r.success?[r.data]:[]}).sort((a,b)=>b.updated-a.updated)
}
