import {readFile} from 'node:fs/promises'
import {expect,test} from '@playwright/test'
import type {Page} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function template(page:Page,name:string){
 await page.goto('/#/templates')
 await page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Use template'}).click()
}

async function solve(page:Page,expected:string){
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('Independent verification passed.')).toBeVisible()
 await expect(page.locator('.objective strong')).toContainText(expected)
}

test('edits a graph visually and through the tables, solves it, and retains changes after reload',async({page})=>{
 await page.goto('/')
 await page.getByRole('button',{name:'New Project'}).click()
 await page.getByRole('button',{name:'Network Optimization',exact:true}).click()
 await page.getByLabel('Project name').fill('Dispatch graph')
 await page.getByLabel('A node name').fill('Depot')
 await page.getByRole('button',{name:'Add node'}).click()
 await page.getByLabel('N1 node name').fill('Depot')
 await page.getByRole('button',{name:'Auto-arrange graph'}).click()
 const circle=page.getByRole('button',{name:'Graph node A Depot'}).locator('circle')
 const box=await circle.boundingBox()
 expect(box).not.toBeNull()
 const previous=await page.getByLabel('A x position').inputValue()
 const x=box!.x+box!.width/2,y=box!.y+box!.height/2
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x+60,y+15,{steps:4})
 await page.mouse.up()
 await expect(page.getByLabel('A x position')).not.toHaveValue(previous)
 await page.getByLabel('A y position').fill('200')
 await page.getByRole('button',{name:'Connect nodes'}).click()
 for(const name of ['Graph node A Depot','Graph node B B']){
  await page.getByRole('button',{name,exact:true}).focus()
  await page.keyboard.press('Enter')
 }
 await expect(page.getByLabel('E1 to node')).toHaveValue('B')
 await page.getByLabel('E1 weight').fill('2.5')
 await page.getByRole('button',{name:'Add edge',exact:true}).click()
 await page.getByRole('button',{name:'Remove edge E2'}).click()
 await page.getByRole('button',{name:'Remove node N1'}).click()
 await solve(page,'2.5')
 await expect(page.getByText('A → B',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:/Dispatch graph/}).click()
 await expect(page.getByLabel('A y position')).toHaveValue('200')
 await expect(page.getByLabel('E1 weight')).toHaveValue('2.5')
 await expect(page.getByLabel('N1 node name')).toHaveCount(0)
})

test('shows genuine relaxation, all-pairs and spanning steps and rejects unsupported Dijkstra inputs',async({page})=>{
 await template(page,'Road Network Planning')
 await expect(page.getByLabel('Solution method')).toHaveValue('floyd-warshall')
 await solve(page,'5')
 await page.getByRole('button',{name:'Explore steps'}).click()
 await expect(page.getByRole('heading',{name:'Allow A as an intermediate node'})).toBeVisible()
 await page.getByRole('button',{name:'Next step'}).click()
 await expect(page.getByRole('heading',{name:'Allow B as an intermediate node'})).toBeVisible()
 await expect(page.getByText('A → C: 5 becomes 2')).toBeVisible()
 await page.getByRole('button',{name:'Previous step'}).click()
 await expect(page.getByRole('heading',{name:'Allow A as an intermediate node'})).toBeVisible()
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('Solution method').selectOption('bellman-ford')
 await solve(page,'5')
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('Solution method').selectOption('dijkstra')
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText(/Dijkstra requires nonnegative weights/)).toBeVisible()
 await template(page,'Telecommunications Infrastructure')
 await solve(page,'6')
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('Solution method').selectOption('prim')
 await solve(page,'6')
})

test('checks cuts, residual paths, capacity analysis, scenario comparison, and printable reports',async({page})=>{
 await page.addInitScript(()=>{window.print=()=>document.documentElement.setAttribute('data-test-printed','yes')})
 await template(page,'Supply Chain Bottleneck Identification')
 await solve(page,'5')
 await expect(page.getByText('Minimum cut',{exact:true})).toBeVisible()
 await expect(page.getByRole('region',{name:'Flow conservation'})).toBeVisible()
 await page.getByRole('button',{name:'Explore steps'}).click()
 await expect(page.getByRole('region',{name:'Residual network before update'})).toBeVisible()
 await expect(page.getByText('Residual walk: A → B → C → E')).toBeVisible()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await page.getByLabel('Scenario name').fill('Baseline delivery')
 await page.getByRole('button',{name:'Save current scenario'}).click()
 await page.getByRole('button',{name:'Model',exact:true}).click()
 await page.getByLabel('E2 capacity').fill('4')
 await solve(page,'6')
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByText('Objective change: 1 units')).toBeVisible()
 await page.getByText('Export',{exact:true}).click()
 await page.getByRole('button',{name:'Print / save PDF'}).click()
 await expect(page.locator('html')).toHaveAttribute('data-test-printed','yes')
 await expect(page.getByRole('heading',{name:'Network results'})).toBeVisible()
})

test('round-trips network inputs in JSON, CSV, and XLSX',async({page})=>{
 await template(page,'Delivery Route Optimization')
 for(const [label,extension,mimeType] of [
  ['Project JSON','json','application/json'],['Model CSV','csv','text/csv'],
  ['Excel workbook','xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
 ]){
  await page.getByText('Export',{exact:true}).click()
  const exported=page.waitForEvent('download')
  await page.getByRole('button',{name:label}).click()
  await page.locator('input[type=file]').setInputFiles({name:'delivery.'+extension,mimeType,buffer:await readFile(await (await exported).path())})
  await expect(page.getByLabel('E3 weight')).toHaveValue('1')
  await expect(page.getByLabel('Destination node')).toHaveValue('D')
  await solve(page,'6')
 }
})

test('verifies an offline cost flow and keeps the mobile dark graph accessible',async({page,context})=>{
 test.setTimeout(65000)
 await page.setViewportSize({width:390,height:844})
 await template(page,'Minimum-Cost Logistics Distribution')
 await page.getByRole('button',{name:'Switch to dark theme'}).click()
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
 await context.setOffline(true)
 await page.goto('/#/templates')
 await page.reload()
 await page.locator('article').filter({has:page.getByRole('heading',{name:'Minimum-Cost Logistics Distribution',exact:true})}).getByRole('button',{name:'Use template'}).click()
 await solve(page,'11')
 await expect(page.getByText(/HiGHS LP objective agrees/)).toBeVisible()
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await expect(page.getByRole('region',{name:'Network graph'})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
})

test('grades the network practice question',async({page})=>{
 await page.goto('/#/practice')
 await page.getByLabel('Network answer').fill('7')
 await page.getByRole('button',{name:'Check network answer'}).click()
 await expect(page.getByRole('status').getByText('Correct. Compare 9 with 3 + 4.')).toBeVisible()
})
