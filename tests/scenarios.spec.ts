import {expect,test} from '@playwright/test'
import type {Page} from '@playwright/test'
import {product} from '../src/core/examples'

async function openExample(page:Page){
 await page.goto('/')
 await page.getByRole('button',{name:'Start solving'}).click()
}
async function file(page:Page,name:string,contents:string){
 await page.locator('input[type=file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(contents)})
}
async function verifyObjective(page:Page,expected:string){
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 await expect(page.locator('.objective')).toContainText(expected)
}

for(const method of ['simplex','two-phase','big-m','graphical']){
 test('solves the manufacturing example in the UI with '+method,async({page})=>{
  await openExample(page)
  await page.getByLabel('Solution method').selectOption(method)
  await verifyObjective(page,'1,000')
  await page.getByRole('button',{name:'Visualize',exact:true}).click()
  await expect(page.getByRole('img',{name:/feasible region/i})).toBeVisible()
 })
}
test('solves a minimization model through the dual simplex UI',async({page})=>{
 await page.goto('/')
 await file(page,'dual.json',JSON.stringify({...product,name:'Dual simplex fixture',sense:'min',objective:[1,2],rows:[{label:'Minimum',a:[-1,-1],op:'<=',b:-4}]}))
 await page.getByLabel('Solution method').selectOption('dual')
 await verifyObjective(page,'4')
})
test('rejects malformed files and recovers with a valid one',async({page})=>{
 await openExample(page)
 for(const [name,contents,message] of [
  ['unsupported.txt','hello','Choose a CSV, XLSX, or JSON file.'],
  ['invalid.csv','broken','Use an Optima spreadsheet template'],
  ['invalid.xlsx','not a workbook','Invalid Excel'],
  ['invalid.json','{"name":"Broken"}','This JSON does not contain a valid Optima project.'],
  ['large.json',' '.repeat(2*1024*1024+1),'Choose a file under 2 MiB.'],
 ]){
  await file(page,name,contents)
  await expect(page.getByText(message,{exact:false})).toBeVisible()
  await expect(page.getByLabel('Project name')).toHaveValue(product.name)
  await page.getByRole('button',{name:'Dismiss notification'}).click()
 }
 await file(page,'valid.json',JSON.stringify({...product,name:'Recovery fixture'}))
 await expect(page.getByText('Project imported.')).toBeVisible()
 await expect(page.getByLabel('Project name')).toHaveValue('Recovery fixture')
 await verifyObjective(page,'1,000')
})
test('duplicates projects and respects cancel and confirm for local deletion',async({page})=>{
 await openExample(page)
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await expect(page.getByRole('button',{name:/Manufacturing Product Mix/})).toHaveCount(1)
 await page.getByRole('button',{name:'Duplicate',exact:true}).click()
 await expect(page.getByLabel('Project name')).toHaveValue('Manufacturing Product Mix copy')
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 const copy=page.locator('.project-row').filter({hasText:'Manufacturing Product Mix copy'})
 await expect(copy).toHaveCount(1)
 page.once('dialog',dialog=>dialog.dismiss())
 await copy.getByRole('button',{name:'Delete',exact:true}).click()
 await expect(copy).toHaveCount(1)
 page.once('dialog',dialog=>dialog.accept())
 await copy.getByRole('button',{name:'Delete',exact:true}).click()
 await expect(copy).toHaveCount(0)
 await page.reload()
 await expect(page.getByRole('button',{name:/Manufacturing Product Mix/})).toHaveCount(1)
})
test('keeps page-level layout within mobile and desktop viewports',async({page})=>{
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:880})
  for(const route of ['home','solvers','templates','learn','practice','projects','docs','settings','about']){
   await page.goto('/#/'+route)
   await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
   expect(await page.evaluate(()=>document.documentElement.scrollWidth),route+' at '+width).toBeLessThanOrEqual(width)
  }
 }
})

test('keeps wide model tables within the editor on narrow screens',async({page})=>{
 for(const width of [320,390]){
  await page.setViewportSize({width,height:880})
  for(const name of ['Manufacturing Product Mix','Capital Budget Knapsack','Warehouse Distribution','Employee Assignment']){
   await page.goto('/#/templates')
   const template=page.locator('article').filter({has:page.getByRole('heading',{name,exact:true})})
   await template.getByRole('button',{name:'Use template'}).click()
   const table=page.getByRole('region',{name:/constraint coefficient table|cost and allocation input table/i})
   await expect(table).toBeVisible()
   expect(await table.evaluate(element=>element.scrollWidth)).toBeGreaterThan(await table.evaluate(element=>element.clientWidth))
   expect(await page.evaluate(()=>document.documentElement.scrollWidth),name+' at '+width).toBe(width)
  }
 }
})
