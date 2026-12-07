import {readFile} from 'node:fs/promises'
import {expect,test} from '@playwright/test'
import type {Page} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function template(page:Page,name:string){
 await page.goto('/#/templates')
 await page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Use template'}).click()
}

async function solve(page:Page,objective:string){
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByRole('heading',{name:'Tour results'})).toBeVisible()
 await expect(page.locator('.objective strong')).toContainText(objective)
}

test('edits and persists a directed tour and shows the assignment bound, verification, and tree',async({page})=>{
 await template(page,'Salesperson Visit Scheduling')
 await page.getByLabel('Starting city').selectOption('B')
 await page.getByLabel('B city name').fill('Main office')
 await page.getByLabel('D to B cost').fill('X')
 await solve(page,'8')
 await expect(page.getByText('B → C → D → A → B',{exact:true})).toBeVisible()
 await expect(page.getByText(/HiGHS independently confirmed/)).toBeVisible()
 await page.getByRole('button',{name:'Explore steps'}).click()
 await expect(page.getByRole('heading',{name:'Row and column reduction'})).toBeVisible()
 await page.getByRole('button',{name:'Next step'}).click()
 await expect(page.getByRole('heading',{name:'Assignment relaxation'})).toBeVisible()
 await page.getByRole('button',{name:'Previous step'}).click()
 await expect(page.getByRole('heading',{name:'Row and column reduction'})).toBeVisible()
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await expect(page.getByRole('region',{name:'Branch and bound tree'})).toBeVisible()
 await expect(page.getByRole('region',{name:'Tour diagram'}).locator('svg path[marker-end]')).toHaveCount(4)
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:/Salesperson Visit Scheduling/}).click()
 await expect(page.getByLabel('B city name')).toHaveValue('Main office')
 await expect(page.getByLabel('D to B cost')).toHaveValue('X')
 await expect(page.getByLabel('Starting city')).toHaveValue('B')
})

test('places cities with the shared graph and table controls on the Euclidean model',async({page})=>{
 await template(page,'Manufacturing Tool-Path Optimization')
 const graph=page.getByRole('region',{name:'Tour diagram'})
 const city=graph.getByRole('button',{name:'Graph node A A'}).locator('circle')
 await city.scrollIntoViewIfNeeded()
 const box=await city.boundingBox()
 expect(box).not.toBeNull()
 const x=box!.x+box!.width/2,y=box!.y+box!.height/2
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x+50,y-25,{steps:4})
 await page.mouse.up()
 await expect(page.getByLabel('A x coordinate')).not.toHaveValue('0')
 await page.getByLabel('A x coordinate').fill('0')
 await page.getByLabel('A y coordinate').fill('0')
 await page.getByRole('button',{name:'Add city'}).click()
 await page.getByRole('button',{name:'Remove city C1'}).click()
 await expect(page.getByRole('heading',{name:'Calculated distances'})).toBeVisible()
 await page.getByRole('checkbox',{name:'Block route to C'}).check()
 await solve(page,'4')
 await expect(page.getByText(/Certified lower bound 4/)).toBeVisible()
})

test('compares a feasible heuristic scenario with an exact solve and prints the tour legs',async({page})=>{
 await page.addInitScript(()=>{window.print=()=>document.documentElement.setAttribute('data-test-printed','yes')})
 await template(page,'Delivery Vehicle Routing')
 await page.getByLabel('B to C cost').fill('21')
 await page.getByLabel('Solution method').selectOption('nearest-neighbour')
 await solve(page,'81')
 await expect(page.getByText('Feasible · optimum unconfirmed',{exact:true})).toBeVisible()
 await expect(page.getByText(/Independent exact comparison 80/)).toBeVisible()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await page.getByLabel('Scenario name').fill('Greedy tour')
 await page.getByRole('button',{name:'Save current scenario'}).click()
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('Solution method').selectOption('held-karp')
 await solve(page,'80')
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByText('Objective change: -1 km')).toBeVisible()
 await expect(page.getByText(/Saved tour: feasible cost · Current tour: proven optimum/)).toBeVisible()
 await page.getByText('Export',{exact:true}).click()
 await page.getByRole('button',{name:'Print / save PDF'}).click()
 await expect(page.locator('html')).toHaveAttribute('data-test-printed','yes')
 await expect(page.getByRole('region',{name:'Tour segments'})).toBeVisible()
})

test('round-trips TSP projects and matrices in JSON, CSV and XLSX',async({page})=>{
 await template(page,'Delivery Vehicle Routing')
 for(const [label,extension,mimeType] of [
  ['Project JSON','json','application/json'],['Model CSV','csv','text/csv'],
  ['Excel workbook','xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
 ]){
  await page.getByText('Export',{exact:true}).click()
  const exported=page.waitForEvent('download')
  await page.getByRole('button',{name:label}).click()
  await page.locator('input[type=file]').setInputFiles({name:'tour.'+extension,mimeType,buffer:await readFile(await (await exported).path())})
  await expect(page.getByLabel('D to B cost')).toHaveValue('25')
  await expect(page.getByLabel('Tour input mode')).toHaveValue('symmetric')
  await solve(page,'80')
 }
 await page.locator('input[type=file]').setInputFiles({name:'labelled.csv',mimeType:'text/csv',buffer:Buffer.from(',Depot,Store\nDepot,0,4\nStore,6,0')})
 await expect(page.getByLabel('Tour input mode')).toHaveValue('asymmetric')
 await solve(page,'10')
})

test('cancels the tour worker and can solve again',async({page})=>{
 await template(page,'Delivery Vehicle Routing')
 let release!:()=>void
 const hold=new Promise<void>(resolve=>{release=resolve})
 await page.route(/solver\.worker/,async route=>{await hold;await route.continue().catch(()=>{})},{times:1})
 await page.getByRole('button',{name:'Solve model'}).click()
 await page.getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.getByRole('status').getByText('Calculation canceled.')).toBeVisible()
 release()
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await solve(page,'80')
})

test('solves offline in mobile dark mode and checks keyboard-accessible tour controls',async({page,context})=>{
 test.setTimeout(65000)
 await page.setViewportSize({width:390,height:844})
 await template(page,'Manufacturing Tool-Path Optimization')
 await page.getByRole('button',{name:'Switch to dark theme'}).click()
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
 await context.setOffline(true)
 await page.goto('/#/templates')
 await page.reload()
 await page.locator('article').filter({has:page.getByRole('heading',{name:'Manufacturing Tool-Path Optimization',exact:true})}).getByRole('button',{name:'Use template'}).click()
 await solve(page,'4')
 await expect(page.getByText(/HiGHS independently confirmed/)).toBeVisible()
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await page.getByRole('button',{name:'Graph node A A'}).focus()
 await page.keyboard.press('Enter')
 await expect(page.getByText('A · A · (0, 0)',{exact:true})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
})
