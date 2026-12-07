import {createRoot} from 'react-dom/client'
import '@fontsource-variable/inter'
import './style.css'
import {App} from './ui/App'
import {brand} from './brand'

document.title=brand.name+' — '+brand.title
createRoot(document.getElementById('root')!).render(<App/>)
if(import.meta.env.PROD&&'serviceWorker' in navigator){
 window.addEventListener('load',()=>{void navigator.serviceWorker.register(new URL('sw.js',document.baseURI)).catch(()=>{/* Online operation remains available. */})})
}
