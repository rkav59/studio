import 'server-only';
import { runOpenAiDraft } from '@/ai/openai-access';
export class DocumentConversionError extends Error {}
export type Conversion = {markdown:string;ocr_used:boolean;ocr_pages:number;warning:string|null};
const MAX_MARKDOWN_BYTES=2_000_000;
const entities=(text:string)=>text.replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,value=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' '}[value]??value));
function fromHtml(html:string){return entities(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi,(_,level,text)=>'\n\n'+'#'.repeat(Number(level))+' '+text+'\n\n').replace(/<li\b[^>]*>/gi,'\n- ').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<\/(p|div|tr|ul|ol)>/gi,'\n\n').replace(/<\/?t[dh]\b[^>]*>/gi,' | ').replace(/<[^>]+>/g,'')).replace(/\n{3,}/g,'\n\n').trim();}
async function officeZip(data:Buffer){
  const {default:JSZip}=await import('jszip');const zip=await JSZip.loadAsync(data);
  const files=Object.values(zip.files);if(files.length>10000)throw new DocumentConversionError('This Office document is too complex. Split it into smaller files.');
  const size=files.reduce((sum,file)=>sum+((file as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize??0),0);
  if(size>64*1024*1024)throw new DocumentConversionError('The expanded document is too large. Split it into smaller files.');
  return zip;
}
export async function convertDocument(data:Buffer,filename:string,extension:string,token:string):Promise<Conversion>{
  let markdown='',warning:string|null=null,ocr_used=false,ocr_pages=0;
  const processorUrl=process.env.DOCUMENT_PROCESSOR_URL,processorToken=process.env.DOCUMENT_PROCESSOR_SHARED_TOKEN;
  if(processorUrl&&processorToken){
    const form=new FormData();form.append('file',new Blob([new Uint8Array(data)]),filename);
    const response=await fetch(new URL('/convert',processorUrl),{method:'POST',headers:{Authorization:'Bearer '+processorToken},body:form,cache:'no-store',signal:AbortSignal.timeout(55000)});
    if(!response.ok)throw new DocumentConversionError('The document processor could not convert this file. Check that it is readable and retry.');
    const result=await response.json();markdown=result.markdown;warning=typeof result.warning==='string'?result.warning:null;ocr_used=result.ocr_used===true;ocr_pages=Number(result.ocr_pages)||0;
  }else if(extension==='xlsx'){
    await officeZip(data);
    const {default:ExcelJS}=await import('exceljs');const workbook=new ExcelJS.Workbook();
    await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sections:string[]=[];
    for(const sheet of workbook.worksheets){
      if(sheet.rowCount>10000||sheet.columnCount>256)throw new DocumentConversionError('A worksheet exceeds 10,000 rows or 256 columns. Convert a smaller section.');
      const columns=sheet.columnCount;if(!columns)continue;
      const escape=(value:string)=>value.replace(/\|/g,'\\|').replace(/\r?\n/g,'<br>');
      const rows:string[]=[];sheet.eachRow((row,number)=>{
        const values=Array.from({length:columns},(_,index)=>{const cell=row.getCell(index+1);const value=cell.value;if(value instanceof Date)return value.toISOString();if(value&&typeof value==='object'&&'formula' in value&&value.result===undefined){warning='Some formulas have no saved result. Their formula text is shown; formulas are not recalculated.';return '='+value.formula;}return cell.text;});
        rows.push('| '+number+' | '+values.map(escape).join(' | ')+' |');
      });
      sections.push('## '+sheet.name+'\n\n| Source row | '+Array.from({length:columns},(_,i)=>sheet.getColumn(i+1).letter).join(' | ')+' |\n| '+Array(columns+1).fill('---').join(' | ')+' |\n'+rows.join('\n'));
    }
    markdown='# '+filename+'\n\n'+sections.join('\n\n');
  }else if(extension==='docx'){
    await officeZip(data);const mammoth=await import('mammoth');const result=await mammoth.convertToHtml({buffer:data});markdown=fromHtml(result.value);
    warning=result.messages.length?'Some Word formatting or embedded objects could not be represented as text. Review against the original.':'Word text and tables extracted. Embedded images are not transcribed.';
  }else if(extension==='pptx'){
    const zip=await officeZip(data);const slides=Object.keys(zip.files).filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a,b)=>Number(a.match(/slide(\d+)/)![1])-Number(b.match(/slide(\d+)/)![1]));
    const sections:string[]=[];for(const [index,name] of slides.entries()){const xml=await zip.file(name)!.async('string');const text=Array.from(xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g),m=>entities(m[1])).join('\n');sections.push('## Slide '+(index+1)+'\n\n'+text);}markdown=sections.join('\n\n');warning='Slide text extracted. Images, charts and speaker notes are not transcribed.';
  }else if(['txt','md','csv','html','htm'].includes(extension)){
    const text=data.toString('utf8');markdown=['html','htm'].includes(extension)?fromHtml(text):extension==='csv'?'# '+filename+'\n\n```csv\n'+text+'\n```':text;
  }else if(['pdf','png','jpg','jpeg'].includes(extension)){
    if(extension==='pdf'&&!data.subarray(0,8).toString().startsWith('%PDF-'))throw new DocumentConversionError('This is not a readable PDF.');
    const result=await runOpenAiDraft(token,'convertDocument',{filename,mimeType:extension==='pdf'?'application/pdf':extension==='png'?'image/png':'image/jpeg',fileBase64:data.toString('base64')}) as {markdown:string;warning:string};
    markdown=result.markdown;warning=['AI transcription: review numbers, dates and tables against the original before use.',result.warning].filter(Boolean).join(' ');ocr_used=true;
  }else throw new DocumentConversionError('Save this file as DOCX, PPTX, XLSX, PDF, PNG or JPEG, then convert it again.');
  if(typeof markdown!=='string'||!markdown.trim())throw new DocumentConversionError('No readable text was found in this document.');
  if(Buffer.byteLength(markdown,'utf8')>MAX_MARKDOWN_BYTES)throw new DocumentConversionError('The converted text exceeds 2 MB. Split the source into smaller documents.');
  return {markdown:markdown.trim(),warning,ocr_used,ocr_pages};
}
