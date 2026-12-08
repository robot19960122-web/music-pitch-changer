import type { ReactNode } from 'react';
import type { PageContent, PageSection } from '../../lib/content';
export function Text({value}:{value:string}) {
 return <>{value.split(/(\[[^\]]+\]\((?:https?:\/\/|\/)[^)]+\))/g).map((part,i)=>{const m=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);return m?<a key={i} href={m[2]}>{m[1]}</a>:part;})}</>;
}
export function Shell({content,children}:{content:PageContent;children:ReactNode}) {
 return <><header className="container site-nav"><a href="#main">Skip to content</a><a href="/">Music Pitch Changer</a><nav aria-label="Main"><a href="/about/">How it works</a><a href="/pricing/">Pricing</a></nav></header><main id="main"><div className="container page-heading"><h1>{content.h1}</h1><p className="lead"><Text value={content.heroText}/></p></div>{children}</main><footer className="container site-nav"><nav aria-label="Support"><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav></footer></>;
}
export function Section({section,variant}:{section:PageSection;variant?:string}) {
 return <section id={section.id}><h2>{section.title}</h2>{section.body&&<p><Text value={section.body}/></p>}{section.steps&&<ol>{section.steps.map(item=><li key={item.title}><h3>{item.title}</h3><p><Text value={item.body}/></p></li>)}</ol>}{section.items&&<div className={variant}>{section.items.map(item=><article key={item.body}><h3>{item.title}</h3><p><Text value={item.body}/></p></article>)}</div>}{section.table&&<table>{section.table.caption&&<caption>{section.table.caption}</caption>}<thead><tr>{section.table.columns.map(col=><th scope="col" key={col}>{col}</th>)}</tr></thead><tbody>{section.table.rows.map(({cells})=><tr key={cells[0]}>{cells.map((cell,i)=>i===0?<th scope="row" key={i}>{cell}</th>:<td key={i}>{cell}</td>)}</tr>)}</tbody></table>}</section>;
}
export function FAQ({content}:{content:PageContent}) {return content.faq?.length?<section><h2>Frequently asked questions</h2>{content.faq.map(f=><details key={f.question}><summary>{f.question}</summary><p><Text value={f.answer}/></p></details>)}</section>:null;}
