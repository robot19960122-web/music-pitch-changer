import type { NativeRouteProps } from './registry';
import { Shell, Section, FAQ } from './Shell';
export default function Pricing({content}:NativeRouteProps){return <Shell content={content}><div className="reading"><div className="container"><a href="/">{content.ctas[0]?.label}</a>{content.sections.map(section=><Section key={section.id} section={section} variant={section.id==='plans'?'plans':undefined}/>)}<FAQ content={content}/></div></div></Shell>;}
