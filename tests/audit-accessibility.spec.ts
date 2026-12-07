import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('key routes and solved workspace panels pass automated WCAG-oriented checks',async({page})=>{
 test.setTimeout(180_000)
 const check=async(label:string)=>{
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
  expect(result.violations.map(({id,nodes})=>({id,targets:nodes.map(n=>n.target)})),label).toEqual([])
 }
 for(const [route,title] of [
  ['home','Workspace overview'],['solvers','Solver library'],['templates','Business templates'],['learn','Learn optimization'],
  ['practice','Practice simplex'],['projects','Saved projects'],['docs','Documentation'],['settings','Settings'],['about','About Optima'],
 ]){
  await page.goto('/#/'+route)
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
  await check(route)
 }
 await page.goto('/')
 await page.getByRole('button',{name:'Start solving'}).click()
 await check('editor')
 await page.getByRole('button',{name:'Solve model'}).click()
 await expect(page.getByText('The educational engine and HiGHS agree.')).toBeVisible()
 await check('solution')
 for(const name of ['Steps','Visualize','Decide','Scenarios']){
  await page.getByRole('button',{name,exact:true}).click()
  await check(name)
 }
})

test('keyboard search returns focus to the trigger when dismissed',async({page})=>{
 await page.goto('/')
 const trigger=page.getByRole('button',{name:/^Search anything/})
 await trigger.focus()
 await page.keyboard.press('Enter')
 await expect(page.getByRole('textbox',{name:'Search pages, solvers, and templates'})).toBeFocused()
 await page.keyboard.press('Escape')
 await expect(trigger).toBeFocused()
})


test('skip to content keeps the active application route',async({page})=>{
 await page.goto('/#/practice')
 await expect(page.getByRole('heading',{name:'Practice simplex'})).toBeVisible()
 const skip=page.getByRole('link',{name:'Skip to content'})
 await skip.focus()
 await page.keyboard.press('Enter')
 await expect(page.getByRole('main')).toBeFocused()
 await expect(page).toHaveURL(/#\/practice$/)
})
