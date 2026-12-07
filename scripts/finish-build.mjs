import {readdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

async function walk(dir){
 const entries=await readdir(dir,{withFileTypes:true})
 return (await Promise.all(entries.map(e=>e.isDirectory()?walk(dir+'/'+e.name):dir+'/'+e.name))).flat()
}
await writeFile('dist/.nojekyll','')
const notices=[await readFile('THIRD_PARTY_NOTICES.md','utf8')]
const lock=JSON.parse(await readFile('package-lock.json','utf8'))
for(const [path,entry] of Object.entries(lock.packages)){
 if(!path||entry.dev||!path.startsWith('node_modules/'))continue
 const names=await readdir(path)
 for(const name of names.filter(filename=>/^(licen[sc]e|notice|copying|ofl)(\.|$)/i.test(filename))){
  notices.push('\n--- '+path+' '+entry.version+' / '+name+' ---\n'+await readFile(path+'/'+name,'utf8'))
 }
}
await writeFile('dist/THIRD_PARTY_NOTICES.txt',notices.join('\n'))
const files=(await walk('dist')).filter(f=>!f.startsWith('dist/.')&&!f.endsWith('/sw.js')).sort()
const hash=createHash('sha256')
for(const f of files)hash.update(f).update(await readFile(f))
const version=hash.digest('hex').slice(0,16)
await writeFile('dist/sw.js',`const scope = self.registration.scope;
const prefix = 'optima-' + scope + '-';
const CACHE = prefix + '${version}';
const assets = ${JSON.stringify(files.map(f=>'./'+f.slice(5)))};
self.addEventListener('install', event => {
 event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
 event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(prefix) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
 const url = new URL(event.request.url);
 if (event.request.method !== 'GET' || !url.href.startsWith(scope)) return;
 const key = event.request.mode === 'navigate' ? new URL('index.html', scope).href : url.href;
 event.respondWith(caches.open(CACHE).then(cache => cache.match(key)).then(cached => cached || fetch(event.request)));
});
`)
