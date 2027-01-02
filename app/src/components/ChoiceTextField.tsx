import './choice-text-field.css';
import {useEffect,useId,useRef,useState} from 'react';

/** Uncontrolled field so existing in-memory form drafts remain authoritative. */
export function ChoiceTextField({label,name,choices,maxLength,required=true,choiceLabel}:{label:string;name:string;choices:readonly string[];maxLength:number;required?:boolean;choiceLabel?:string}) {
 const id=useId();
 const optionValues=choices.filter(value=>value.length<=maxLength),lastChoice=useRef<HTMLButtonElement|null>(null);
 const field=useRef<HTMLInputElement>(null),[pending,setPending]=useState<string|null>(null);
 useEffect(()=>{const form=field.current?.form;const reset=()=>setPending(null);form?.addEventListener('reset',reset);return()=>form?.removeEventListener('reset',reset);},[]);
 const apply=(value:string)=>{const input=field.current;if(!input)return;input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));setPending(null);lastChoice.current?.focus();};
 const choose=(value:string)=>{const current=field.current?.value??'';if(!current.trim()||choices.includes(current))apply(value);else if(current!==value)setPending(value);};
 return <div className="choice-text-field"><label htmlFor={id}>{label}</label>{optionValues.length>0&&<><small>可選一個再修改，也可以自己寫</small>
 <div className="text-choice-options" role="group" aria-label={`${label}常用選項`}>{optionValues.map(value=><button type="button" key={value} onClick={event=>{lastChoice.current=event.currentTarget;choose(value);}}>{choiceLabel??value}</button>)}</div></>}
 {pending&&<div className="text-choice-confirm"><p role="status">已保留你寫的內容，要改用「{choiceLabel??pending}」嗎？</p><div className="text-choice-options"><button type="button" onClick={()=>apply(pending)}>改用這個</button><button type="button" onClick={()=>{setPending(null);lastChoice.current?.focus();}}>保留原內容</button></div></div>}
 <input id={id} ref={field} name={name} required={required} maxLength={maxLength} onInput={()=>setPending(null)}/>
 </div>;
}
