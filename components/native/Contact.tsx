'use client';
import {useState,type FormEvent} from 'react';
import type {NativeRouteProps} from './registry';
import {Shell,Section} from './Shell';
export default function Contact({content}:NativeRouteProps){
 const [status,setStatus]=useState(''); const [busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(busy)return;const form=event.currentTarget;setBusy(true);setStatus('Sending…');try{const fields=new FormData(form);const response=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:fields.get('email'),message:fields.get('message')})});if(!response.ok||!(await response.json()).ok)throw Error();form.reset();setStatus('Your message was sent.');}catch{setStatus('Your message could not be sent. Please try again later.');}finally{setBusy(false);}}
 return <Shell content={content}><div className="container"><form className="workbench contact-form" data-shipsite-contact onSubmit={submit}><label>Reply email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>Message<textarea name="message" required maxLength={4000} rows={5}/></label><button className="primary" disabled={busy}>Send message</button><p data-shipsite-status role="status" aria-live="polite">{status}</p></form></div><div className="reading"><div className="container">{content.sections.map(section=><Section key={section.id} section={section}/>)}</div></div></Shell>;
}
