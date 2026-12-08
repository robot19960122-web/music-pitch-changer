import type { NativeRouteProps } from './registry';
import { Shell, Section, FAQ } from './Shell';
export default function Checkout({content}:NativeRouteProps){return <Shell content={content}><article className="reading"><div className="container Checkout">{content.sections.map(section=><Section key={section.id} section={section}/>)}<FAQ content={content}/>{content.ctas.filter(c=>!c.action||c.action==='link').map(c=><p key={c.href}><a href={c.href}>{c.label}</a></p>)}</div></article></Shell>;}
