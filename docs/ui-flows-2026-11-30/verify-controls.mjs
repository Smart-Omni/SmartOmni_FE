import {chromium} from '@playwright/test'
import {readFile,writeFile} from 'node:fs/promises'
const root='docs/ui-flows-2026-11-30/',m=JSON.parse(await readFile(root+'manifest.json','utf8'))
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}})
try{
 await page.goto('http://127.0.0.1:5176/auth/register/customer',{waitUntil:'networkidle'})
 await page.getByRole('button',{name:'Continue with Google'}).click()
 await page.getByRole('status').filter({hasText:'Google sign-up is not connected yet. No account has been created.'}).waitFor()
 await page.screenshot({path:root+'screenshots/demo-google-not-connected.png',fullPage:true,animations:'disabled'})
 m.records.find(r=>r.mode==='DEMO'&&r.id==='google-not-connected').statuses=await page.getByRole('status').allTextContents()
 m.checks.push({id:'google-not-connected-feedback',mode:'DEMO',result:'passed'})
 await page.getByLabel('Full name',{exact:true}).fill('Documentation Customer')
 await page.getByLabel('Email address',{exact:true}).fill('documentation@example.com')
 await page.getByLabel('Password',{exact:true}).fill('Preview@123')
 await page.getByLabel('Confirm password',{exact:true}).fill('Mismatch@123')
 await page.getByRole('button',{name:'Create account',exact:true}).click()
 await page.getByLabel('Confirm password',{exact:true}).getAttribute('aria-invalid').then(x=>{if(x!=='true')throw new Error('Mismatch was not rejected')})
 m.checks.push({id:'customer-password-mismatch',mode:'DEMO',result:'passed'})
 await writeFile(root+'manifest.json',JSON.stringify(m,null,2))
 console.log('PASS: Google unavailable notice visible; Customer password mismatch blocked.')
}finally{await browser.close()}
