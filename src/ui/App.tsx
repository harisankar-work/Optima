import {useEffect,useRef,useState} from 'react'
import {ArrowDownToLine,ArrowRight,ArrowUpRight,BookOpen,Boxes,ChartNoAxesCombined,CalendarDays,ChevronDown,ChevronRight,Command,FileText,FolderOpen,GraduationCap,GitBranch,House,Info,LayoutGrid,Menu,Moon,Route,Network as NetworkIcon,Plus,Search,Settings2,ShieldCheck,Sparkles,Sun,Target,Truck,Users,X} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {brand} from '../brand'
import {examples,newActivity,product,scheduleExamples,starter} from '../core/examples'
import {emptyTSP,tspExamples} from '../core/tspExamples'
import {emptyNetwork,networkExamples} from '../core/networkExamples'
import type {Model} from '../core/models'
import {methods,modelSchema} from '../core/models'
import {solveLP} from '../core/lp'
import {clear,makeProject,projects,put,putAll,remove} from '../core/storage'
import type {Project} from '../core/storage'
import {createBackup,download,exportFile,importFile} from '../core/files'
import {Plot} from './Plot'
import {Workspace} from './Workspace'
import {Learn,Practice} from './Learning'

type Page='home'|'solvers'|'templates'|'learn'|'practice'|'projects'|'docs'|'settings'|'about'|'workspace'
const navigation:{page:Page;label:string;icon:LucideIcon}[][]=[
 [{page:'home',label:'Overview',icon:House},{page:'solvers',label:'Solver Library',icon:LayoutGrid},{page:'templates',label:'Business Templates',icon:Boxes},{page:'projects',label:'Saved Projects',icon:FolderOpen}],
 [{page:'learn',label:'Learn',icon:BookOpen},{page:'practice',label:'Practice',icon:Target},{page:'docs',label:'Documentation',icon:FileText}],
 [{page:'settings',label:'Settings',icon:Settings2},{page:'about',label:'About',icon:Info}]
]
export const kinds:{kind:Model['kind'];title:string;description:string;icon:LucideIcon;color:string;tag:string}[]=[
 {kind:'lp',title:'Linear Programming',description:'Find the best outcome under linear constraints with graphical and simplex methods.',icon:ChartNoAxesCombined,color:'purple',tag:'Optimization'},
 {kind:'transport',title:'Transportation',description:'Find the lowest-cost way to move goods from multiple sources to destinations.',icon:Truck,color:'teal',tag:'Distribution'},
 {kind:'assignment',title:'Assignment',description:'Match people, jobs, or resources one-to-one with the Hungarian method.',icon:Users,color:'blue',tag:'Allocation'},
 {kind:'schedule',title:'Project Management',description:'Plan dependencies, estimate schedule risk, and find the least-cost way to meet a deadline.',icon:CalendarDays,color:'teal',tag:'Scheduling'},
 {kind:'network',title:'Network Optimization',description:'Find shortest routes, connect sites at minimum cost, and analyze network capacity.',icon:NetworkIcon,color:'blue',tag:'Networks'},
 {kind:'tsp',title:'Travelling Salesman',description:'Find and compare closed tours through a set of cities.',icon:Route,color:'purple',tag:'Routing'}
]
const solverAliases:Partial<Record<Model['kind'],string>>={
 schedule:'CPM PERT project crashing Gantt',
 network:'shortest path Dijkstra Bellman Ford Floyd Warshall spanning tree Kruskal Prim maximum flow minimum cost flow',
 tsp:'TSP travelling traveling salesman tour'
}
const templates=[...examples.map(e=>({...e,method:e.model.kind==='lp'&&!e.model.domains?'two-phase' as const:undefined})),...scheduleExamples,...networkExamples,...tspExamples]
const pages=new Set([...navigation.flat().map(n=>n.page),'workspace'])
const getPage=():Page=>{const page=location.hash.slice(2) as Page;return pages.has(page)?page:'home'}
const examplePoint=solveLP(product,{method:'simplex',limit:20,seconds:1}).values
const getPreference=(key:string,fallback:string)=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}}
const setPreference=(key:string,value:string)=>{try{localStorage.setItem(key,value)}catch{/* Browsing context can disable storage. */}}

export function App(){
 const [page,setPage]=useState(getPage)
 const [theme,setTheme]=useState(()=>getPreference('optima-theme','light'))
 const [precision,setPrecision]=useState(()=>Number(getPreference('optima-precision','3')))
 const [active,setActive]=useState<Project>()
 const [saved,setSaved]=useState<Project[]>([])
 const [search,setSearch]=useState(false)
 const [query,setQuery]=useState('')
 const [drawer,setDrawer]=useState(false)
 const [notice,setNotice]=useState('')
 const [importing,setImporting]=useState(false)
 const [newMenu,setNewMenu]=useState(false)
 const fileInput=useRef<HTMLInputElement>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 const searchInput=useRef<HTMLInputElement>(null)
 const searchReturnFocus=useRef<HTMLElement|null>(null)
 const refresh=()=>projects().then(setSaved).catch(()=>setNotice('Local project storage is unavailable. Export your current work to keep a copy.'))
 useEffect(()=>{void refresh();const listen=()=>{setPage(getPage());setDrawer(false)};window.addEventListener('hashchange',listen);return ()=>window.removeEventListener('hashchange',listen)},[])
 useEffect(()=>{document.documentElement.dataset.theme=theme;setPreference('optima-theme',theme)},[theme])
 useEffect(()=>{setPreference('optima-precision',String(precision))},[precision])
 useEffect(()=>{const listener=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearch(v=>!v)}};window.addEventListener('keydown',listener);return ()=>window.removeEventListener('keydown',listener)},[])
 useEffect(()=>{
  const node=dialog.current
  if(!node)return
  if(search&&!node.open){
   searchReturnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null
   node.showModal()
   searchInput.current?.focus()
  }
  if(!search&&node.open)node.close()
 },[search])
 const save=(p:Project,previous?:Pick<Project,'revision'>)=>{
  void put(p,previous).then(refresh).catch(error=>{
   const conflict=error instanceof Error&&error.message.startsWith('This project was deleted or changed')
   setNotice(conflict?error.message:'This draft could not be saved. Export a copy to keep your work.')
   if(conflict)void refresh()
  })
 }
 const go=(p:Page)=>{location.hash='/'+p;setPage(p);setSearch(false);setDrawer(false);setNewMenu(false);window.scrollTo(0,0)}
 const open=(p:Project,isNew=false)=>{setActive(p);if(isNew)save(p);go('workspace')}
 const start=(m:Model,preferred=m.kind==='lp'&&m.domains?.some(d=>d!=='continuous')?'branch-bound':methods[m.kind][0].value)=>open(makeProject(m,preferred),true)
 const startInteger=()=>start({...product,name:'Untitled Integer Program',unit:'',variables:['x₁','x₂'],domains:['integer','integer'],objective:[0,0],rows:[{label:'Constraint 1',a:[0,0],b:0,op:'<='}]},'branch-bound')
 const startBlank=(kind:Model['kind'])=>{
  const sample=starter[kind]
  if(sample.kind==='tsp'){start(emptyTSP);return}
  if(sample.kind==='network'){start(emptyNetwork);return}
  if(sample.kind==='schedule'){start({kind:'schedule',name:'Untitled Schedule',unit:'days',costUnit:'',activities:[newActivity('A1')]});return}
  if(sample.kind==='lp'){start({...sample,name:'Untitled Linear Program',variables:['x₁','x₂'],unit:'',objective:[0,0],rows:[{label:'Constraint 1',a:[0,0],op:'<=',b:0}]});return}
  if(sample.kind==='transport'){start({kind:'transport',name:'Untitled Transportation Model',unit:'',sources:['Source 1','Source 2'],destinations:['Destination 1','Destination 2'],supply:[0,0],demand:[0,0],costs:[[0,0],[0,0]]});return}
  start({kind:'assignment',name:'Untitled Assignment',unit:'',sense:'min',agents:['Agent 1','Agent 2'],tasks:['Task 1','Task 2'],costs:[[0,0],[0,0]]})
 }
 const file=async(f?:File)=>{
  if(!f)return
  setImporting(true)
  try{
   const imported=await importFile(f)
   if('backup' in imported){
    await putAll(imported.backup.map(p=>({...p,id:crypto.randomUUID()})))
    await refresh();go('projects');setNotice('Restored '+imported.backup.length+' projects.');return
   }
   if(imported.project)open({...imported.project,id:crypto.randomUUID(),updated:Date.now()},true)
   else start(imported.model)
   setNotice('Project imported.')
  }catch(e){setNotice(e instanceof Error?e.message:'Import failed.')}
  finally{setImporting(false);if(fileInput.current)fileInput.current.value=''}
 }
 const deleteProject=async(id:string)=>{
  if(!confirm('Delete this local project?'))return
  try{await remove(id);if(active?.id===id)setActive(undefined);await refresh()}catch{setNotice('The project could not be deleted.')}
 }
 const label=page==='workspace'?'Optimization Workspace':navigation.flat().find(p=>p.page===page)?.label??'Overview'
 const commandItems=[...navigation.flat().map(n=>({name:n.label,icon:n.icon,action:()=>go(n.page)})),...kinds.map(k=>({name:k.title,aliases:solverAliases[k.kind],icon:k.icon,action:()=>startBlank(k.kind)})),{name:'Integer Programming',icon:GitBranch,action:startInteger},...templates.map(e=>({name:e.model.name,icon:FileText,action:()=>start(e.model,e.method)}))].filter(item=>(item.name+('aliases' in item?' '+(item.aliases??''):'')).toLowerCase().includes(query.trim().toLowerCase()))
 const recent=(items:Project[])=><div className="project-list">{items.map(p=>{
  const kind=kinds.find(k=>k.kind===p.model.kind)!
  return <div className="project-row" key={p.id}><button className="project-open" onClick={()=>open(p)}><span className={'module-icon '+kind.color}><kind.icon size={17}/></span><span><b>{p.model.name}</b><small>{kind.title} · {new Date(p.updated).toLocaleDateString()}</small></span></button>{page==='projects'&&<div className="project-actions"><button className="button small" onClick={()=>open({...makeProject({...p.model,name:(p.model.name+' copy').slice(0,80)},p.method),scenarios:structuredClone(p.scenarios),history:structuredClone(p.history)},true)}>Duplicate</button><button className="button small" onClick={()=>void exportFile(p,'json')}>Export</button><button className="button small danger" onClick={()=>void deleteProject(p.id)}>Delete</button></div>}</div>
 })}</div>
 const moduleCards=(library=false)=><div className="module-grid">{kinds.map(k=><article className="module-card" key={k.kind}>
  <div className="card-top"><span className={'module-icon '+k.color}><k.icon size={22}/></span><span className={'tag '+k.color}>{k.tag}</span></div>
  <h3>{k.title}</h3><p>{k.description}</p>{library&&<p className="method-list">{methods[k.kind].map(m=>m.label).join(' · ')}</p>}
  <button className="text-button" onClick={()=>startBlank(k.kind)}>Open solver <ArrowRight size={15}/></button>
 </article>)}</div>
 return <div className="app-shell">
  <a className="skip" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content')?.focus()}}>Skip to content</a>
  {drawer&&<button className="drawer-scrim" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
  <aside className={'sidebar '+(drawer?'shown':'')} aria-label="Primary sidebar">
   <button className="brand" onClick={()=>go('home')}><span className="brand-mark"><ChartNoAxesCombined size={23} strokeWidth={2.15}/></span><span><strong>{brand.name}</strong><small>{brand.descriptor}</small></span></button>
   <div className="side-body">
    <div className="workspace-marker"><span className="workspace-symbol"><Boxes size={17}/></span><div><b>Personal workspace</b><small>Local workspace</small></div><ShieldCheck className="workspace-lock" size={15}/></div>
    <nav aria-label="Main navigation">{navigation.map((group,i)=><div className="nav-group" key={i}><div className="nav-title">{['WORKSPACE','RESOURCES','PREFERENCES'][i]}</div>{group.map(n=><button className={page===n.page?'nav active':'nav'} key={n.page} onClick={()=>go(n.page)} aria-current={page===n.page?'page':undefined}><n.icon size={17}/>{n.label}</button>)}</div>)}</nav>
   </div>
   <div className="side-footer"><span className="secure-dot"/><div><b>Local by design</b><small>Your data stays on this device</small></div><ShieldCheck size={17}/></div>
  </aside>
  <div className="app-main">
   <header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-nav" aria-label="Open navigation" onClick={()=>setDrawer(true)}><Menu size={20}/></button><span>Workspace</span><ChevronRight size={14}/><b>{label}</b></div><div className="top-actions">
    <button className="search-button" aria-keyshortcuts="Control+K Meta+K" onClick={()=>{setQuery('');setSearch(true)}}><Search size={16}/><span>Search anything...</span><kbd aria-hidden="true"><Command size={11}/> K</kbd></button>
    <button className="icon-button theme" aria-label={theme==='dark'?'Switch to light theme':'Switch to dark theme'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={19}/>:<Moon size={18}/>}</button>
    <div className="new-wrap"><button className="button primary new-project" onClick={()=>setNewMenu(!newMenu)} aria-expanded={newMenu}><Plus size={17}/><span>New Project</span><ChevronDown size={13}/></button>{newMenu&&<><button className="menu-scrim" aria-label="Close new project menu" onClick={()=>setNewMenu(false)}/><div className="dropdown">{kinds.map(k=><button key={k.kind} onClick={()=>startBlank(k.kind)}><k.icon size={16}/>{k.title}</button>)}<button onClick={()=>{setNewMenu(false);fileInput.current?.click()}}><ArrowDownToLine size={16}/>Import project</button></div></>}</div>
   </div></header>
   <main id="main-content" tabIndex={-1} className={'content '+(page==='workspace'?'workspace-content':'')}>
    {page==='home'&&<>
     <div className="welcome"><h1>Workspace overview</h1><p>Formulate, solve, and understand optimization problems.</p></div>
     <section className="hero"><div className="hero-copy"><div className="hero-kicker"><Sparkles size={14}/> OPTIMIZATION WORKBENCH</div><h2>Make better decisions<br className="desktop-break"/> with optimization.</h2><p>Model real problems, see the math behind the solution, and turn results into decisions.</p><div className="hero-actions"><button className="button primary" onClick={()=>start(product)}><Plus size={17}/> Start solving</button><button className="button secondary" onClick={()=>go('templates')}>Explore templates <ArrowRight size={15}/></button></div></div><Plot model={product} point={examplePoint} hero/></section>
     <section className="home-section"><div className="section-head"><div><h2>Solver library</h2><p>Choose a problem type to open its workspace.</p></div><button className="text-button" onClick={()=>go('solvers')}>View all solvers <ArrowRight size={15}/></button></div>{moduleCards()}</section>
     <div className="home-bottom">
      <section className="bottom-panel"><div className="section-head"><h2>Recent projects</h2><button className="text-button" onClick={()=>go('projects')}>View projects <ArrowRight size={15}/></button></div>{saved.length?recent(saved.slice(0,3)):<div className="empty-row"><span className="module-icon neutral"><FolderOpen size={20}/></span><div><b>No recent projects</b><p>Projects you create are saved on this device.</p></div></div>}</section>
      <section className="bottom-panel learn-card"><div className="section-head"><h2>Learn &amp; practice</h2><span className="module-icon purple"><GraduationCap size={20}/></span></div><p>Build confidence with worked examples and guided simplex exercises.</p><button className="text-button" onClick={()=>go('learn')}>Explore learning <ArrowUpRight size={15}/></button></section>
     </div>
    </>}
    {page==='solvers'&&<><div className="welcome"><h1>Solver library</h1><p>Choose an optimization model and a supported solution method.</p></div>{moduleCards(true)}<section className="home-section"><div className="section-head"><h2>Integer optimization</h2></div><div className="module-grid"><article className="module-card"><div className="card-top"><span className="module-icon purple"><GitBranch size={22}/></span><span className="tag purple">Discrete decisions</span></div><h3>Integer Programming</h3><p>Model whole numbers or binary choices with branch and bound.</p><p className="method-list">Pure integer · Mixed integer · Binary · Knapsack</p><button className="text-button" onClick={startInteger}>Open integer solver <ArrowRight size={15}/></button></article></div></section></>}
    {page==='templates'&&<><div className="welcome"><h1>Business templates</h1><p>Editable examples with illustrative data, model assumptions, and expected outcomes.</p></div><div className="module-grid template-grid">{templates.map(e=>{
     const k=e.model.kind==='lp'&&e.model.domains?{icon:GitBranch,color:'purple',tag:'Integer optimization'}:kinds.find(k=>k.kind===e.model.kind)!
     return <article className="module-card" key={e.model.name}><div className="card-top"><span className={'module-icon '+k.color}><k.icon size={20}/></span><span className={'tag '+k.color}>{k.tag}</span></div><h3>{e.model.name}</h3><p>{e.description}</p><dl><dt>Assumptions</dt><dd>{e.assumption}</dd><dt>Expected objective</dt><dd>{e.expected.toLocaleString()} {e.method==='crash'&&e.model.kind==='schedule'?e.model.costUnit:e.model.kind==='network'&&e.method==='max-flow'?e.model.flowUnit:e.model.kind==='network'&&e.method==='min-cost-flow'?e.model.costUnit:e.model.unit}</dd>{'interpretation' in e&&<><dt>Interpretation</dt><dd>{e.interpretation}</dd></>}</dl><button className="text-button" onClick={()=>start(e.model,e.method)}>Use template <ArrowRight size={15}/></button></article>
    })}</div></>}
    {page==='projects'&&<><div className="welcome split"><div><h1>Saved projects</h1><p>Manage models and scenarios saved in this browser.</p></div><button className="button" onClick={()=>fileInput.current?.click()}><ArrowDownToLine size={16}/> Import file</button></div><section className="bottom-panel">{saved.length?recent(saved):<div className="empty-row"><span className="module-icon neutral"><FolderOpen size={20}/></span><div><b>No saved projects yet</b><p>Start with a solver or import an Optima project.</p></div></div>}</section></>}
    {page==='workspace'&&(active?<Workspace key={active.id} project={active} precision={precision} onChange={p=>{const checked=modelSchema.safeParse(p.model);if(!checked.success){setActive(p);return}const draft={...p,model:checked.data,revision:crypto.randomUUID(),updated:Math.max(Date.now(),p.updated+1)};setActive(draft);save(draft,p)}} onImport={()=>fileInput.current?.click()} onNotice={setNotice}/>:<section className="bottom-panel"><h1>Optimization workspace</h1><p>Open a saved project or choose a solver to create a model.</p><button className="button primary" onClick={()=>go('solvers')}>Browse solvers</button></section>)}
    {page==='learn'&&<Learn onStart={()=>start(product)} onPractice={()=>go('practice')} onSchedule={()=>start(starter.schedule)} onNetwork={()=>start(starter.network)} onTSP={()=>start(starter.tsp)}/>}
    {page==='practice'&&<Practice/>}
    {page==='docs'&&<><div className="welcome"><h1>Documentation</h1><p>Modeling conventions, solver limits, and data formats.</p></div><div className="reading"><section className="bottom-panel"><h2>Model conventions</h2><p>LP variables are nonnegative and continuous. Enter coefficients in consistent units. Use Two-Phase or Symbolic Big M when the model has equality or lower-bound constraints that need artificial variables.</p><p>Simplex uses Cj − Zj on the internal maximization objective and Bland’s selection rule. Rows are scaled before pivoting. Dual Simplex requires a dual-feasible slack basis.</p></section><section className="bottom-panel"><h2>Transportation and assignment</h2><p>Use X for an unavailable route or pairing. Rectangular models receive zero-cost dummy entries. Dummy supply represents unfilled demand and dummy destinations represent unused supply. Dummy assignments indicate unmatched tasks or people.</p></section><section className="bottom-panel"><h2>Files and verification</h2><p>Export a solver’s CSV or XLSX template and edit its cells while keeping the header. Use JSON to carry a project and scenarios between devices. HiGHS independently checks feasibility status and objective agreement.</p><p>LP and matrix models support up to 40 rows and 40 columns. The fraction view approximates display values.</p></section><section className="bottom-panel"><h2>Scheduling, networks, and tours</h2><p>Schedules accept up to 40 activities. PERT deadline estimates are approximate. Crashing assumes divisible reductions at linear rates, with up to 40 combined path and reduction constraints.</p><p>Networks support 24 nodes and 40 edges. Exact tour methods support up to 9 or 14 cities, depending on the method. Heuristics support up to 30 cities and report feasible tours. The tour model uses one vehicle and returns to the start.</p></section></div></>}
    {page==='settings'&&<><div className="welcome"><h1>Settings</h1><p>Manage display preferences and local data.</p></div><div className="reading"><section className="bottom-panel settings-panel"><h2>Display</h2><label>Theme <select value={theme} onChange={e=>setTheme(e.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Decimal precision <select value={precision} onChange={e=>setPrecision(Number(e.target.value))}>{[2,3,4,5,6,8].map(n=><option key={n}>{n}</option>)}</select></label></section><section className="bottom-panel"><h2>Local data</h2><p>Your browser can clear local storage. Export projects for a durable backup.</p><div className="actions"><button className="button" onClick={()=>{try{download(createBackup(saved),'optima-project-backup.json')}catch(error){setNotice(error instanceof Error?error.message:'The backup could not be exported.')}}}>Back up projects</button><button className="button" onClick={()=>fileInput.current?.click()}>Restore backup</button><button className="button danger" onClick={async()=>{if(confirm('Delete all local projects?')){try{await clear();setActive(undefined);await refresh();setNotice('Local projects deleted.')}catch{setNotice('Local projects could not be deleted.')}}}}>Delete local projects</button></div></section></div></>}
    {page==='about'&&<><div className="welcome"><h1>About {brand.name}</h1><p>An open-source browser workspace for operations research.</p></div><section className="bottom-panel reading"><h2>Learn, solve, decide</h2><p>Optima combines educational solution traces, independent mathematical verification, and decision support for linear and integer programming, transportation, assignment, project management, network optimization, and travelling salesman tours.</p><p>Original code is MIT-licensed. Calculations run in this browser, with project data stored on your device.</p></section></>}
   </main>
  </div>
  <input ref={fileInput} type="file" accept=".csv,.json,.xlsx" hidden onChange={e=>void file(e.target.files?.[0])}/>
  {(notice||importing)&&<div className="toast" role="status">{importing?'Reading project…':notice}<button className="icon-button" aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={16}/></button></div>}
  <dialog ref={dialog} aria-label="Search workspace" onClose={()=>{setSearch(false);searchReturnFocus.current?.focus()}} onClick={e=>{if(e.target===dialog.current)setSearch(false)}}><div className="command"><div className="command-input"><Search size={20}/><input ref={searchInput} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search pages, solvers, and templates" aria-label="Search pages, solvers, and templates" onKeyDown={e=>{if(e.key==='Enter'&&query.trim())commandItems[0]?.action()}}/><button className="icon-button" aria-label="Close search" onClick={()=>setSearch(false)}><X size={17}/></button></div><div className="command-results">{commandItems.length?commandItems.map((item,i)=><button key={i} onClick={item.action}><item.icon size={17}/>{item.name}<ChevronRight size={15}/></button>):<p>No matching pages, solvers, or templates.</p>}</div></div></dialog>
 </div>
}
