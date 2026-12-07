import {expect,test} from '@playwright/test'
import {product} from '../src/core/examples'

test('migrates a pre-revision saved project without reusing old verification evidence',async({page})=>{
 const id='legacy-manufacturing-fixture'
 await page.route('**/legacy-storage-fixture',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated storage fixture</title>'}))
 await page.goto('/legacy-storage-fixture')
 await page.evaluate(({id,model})=>new Promise<void>((resolve,reject)=>{
  const opening=indexedDB.open('optima-local',1)
  opening.onupgradeneeded=()=>opening.result.createObjectStore('projects',{keyPath:'id'})
  opening.onerror=()=>reject(opening.error)
  opening.onsuccess=()=>{
   const db=opening.result
   const tx=db.transaction('projects','readwrite')
   // A record created before history, revision or certificate policies existed.
   tx.objectStore('projects').add({id,model,updated:1,method:'simplex',scenarios:[{name:'Legacy baseline',model,objective:0,values:[0,0],status:'optimal'}]})
   tx.oncomplete=()=>{db.close();resolve()}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 }),{id,model:product})
 await page.goto('/#/projects')
 await page.getByRole('button',{name:/Manufacturing Product Mix/}).click()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByRole('option',{name:'Legacy baseline'})).toHaveCount(1)
 await expect(page.getByText('Restore and solve this saved scenario before comparing its results.')).toBeVisible()
 await page.getByRole('button',{name:'Restore inputs'}).click()
 await expect(page.getByLabel('Machine hours limit')).toHaveValue('40')
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByText(/Objective change:/)).toHaveCount(0)
 await page.getByLabel('Scenario name').fill('Verified baseline')
 await page.getByRole('button',{name:'Save current scenario'}).click()
 await page.getByLabel('Compare current solve with').selectOption({label:'Verified baseline'})
 await expect(page.getByText('Objective change: 0 ₹')).toBeVisible()
 await page.getByRole('button',{name:'Saved Projects',exact:true}).click()
 await page.reload()
 await page.getByRole('button',{name:/Manufacturing Product Mix/}).click()
 await page.getByRole('button',{name:'Scenarios',exact:true}).click()
 await expect(page.getByRole('option',{name:'Legacy baseline'})).toHaveCount(1)
 await expect(page.getByRole('option',{name:'Verified baseline'})).toHaveCount(1)
 const saved=await page.evaluate(id=>new Promise<{revision:string;scenarios:number}>((resolve,reject)=>{
  const opening=indexedDB.open('optima-local',1)
  opening.onerror=()=>reject(opening.error)
  opening.onsuccess=()=>{
   const db=opening.result
   const request=db.transaction('projects').objectStore('projects').get(id)
   request.onsuccess=()=>{db.close();resolve({revision:request.result.revision,scenarios:request.result.scenarios.length})}
   request.onerror=()=>{db.close();reject(request.error)}
  }
 }),id)
 expect(saved.revision).toMatch(/^[0-9a-f-]{36}$/)
 expect(saved.scenarios).toBe(2)
})

test('browser release gate verifies the original mixed-scale optimum of one',async({page})=>{
 await page.goto('/')
 const model={...product,name:'Original mixed-scale regression',unit:'',objective:[1e12,1],rows:[
  {label:'Fix first variable',a:[1,0],op:'<=',b:0},
  {label:'Cap second variable',a:[0,1],op:'<=',b:1},
 ]}
 await page.locator('input[type=file]').setInputFiles({name:'mixed-scale.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))})
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 const objective=page.locator('.objective').getByText('1',{exact:true})
 await expect(objective).toBeVisible()
})
