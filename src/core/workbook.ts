import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate'

export type Cell=string|number
export type Sheet=Cell[][]
const archiveLimit=10*1024*1024
const cellAddress=/^([A-Z]{1,2})([1-9][0-9]*)$/
const text=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!)).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')
const column=(j:number)=>j<26?String.fromCharCode(65+j):'A'+String.fromCharCode(65+j-26)
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageRel='http://schemas.openxmlformats.org/package/2006/relationships'
const content='http://schemas.openxmlformats.org/package/2006/content-types'

export function writeWorkbook(sheets:{name:string;rows:Sheet}[]){
 const files:Record<string,Uint8Array>={}
 const add=(path:string,xml:string)=>{files[path]=strToU8(declaration+xml)}
 add('[Content_Types].xml',`<Types xmlns="${content}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)
 add('_rels/.rels',`<Relationships xmlns="${packageRel}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
 add('xl/workbook.xml',`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s,i)=>`<sheet name="${text(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)
 add('xl/_rels/workbook.xml.rels',`<Relationships xmlns="${packageRel}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`)
 sheets.forEach((sheet,i)=>add('xl/worksheets/sheet'+(i+1)+'.xml',`<worksheet xmlns="${main}"><sheetData>${sheet.rows.map((row,n)=>`<row r="${n+1}">${row.map((cell,j)=>{
  const ref=column(j)+(n+1)
  return typeof cell==='number'?`<c r="${ref}" t="n"><v>${cell}</v></c>`:`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${text(cell)}</t></is></c>`
 }).join('')}</row>`).join('')}</sheetData></worksheet>`))
 return zipSync(files,{level:3})
}

export function readWorkbook(buffer:ArrayBuffer):Sheet{
 let count=0,total=0
 let entries:Record<string,Uint8Array>
 try{
  entries=unzipSync(new Uint8Array(buffer),{filter:entry=>{
   count++
   const name=entry.name.toLowerCase()
   if(count>200||/vbaproject|macrosheet|externallink/.test(name))throw Error('Unsupported workbook content.')
   total+=entry.originalSize
   if(total>archiveLimit)throw Error('The expanded workbook is too large.')
   return /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(entry.name)
  }})
 }catch(error){throw Error('Invalid Excel workbook. '+(error instanceof Error?error.message:''))}
 const get=(name:string)=>{
  const bytes=entries[name]
  if(!bytes)throw Error('Invalid Excel workbook. Missing '+name+'.')
  const source=strFromU8(bytes)
  if(/<!doctype|<!entity/i.test(source))throw Error('Workbook XML declarations are unsupported.')
  const doc=new DOMParser().parseFromString(source,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('Invalid workbook XML.')
  return doc
 }
 const sheet=get('xl/workbook.xml').getElementsByTagNameNS('*','sheet')[0]
 const id=sheet?.getAttributeNS(rel,'id')
 const relationships=Array.from(get('xl/_rels/workbook.xml.rels').getElementsByTagNameNS('*','Relationship'))
 const sheetRel=relationships.find(r=>r.getAttribute('Id')===id && r.getAttribute('Type')===rel+'/worksheet')
 const target=sheetRel?.getAttribute('Target')?.replace(/^\//,'')
 if(!target||! /^(?:xl\/)?worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(target)||sheetRel?.getAttribute('TargetMode')==='External')throw Error('The first workbook sheet is unsupported.')
 const readText=(e:Element)=>Array.from(e.getElementsByTagNameNS('*','t')).map(t=>t.textContent??'').join('')
 const strings=entries['xl/sharedStrings.xml']?Array.from(get('xl/sharedStrings.xml').getElementsByTagNameNS('*','si')).map(readText):[]
 const cells=get(target.startsWith('xl/')?target:'xl/'+target).getElementsByTagNameNS('*','c')
 const rows:Sheet=[]
 if(cells.length>44*43)throw Error('The worksheet is too large.')
 for(const cell of cells){
  if(cell.getElementsByTagNameNS('*','f').length)throw Error('Formula cells cannot be imported. Enter their numeric values instead.')
  const address=cellAddress.exec(cell.getAttribute('r')??'')
  if(!address)throw Error('Invalid worksheet cell address.')
  const col=Array.from(address[1]).reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1
  const row=Number(address[2])-1
  if(row>=44||col>=43)throw Error('The worksheet is too large.')
  const kind=cell.getAttribute('t'),value=cell.getElementsByTagNameNS('*','v')[0]?.textContent
  let parsed:Cell=''
  if(kind==='inlineStr')parsed=readText(cell)
  else if(kind==='s'&&value!==undefined&&value!==null){
   const index=Number(value)
   if(!Number.isInteger(index)||strings[index]===undefined)throw Error('Invalid worksheet string index.')
   parsed=strings[index]
  }else if(value!==null&&value!==undefined&&value!==''){
   if(kind!==null&&kind!=='n'&&kind!=='str')throw Error('Worksheet inputs must be text or numbers.')
   parsed=kind==='str'?value:Number(value)
  }
  const current=rows[row]??=[]
  for(let i=current.length;i<col;i++)current[i]=''
  current[col]=parsed
 }
 return rows.filter(row=>row?.some(cell=>cell!==''))
}
