import {test,expect} from '@playwright/test'
import type {Page} from '@playwright/test'
import {product} from '../src/core/examples'

async function start(page:Page){
 await page.goto('/')
 await page.getByRole('button',{name:'Start solving'}).click()
}
async function solve(page:Page){
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByRole('heading',{name:'Solution report'})).toBeVisible()
}
async function openSaved(page:Page){
 await page.goto('/#/projects')
 await page.getByRole('button',{name:/Manufacturing Product Mix/}).click()
}

test('stale model results do not recommend decisions or print a current report',async({page})=>{
 await start(page)
 await solve(page)
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('Machine hours limit').fill('46')
 await page.getByRole('button',{name:'Decide',exact:true}).click()
 await expect(page.getByText('Solve the current inputs to see business recommendations.')).toBeVisible()
 await expect(page.getByText(/The modeled objective is/)).toHaveCount(0)
 await page.getByText('Export',{exact:true}).click()
 await expect(page.getByRole('button',{name:'Print / save PDF'})).toBeDisabled()
})

test('two tabs cannot silently overwrite each other’s saved model',async({page,context})=>{
 await start(page)
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await expect(page.getByRole('button',{name:/Manufacturing Product Mix/})).toBeVisible()
 const second=await context.newPage()
 await openSaved(second)
 await openSaved(page)
 await page.getByLabel('Machine hours limit').fill('46')
 const third=await context.newPage()
 await expect.poll(async()=>{
  await openSaved(third)
  return third.getByLabel('Machine hours limit').inputValue()
 }).toBe('46')
 await second.getByLabel('Assembly hours limit').fill('60')
 await expect(second.getByText(/changed in another tab/)).toBeVisible()
 await openSaved(third)
 await expect(third.getByLabel('Machine hours limit')).toHaveValue('46')
 await expect(third.getByLabel('Assembly hours limit')).toHaveValue('50')
})

test.describe('controlled verification failures',()=>{
 test.use({serviceWorkers:'block'})
 test('missing WASM cannot produce verified recommendations',async({page})=>{
  await page.route('**/*.wasm',route=>route.abort())
  await start(page)
  await solve(page)
  await expect(page.getByText(/Independent verification: unavailable/)).toBeVisible()
  await page.getByRole('button',{name:'Decide',exact:true}).click()
  await expect(page.getByText('Business recommendations require a verified optimum.')).toBeVisible()
  await page.getByRole('button',{name:'Scenarios',exact:true}).click()
  await expect(page.getByRole('button',{name:'Save current scenario'})).toBeDisabled()
  await page.getByRole('button',{name:'Visualize',exact:true}).click()
  await expect(page.getByRole('img',{name:/feasible region for chairs and tables/i})).toBeVisible()
  await expect(page.getByRole('img',{name:/with optimum/i})).toHaveCount(0)
 })
 test('a worker load failure is surfaced and a retry can succeed',async({page})=>{
  const pattern='**/solver.worker-*.js'
  await page.route(pattern,route=>route.abort())
  await start(page)
  await solve(page)
  await expect(page.getByText(/The solver worker could not finish/)).toBeVisible()
  await page.unroute(pattern)
  await page.getByRole('button',{name:'Model',exact:true}).click()
  await solve(page)
  await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 })
})

test('imported labels are displayed as text and user models stay on the app origin',async({page})=>{
 const observed:{url:string;body:string|null;method:string}[]=[]
 page.on('request',r=>observed.push({url:r.url(),body:r.postData(),method:r.method()}))
 await page.goto('/')
 const label='<strong>audit-private-model-93</strong>'
 await page.locator('input[type=file]').setInputFiles({name:'model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...product,name:label}))})
 await expect(page.getByRole('heading',{name:label,exact:true})).toBeVisible()
 await expect(page.locator('h1 > strong')).toHaveCount(0)
 await solve(page)
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 await page.getByText('Export',{exact:true}).click()
 const downloaded=page.waitForEvent('download')
 await page.getByRole('button',{name:'Project JSON'}).click()
 await downloaded
 expect(observed.length).toBeGreaterThan(0)
 expect(observed.filter(r=>!r.url.startsWith(new URL(page.url()).origin+'/')||r.body!==null||r.method!=='GET')).toEqual([])
 expect(observed.every(r=>!r.url.includes('audit-private-model-93'))).toBe(true)
})

test('a large binary scenario stays visible after reload',async({page})=>{
 await page.goto('/')
 const variables=Array.from({length:21},(_,i)=>'x'+i)
 const model={...product,name:'Binary resource audit',variables,domains:variables.map(()=> 'binary'),objective:variables.map(()=>0),rows:Array.from({length:20},(_,i)=>({label:'Limit '+i,op:'<=',b:21,a:variables.map(()=>1)}))}
 await page.locator('input[type=file]').setInputFiles({name:'binary.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))})
 await expect(page.getByRole('heading',{name:model.name})).toBeVisible()
 await solve(page)
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await page.getByLabel('Scenario name').fill('Binary baseline')
 await page.getByRole('button',{name:'Save current scenario'}).click()
 await expect(page.getByText('Scenario saved.')).toBeVisible()
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:/Binary resource audit/}).click()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByRole('option',{name:'Binary baseline'})).toHaveCount(1)
})

test('an IndexedDB failure still allows a JSON export of the current draft',async({page})=>{
 await page.addInitScript(()=>{IDBFactory.prototype.open=()=>{throw new DOMException('Unavailable in this test','SecurityError')}})
 await start(page)
 await expect(page.getByText(/This draft could not be saved/)).toBeVisible()
 await page.getByLabel('Machine hours limit').fill('46')
 await page.getByText('Export',{exact:true}).click()
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:'Project JSON'}).click()
 const response=await download
 expect(response.suggestedFilename()).toMatch(/\.json$/)
})

test('clipboard export belongs to the solve shown in the report',async({page,context,browserName})=>{
 test.skip(browserName!=='chromium','This native clipboard readback requires Playwright clipboard-write permission.')
 await context.grantPermissions(['clipboard-read','clipboard-write'])
 await start(page)
 await solve(page)
 await page.getByRole('button',{name:'Copy results'}).click()
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('1,000')
})

test('print export opens the solve shown in the report',async({page})=>{
 await page.addInitScript(()=>{window.print=()=>{document.documentElement.dataset.printed='true'}})
 await start(page)
 await solve(page)
 await page.getByText('Export',{exact:true}).click()
 await page.getByRole('button',{name:'Print / save PDF'}).click()
 await expect(page.locator('html')).toHaveAttribute('data-printed','true')
 await expect(page.getByRole('heading',{name:'Solution report'})).toBeVisible()
})

test.describe('cancel an in-flight worker',()=>{
 test.use({serviceWorkers:'block'})
 test('cancel discards the pending worker and a subsequent solve succeeds',async({page})=>{
  let release!:()=>void
  let started!:()=>void
  const began=new Promise<void>(resolve=>{started=resolve})
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('**/solver.worker-*.js',async route=>{
   started()
   await hold
   await route.abort().catch(()=>{})
  },{times:1})
  await start(page)
  await page.getByRole('button',{name:'Solve model'}).click()
  await began
  await page.getByRole('button',{name:'Cancel',exact:true}).click()
  release()
  await expect(page.getByText('Calculation canceled.')).toBeVisible()
  await expect(page.getByRole('heading',{name:'Solution report'})).toHaveCount(0)
  await page.getByRole('button',{name:'Model',exact:true}).click()
  await solve(page)
  await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 })
})


test('fractional graph ticks preserve their actual coordinates',async({page})=>{
 await page.addInitScript(()=>{
  const fill=CanvasRenderingContext2D.prototype.fillText
  CanvasRenderingContext2D.prototype.fillText=function(value,x,y,width){
   if(this.canvas.closest('.plot'))document.documentElement.dataset.plotTicks=(document.documentElement.dataset.plotTicks??'')+String(value)+'|'
   fill.call(this,value,x,y,width)
  }
 })
 await start(page)
 await solve(page)
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await expect(page.locator('html')).toHaveAttribute('data-plot-ticks',/22\.5\|/)
})
