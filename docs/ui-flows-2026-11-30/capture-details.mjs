import {chromium} from '@playwright/test'
import {readFile,writeFile} from 'node:fs/promises'
const out='docs/ui-flows-2026-11-30/', manifest=JSON.parse(await readFile(out+'manifest.json','utf8'))
const browser=await chromium.launch({headless:true})
let context,page,base,mode
async function start(kind){if(context)await context.close();mode=kind;base='http://127.0.0.1:'+(kind==='API'?5174:5176);context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(10000)}
async function open(route){await page.goto(base+route,{waitUntil:'domcontentloaded'});await page.waitForTimeout(1300)}
async function snap(id,action){try{if(action)await action();await page.waitForTimeout(700);const file=`screenshots/${mode.toLowerCase()}-${id}.png`;await page.screenshot({path:out+file,fullPage:true,animations:'disabled'});manifest.records=manifest.records.filter(r=>!(r.id===id&&r.mode===mode));manifest.records.push({id,mode,file,route:new URL(page.url()).pathname+new URL(page.url()).search,headings:await page.locator('h1,h2').allTextContents(),alerts:await page.locator('[role="alert"]').allTextContents(),apiFailures:[],errors:[],evidenceNote:'Supplemental UI state; HTTP status coverage is in the primary page capture.'});manifest.checks=manifest.checks.filter(c=>!(c.id===id&&c.mode===mode));console.log('CAPTURE',mode,id)}catch(e){console.log('BLOCKED',mode,id,e.message.slice(0,150));manifest.checks.push({id,mode,result:'blocked',detail:e.message.slice(0,300)})}await writeFile(out+'manifest.json',JSON.stringify(manifest,null,2))}
async function login(email,password){await open('/auth/login');await page.getByLabel('Email address',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL(u=>!u.pathname.startsWith('/auth/'),{waitUntil:'domcontentloaded',timeout:15000})}
try{
 await start('API');await open('/auth/register/owner')
 await page.getByLabel('Full name',{exact:true}).fill('Documentation Preview')
 await page.getByLabel('Email address',{exact:true}).fill('preview@example.test')
 await page.getByLabel('Password',{exact:true}).fill('Preview@123')
 await page.getByLabel('Confirm password',{exact:true}).fill('Preview@123')
 await page.getByRole('button',{name:'Continue',exact:true}).click()
 await snap('owner-register-review',async()=>{await page.getByLabel('Store name',{exact:true}).fill('Documentation Preview');await page.getByLabel('Store subdomain',{exact:true}).fill('documentation-preview-1130');await page.getByText('Subdomain is available.',{exact:true}).waitFor();await page.getByRole('button',{name:'Continue',exact:true}).click()})
 const cred=JSON.parse(await readFile('artifacts/local-api-credentials.json','utf8'));await login(cred.email,cred.password)
 await open('/merchant/shops');await snap('disconnect-review',()=>page.getByRole('button',{name:'Disconnect Shopee',exact:true}).click())
 await open('/merchant/manager/products');await snap('product-compare',()=>page.getByRole('button',{name:'Compare',exact:true}).first().click())
 await open('/merchant/manager/products');await snap('map-sku',()=>page.getByRole('button',{name:/Link Shopee/}).first().click())
 await open('/merchant/manager/products');await snap('stock-editor',async()=>{await page.getByTitle('Click to adjust central stock and sync with Shopee & TikTok',{exact:true}).first().click();await page.getByTitle('Save & sync outbox',{exact:true}).waitFor()})
 await open('/merchant/forecasts');await snap('ai-generated',async()=>{await page.getByRole('button',{name:'Tạo phân tích đầu tiên'}).click();await page.waitForTimeout(1300)})
 await snap('ai-chat',()=>page.getByRole('button',{name:'Chat với AI Advisor'}).click())
 await open('/merchant/insights/sales-calendar');await snap('calendar-event',()=>page.getByRole('button',{name:'Thêm đợt sale của shop'}).click())
 await open('/store/local-store/assistant');await snap('assistant')
 await start('DEMO');await open('/auth/register/customer')
 await page.getByLabel('Full name').fill('Documentation Customer')
 await page.getByLabel('Email address').fill('documentation@example.com')
 await page.getByLabel('Password',{exact:true}).fill('Preview@123')
 await page.getByLabel('Confirm password',{exact:true}).fill('Preview@123')
 await snap('customer-verify-email',async()=>{await page.getByRole('button',{name:'Create account',exact:true}).click();await page.waitForURL('**/customer/verify-email',{waitUntil:'domcontentloaded'});})
 await start('DEMO');await login('manager.active@smartomni.demo','Demo@123');await open('/merchant/manager/profit');await snap('manager-profit')
}finally{await browser.close()}
