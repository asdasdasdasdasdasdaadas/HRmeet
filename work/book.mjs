import {chromium} from 'playwright-core'
import {readFileSync as read} from 'node:fs'
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
const p=await b.newPage()
const html=read('brand/guide.html','utf8').replace(/(?:logos|media|examples|fonts)\/[\w.-]+\.(?:png|svg|webp|woff2)/g,f=>'data:'+({woff2:'font/woff2',svg:'image/svg+xml',webp:'image/webp',png:'image/png'})[f.split('.').at(-1)]+';base64,'+read('brand/'+f).toString('base64'))
await p.setContent(html)
await p.evaluate(()=>document.fonts.ready)
await p.pdf({path:'output/HRmeet-Brand.pdf',preferCSSPageSize:true,printBackground:true})
await b.close()
