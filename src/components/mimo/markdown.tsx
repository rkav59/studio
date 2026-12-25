"use client";
import * as React from "react";
function inline(text:string):React.ReactNode[]{
 return text.split(/(\x60[^\x60]+\x60|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).map((part,i)=>{
  if(part.startsWith("\x60"))return <code key={i} className="rounded bg-muted px-1 py-0.5 text-[.9em]">{part.slice(1,-1)}</code>;
  if(part.startsWith("**"))return <strong key={i}>{part.slice(2,-2)}</strong>;
  const link=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
  if(link){const href=link[2];return /^(https?:\/\/|\/(?!\/))/.test(href)?<a key={i} href={href} className="text-primary underline underline-offset-4" {...(href.startsWith("http")?{target:"_blank",rel:"noopener noreferrer"}:{})}>{link[1]}</a>:link[1];}
  return part;
 });
}
function Code({code,language}:{code:string;language:string}){
 const [copied,setCopied]=React.useState(false);
 return <div className="my-4 min-w-0 overflow-hidden rounded-xl bg-muted/60"><div className="flex items-center justify-between gap-2 px-4 py-1 text-xs text-muted-foreground"><span>{language||"Code"}</span><button type="button" className="min-h-11 rounded px-2 focus-visible:ring-2" onClick={()=>void navigator.clipboard.writeText(code).then(()=>setCopied(true)).catch(()=>setCopied(false))}>{copied?"Copied":"Copy code"}</button></div><pre tabIndex={0} aria-label="Code block" className="overflow-x-auto p-4 pt-0 text-sm"><code>{code}</code></pre></div>;
}
export function ChatMarkdown({text}:{text:string}){
 const blocks:React.ReactNode[]=[];const lines=text.replace(/\r\n/g,"\n").split("\n");let i=0;
 while(i<lines.length){
  const line=lines[i],key=i;
  if(line.startsWith("\x60\x60\x60")){const lang=line.slice(3).trim(),code:string[]=[];i++;while(i<lines.length&&!lines[i].startsWith("\x60\x60\x60"))code.push(lines[i++]);if(i<lines.length)i++;blocks.push(<Code key={key} code={code.join("\n")} language={lang}/>);continue;}
  if(!line.trim()){i++;continue;}
  const heading=line.match(/^(#{1,6})\s+(.+)/);if(heading){blocks.push(<div role="heading" aria-level={Math.min(heading[1].length+1,6)} key={key} className="mb-2 mt-6 text-base font-semibold leading-snug">{inline(heading[2])}</div>);i++;continue;}
  if(i+1<lines.length&&line.includes("|")&&/^\s*\|?\s*:?-{3}/.test(lines[i+1])){
   const cells=(v:string)=>v.replace(/^\s*\||\|\s*$/g,"").split("|").map(c=>c.trim()),head=cells(line),rows:string[][]=[];i+=2;while(i<lines.length&&lines[i].includes("|"))rows.push(cells(lines[i++]));
   blocks.push(<div key={key} role="region" aria-label="Response table" tabIndex={0} className="my-4 max-w-full overflow-x-auto"><table className="w-full min-w-max text-left text-sm"><thead><tr>{head.map((c,n)=><th key={n} className="border-b px-3 py-2 font-semibold">{inline(c)}</th>)}</tr></thead><tbody>{rows.map((row,n)=><tr key={n}>{row.map((c,k)=><td key={k} className="border-b px-3 py-2 align-top">{inline(c)}</td>)}</tr>)}</tbody></table></div>);continue;
  }
  if(/^\s*([-*+] |\d+[.)] )/.test(line)){const ordered=/^\s*\d/.test(line),items:string[]=[];while(i<lines.length&&/^\s*([-*+] |\d+[.)] )/.test(lines[i]))items.push(lines[i++].replace(/^\s*([-*+] |\d+[.)] )/,""));const list=items.map((item,n)=><li key={n} className="pl-1">{inline(item)}</li>);blocks.push(ordered?<ol key={key} className="my-3 list-decimal space-y-2 pl-6">{list}</ol>:<ul key={key} className="my-3 list-disc space-y-2 pl-6">{list}</ul>);continue;}
  if(line.startsWith(">")){blocks.push(<blockquote key={key} className="my-3 border-l-2 pl-4 text-muted-foreground">{inline(line.replace(/^>\s?/,""))}</blockquote>);i++;continue;}
  const paragraph:string[]=[line];i++;while(i<lines.length&&lines[i].trim()&&!/^(#|\x60\x60\x60|>|[-*+] |\d+[.)] )/.test(lines[i])){if(i+1<lines.length&&/^\s*\|?\s*:?-{3}/.test(lines[i+1]))break;paragraph.push(lines[i++]);}
  blocks.push(<p key={key} className="my-3 whitespace-pre-wrap leading-7">{inline(paragraph.join("\n"))}</p>);
 }
 return <div className="min-w-0 max-w-[72ch] leading-relaxed [overflow-wrap:anywhere]">{blocks}</div>;
}
