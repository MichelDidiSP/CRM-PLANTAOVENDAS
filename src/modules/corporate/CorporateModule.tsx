import { useEffect, useRef, useState, type FormEvent } from 'react';
import { corporateApi, corporateClient } from './api';
import CorporateWorkspace from './CorporateWorkspace';
import type { Profile } from './domain';
import './corporate.css';

export default function CorporateModule() {
  const logoutVersion=useRef(0);
  const [profile,setProfile]=useState<Profile|null>(null);const [email,setEmail]=useState('');const [password,setPassword]=useState('');
  const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);const [ready,setReady]=useState(false);
  const [invitation,setInvitation]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get('type')==='invite');
  useEffect(()=>{
    let live=true; let version=0; let subscription: {unsubscribe:()=>void}|undefined; let timer: ReturnType<typeof setTimeout>|undefined;
    try {
      const client=corporateClient();
      const refresh=async()=>{
        const current=version;
        try{const {data}=await client.auth.getSession();if(!live||current!==version)return;
          if(!data.session){setProfile(null);setReady(true);return;}
          const next=await corporateApi.me();if(live&&current===version){setProfile(next);setReady(true);}
        }catch(e){if(live&&current===version){setProfile(null);setReady(true);setMessage(e instanceof Error?e.message:'Acesso não autorizado.');}}
      };
      subscription=client.auth.onAuthStateChange(event=>{
        version++;clearTimeout(timer);
        if(event==='SIGNED_OUT'){logoutVersion.current++;setReady(true);setProfile(null);setPassword('');setInvitation(false);}
        else {clearTimeout(timer);timer=setTimeout(()=>void refresh(),0);}
      }).data.subscription;
      void refresh();
    }catch(e){setMessage(e instanceof Error?e.message:'Conexão não configurada.');setReady(true);}
    return()=>{live=false;subscription?.unsubscribe();clearTimeout(timer);};
  },[]);
  async function signOut(){logoutVersion.current++;setProfile(null);setPassword('');setInvitation(false);try{await corporateClient().auth.signOut({scope:'local'});}catch{setMessage('Sessão local encerrada.');}}
  async function submit(e: FormEvent){e.preventDefault();if(busy)return;setBusy(true);setMessage('');const generation=logoutVersion.current;
    try{
      const client=corporateClient();
      const result=invitation?await client.auth.updateUser({password}):await client.auth.signInWithPassword({email:email.trim(),password});
      if(result.error)throw new Error(invitation?'Não foi possível definir a senha. Confira os requisitos do Supabase.':'E-mail ou senha inválidos.');
      const next=await corporateApi.me();if(generation!==logoutVersion.current)return;
      setProfile(next);setInvitation(false);
      window.history.replaceState(null,'',window.location.pathname);
    }catch(e){setProfile(null);setMessage(e instanceof Error?e.message:'Não foi possível entrar.');}
    finally{setPassword('');setBusy(false);}
  }
  if(profile&&!invitation)return <CorporateWorkspace key={`${profile.id}:${profile.role}:${profile.status}`} profile={profile} signOut={()=>void signOut()}/>;
  return <div className="corp"><main className="corp-login"><p>FASE 2 · MÓDULO 1A</p><h1>Área Corporativa</h1>
    <p>Use o acesso corporativo cadastrado pela administração.</p>{message&&<p className="corp-note" role="alert">{message}</p>}
    <form onSubmit={submit}><fieldset disabled={busy||!ready}><legend>{invitation?'Definir senha de acesso':'Entrar com e-mail e senha'}</legend>
      {!invitation&&<label className="corp-field">E-mail<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      <label className="corp-field">{invitation?'Nova senha':'Senha'}<input type="password" autoComplete={invitation?'new-password':'current-password'} required
        minLength={invitation?12:undefined} maxLength={1024} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {invitation&&<p>Use pelo menos 12 caracteres.</p>}<button>{busy?'Aguarde…':invitation?'Definir senha':'Entrar'}</button>
    </fieldset></form><p><a href="/">Voltar ao Plantão</a></p></main></div>;
}
