import {useState} from 'react';
import {ChatBubbleIcon,PickRow,RowList,RowNote,RowSheet,SwitchRow,ValueRow,useMe} from '@earendil-works/pi-roam/v1/web';
import {useShowEmojis,setShowEmojis,useLanguage,useAutoTitles,setAutoTitles} from './preferences.ts';
import {ptBR} from './strings.ts';

const languages=[
  {value:'en',label:'English'},
  {value:'pt-BR',label:'Português (BR)'},
] as const;

// Both routes edit the current person's browser preferences, never Pi-wide policy.
function Fields({person}:{person:string}){
  const [t,setLanguage]=useLanguage(person);
  const automatic=useAutoTitles(person);
  const emojis=useShowEmojis(person);
  return <RowList>
    <PickRow data={{'data-pithreads-language':''}} label={t.language}
      options={languages} value={t===ptBR?'pt-BR':'en'} onPick={setLanguage}/>
    <SwitchRow data={{'data-pithreads-auto':''}} label={t.autoTitles}
      description={t.titleCost} checked={automatic} onChange={on=>setAutoTitles(person,on)}/>
    <SwitchRow data={{'data-pithreads-emojis':''}} label={t.showEmojis}
      checked={emojis} onChange={on=>setShowEmojis(person,on)}/>
  </RowList>;
}

export function PersonalSettings(){
  const me=useMe();
  const [t]=useLanguage(me?.kind==='person'?me.person:'');
  if(me?.kind!=='person')return null;
  return <>
    <Fields person={me.person}/>
    <RowNote>{t.scope}</RowNote>
  </>;
}

export function PiSettingsRow(){
  const me=useMe();
  const [open,setOpen]=useState(false);
  const [t]=useLanguage(me?.kind==='person'?me.person:'');
  if(me?.kind!=='person')return null;
  return <>
    <ValueRow Icon={ChatBubbleIcon} label="Pi Threads" data={{'data-pithreads-settings':''}}
      value={t===ptBR?languages[1].label:languages[0].label} onChoose={()=>setOpen(true)}/>
    {open&&<RowSheet title="Pi Threads" Icon={ChatBubbleIcon} data={{'data-pithreads-sheet':''}}
      line={t.scope} onClose={()=>setOpen(false)}>
      {()=> <Fields person={me.person}/>}
    </RowSheet>}
  </>;
}
