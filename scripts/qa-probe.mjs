import {mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {chromium} from 'playwright'

const base=process.env.OPTIMA_QA_URL??'http://localhost:3000/'
const directory=resolve(process.env.OPTIMA_QA_ARTIFACTS??'test-results/qa')
const count=Number(process.env.OPTIMA_QA_SAMPLES??8)
const cpu=Number(process.env.OPTIMA_QA_CPU??4)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const widths=[[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[320,568]]
const metrics=[]
const layout=[]
const collector=(page)=>page.evaluate(()=>performance.getEntriesByType('navigation').map(x=>({
 domContentLoaded:x.domContentLoadedEventEnd,load:x.loadEventEnd,transfer:x.transferSize
}))[0])
async function solve(page){
 const start=performance.now()
 await page.getByRole('button',{name:'Solve model'}).click()
 await page.getByText('The educational engine and HiGHS agree.').waitFor()
 const workerText=await page.getByText(/Calculation and verification took/).innerText()
 return {wallMs:performance.now()-start,workerMs:Number(workerText.match(/[\d.,]+(?= ms)/)?.[0].replaceAll(',',''))}
}
try{
 await mkdir(join(directory,'screenshots'),{recursive:true})
 for(let i=0;i<count;i++){
  const context=await browser.newContext()
  const page=await context.newPage()
  const cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu})
  await cdp.send('Performance.enable')
  await page.goto(base)
  const navigation=await collector(page)
  await page.getByRole('button',{name:'Start solving'}).click()
  const cold=await solve(page)
  await page.getByRole('button',{name:'Model',exact:true}).click()
  const warm=await solve(page)
  const profile=(await cdp.send('Performance.getMetrics')).metrics
  metrics.push({navigation,cold,warm,heap:profile.find(m=>m.name==='JSHeapUsedSize')?.value,mainThreadSeconds:profile.find(m=>m.name==='TaskDuration')?.value})
  await context.close()
 }
 for(const theme of ['light','dark']){
  const context=await browser.newContext()
  await context.addInitScript(theme=>localStorage.setItem('optima-theme',theme),theme)
  const page=await context.newPage()
  for(const [width,height] of widths){
   await page.setViewportSize({width,height})
   await page.goto(base)
   await page.getByRole('heading',{name:'Workspace overview'}).waitFor()
   layout.push({theme,width,height,scrollWidth:await page.evaluate(()=>document.documentElement.scrollWidth)})
   await page.screenshot({path:join(directory,'screenshots',theme+'-'+width+'x'+height+'.png'),fullPage:true,animations:'disabled'})
  }
  await page.setViewportSize({width:390,height:844})
  await page.getByRole('button',{name:'Start solving'}).click()
  await solve(page)
  if(theme==='light'){
   await page.emulateMedia({media:'print'})
   await page.pdf({path:join(directory,'solution-report.pdf'),printBackground:true,format:'A4'})
   await page.emulateMedia({media:'screen'})
  }
  await page.getByRole('button',{name:'Visualize',exact:true}).click()
  await page.screenshot({path:join(directory,'screenshots',theme+'-feasible-region-mobile.png'),fullPage:true,animations:'disabled'})
  await context.close()
 }
 const data={base,cpu,count,metrics,layout}
 console.log(JSON.stringify(data,null,2))
 await writeFile(join(directory,'probe.json'),JSON.stringify(data,null,2))
}finally{await browser.close()}
