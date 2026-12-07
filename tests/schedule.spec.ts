import {readFile} from 'node:fs/promises'
import {expect,test} from '@playwright/test'
import type {Page} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function template(page:Page,name:string){
 await page.goto('/#/templates')
 await page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Use template'}).click()
}

async function solve(page:Page){
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('Independent verification passed.')).toBeVisible()
}

test('edits a schedule and inspects the timing trace and both interactive charts',async({page})=>{
 await page.goto('/')
 await page.getByRole('button',{name:'New Project'}).click()
 await page.getByRole('button',{name:'Project Management',exact:true}).click()
 await page.getByLabel('Project name').fill('Installation schedule')
 await page.getByLabel('A1 activity name').fill('Prepare site')
 await page.getByLabel('A1 duration',{exact:true}).fill('3')
 await page.getByRole('button',{name:'Add activity'}).click()
 await page.getByLabel('A2 activity name').fill('Install')
 await page.getByLabel('A2 duration',{exact:true}).fill('4')
 await page.getByText('A2 predecessors · None',{exact:true}).click()
 await page.getByRole('checkbox',{name:'A1 · Prepare site'}).check()
 await solve(page)
 await expect(page.getByText('A1 → A2 · 1 path of the same duration')).toBeVisible()
 await expect(page.getByRole('row',{name:/A2 · Install/})).toContainText('4')
 await page.getByRole('button',{name:'Explore steps'}).click()
 await page.getByLabel('Jump to solution step').selectOption({label:'3 / 4 · Backward pass and float'})
 await expect(page.getByRole('heading',{name:'Backward pass and float'})).toBeVisible()
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await page.getByRole('button',{name:/A2 · Install · starts 3/}).click()
 await expect(page.getByText(/Starts 3, finishes 7/)).toBeVisible()
 await page.getByRole('button',{name:'Precedence network'}).click()
 await page.getByRole('checkbox',{name:'Show critical activities only'}).check()
 await page.getByRole('button',{name:'A1 · Prepare site · critical'}).focus()
 await page.keyboard.press('Enter')
 await expect(page.getByText(/Starts 0, finishes 3/)).toBeVisible()
})

test('shows PERT uncertainty and a verified crash plan with round-trip export and scenario persistence',async({page})=>{
 await template(page,'Supplier Onboarding PERT')
 await solve(page)
 await expect(page.getByText(/Reference-path completion estimate: 50%/)).toBeVisible()
 await expect(page.getByText(/depends|assumes independent activity durations/)).toBeVisible()
 await template(page,'Accelerated Product Launch')
 await solve(page)
 await expect(page.getByText('Verified the least-cost schedule that meets the deadline.')).toBeVisible()
 await expect(page.getByText('Additional direct cost 80 ₹')).toBeVisible()
 await page.getByRole('button',{name:'Decide',exact:true}).click()
 await expect(page.getByText(/Recommended reductions \(days\): B −1/)).toBeVisible()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await page.getByLabel('Scenario name').fill('Eight-day target')
 await page.getByRole('button',{name:'Save current scenario'}).click()
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:/Accelerated Product Launch/}).click()
 await expect(page.getByLabel('Solution method')).toHaveValue('crash')
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByRole('option',{name:'Eight-day target'})).toHaveCount(1)
 await page.getByText('Export',{exact:true}).click()
 const exported=page.waitForEvent('download')
 await page.getByRole('button',{name:'Project JSON'}).click()
 const path=await (await exported).path()
 await page.locator('input[type=file]').setInputFiles({name:'crash.json',mimeType:'application/json',buffer:await readFile(path)})
 await expect(page.getByLabel('Completion deadline')).toHaveValue('8')
 await solve(page)
 await expect(page.getByText('Additional direct cost 80 ₹')).toBeVisible()
})

test('round-trips schedule inputs through CSV and Excel files',async({page})=>{
 await template(page,'Product Launch Schedule')
 for(const [label,extension,mimeType] of [
  ['Model CSV','csv','text/csv'],
  ['Excel workbook','xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
 ]){
  await page.getByText('Export',{exact:true}).click()
  const exported=page.waitForEvent('download')
  await page.getByRole('button',{name:label}).click()
  await page.locator('input[type=file]').setInputFiles({name:'schedule.'+extension,mimeType,buffer:await readFile(await (await exported).path())})
  await expect(page.getByLabel('D duration')).toHaveValue('2')
  await solve(page)
  await expect(page.getByText('A → B → D · 1 path of the same duration')).toBeVisible()
 }
})

test('opens the schedule offline at mobile width and keeps the editor and reports accessible',async({page,context})=>{
 test.setTimeout(60000)
 await page.setViewportSize({width:390,height:844})
 await template(page,'Product Launch Schedule')
 await expect(page.getByRole('heading',{name:'Problem editor'})).toBeVisible()
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
 await solve(page)
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([])
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
 await context.setOffline(true)
 await page.goto('/#/templates')
 await page.reload()
 await page.locator('article').filter({has:page.getByRole('heading',{name:'Accelerated Product Launch',exact:true})}).getByRole('button',{name:'Use template'}).click()
 await solve(page)
 await expect(page.getByText('Additional direct cost 80 ₹')).toBeVisible()
 await page.getByRole('button',{name:'Visualize',exact:true}).click()
 await expect(page.getByRole('region',{name:'Gantt chart timeline'})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})

test('grades the scheduling practice exercise',async({page})=>{
 await page.goto('/#/practice')
 await page.getByLabel('Schedule answer').fill('9')
 await page.getByRole('button',{name:'Check schedule answer'}).click()
 await expect(page.getByRole('status').getByText('Correct. Add 3 + max(4, 2) + 2.')).toBeVisible()
})
