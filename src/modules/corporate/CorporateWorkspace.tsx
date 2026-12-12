import { useEffect, useState, type FormEvent } from 'react';
import { corporateApi, type CorporateApi } from './api';
import { canEditDeveloper, canReadCustomers, canReveal, corporateRoles, emptyDeveloper, normalizeCnpj, roleLabels, validCnpjFormat,
  type Audit, type Customer, type Developer, type Profile, type Role, type Status } from './domain';
import './corporate.css';

type Notice = (message: string) => void;
function Field({ label, name, value, onChange, required, type = 'text', disabled = false, maxLength = 200 }: {
  label: string; name: string; value: string | null | undefined; onChange: (value: string) => void;
  required?: boolean; type?: string; disabled?: boolean; maxLength?: number;
}) {
  return <label className="corp-field">{label}<input name={name} value={value ?? ''} onChange={e => onChange(e.target.value)}
    required={required} type={type} disabled={disabled} maxLength={maxLength} /></label>;
}
function StatusField({ value, onChange }: {value: Status; onChange: (v: Status) => void}) {
  return <label className="corp-field">Status<select name="status" value={value} onChange={e => onChange(e.target.value as Status)}>
    <option value="ativo">Ativo</option><option value="inativo">Inativo</option><option value="bloqueado">Bloqueado</option>
  </select></label>;
}
const developerFields: [keyof Developer,string][] = [
 ['legal_name','Razão Social'],['trade_name','Nome Fantasia'],['cnpj','CNPJ'],['state_registration','Inscrição Estadual'],
 ['municipal_registration','Inscrição Municipal'],['postal_code','CEP'],['street','Logradouro'],['address_number','Número'],
 ['complement','Complemento'],['neighborhood','Bairro'],['city','Cidade'],['state','UF'],['country','País'],
 ['corporate_email','E-mail corporativo'],['corporate_phone','Telefone corporativo'],['legal_representative','Representante legal'],
];
function DeveloperForm({ api, profile, notice }: {api: CorporateApi; profile: Profile; notice: Notice}) {
  const [data, setData] = useState<Developer>(emptyDeveloper); const [reason,setReason] = useState('');
  const [ready,setReady] = useState(false); const [busy,setBusy] = useState(false);
  useEffect(() => { let live = true; api.developer().then(d => { if (live) { setData({ ...emptyDeveloper,...d }); setReady(true); } })
    .catch(e => { if(live) notice(e.message); }); return () => { live = false; }; }, [api,notice]);
  const edit = canEditDeveloper(profile.role);
  async function save(e: FormEvent) {
    e.preventDefault(); if (busy || !ready || !edit) return;
    if (!validCnpjFormat(data.cnpj)) { notice('Informe o CNPJ completo, com 14 caracteres.'); return; }
    setBusy(true);
    try { setData(await api.saveDeveloper({ ...data,cnpj:normalizeCnpj(data.cnpj) },reason.trim())); setReason(''); notice('Cadastro da incorporadora salvo e auditado.'); }
    catch(e) { notice(e instanceof Error ? e.message : 'Falha ao salvar.'); } finally { setBusy(false); }
  }
  return <section aria-labelledby="developer-heading"><h2 id="developer-heading">Cadastro da Incorporadora Titular</h2>
    <p>Empresa titular do sistema. Campos com * são obrigatórios.</p>
    {!ready && <p role="status">Aguardando os dados da incorporadora.</p>}
    <form onSubmit={save}><fieldset disabled={!ready || !edit || busy}><legend>Identificação e contato</legend><div className="corp-grid">
      {developerFields.map(([name,label]) => <Field key={name} name={name} label={`${label}${['legal_name','trade_name','cnpj'].includes(name) ? ' *' : ''}`}
        value={data[name]} required={['legal_name','trade_name','cnpj'].includes(name)} type={name==='corporate_email' ? 'email' : 'text'}
        maxLength={name==='state' ? 2 : 200} onChange={v => setData(d => ({...d,[name]:v}))} />)}
      <StatusField value={data.status} onChange={status => setData(d => ({...d,status}))}/>
    </div>{edit && <><Field name="reason" label="Motivo da alteração *" value={reason} required maxLength={1000} onChange={setReason}/>
    <button disabled={reason.trim().length < 5}>{busy ? 'Salvando…' : 'Salvar incorporadora'}</button></>}</fieldset></form>
    {!edit && <p className="corp-note">Seu perfil permite consultar este cadastro.</p>}
  </section>;
}
const newUser: Partial<Profile> = {full_name:'',display_name:'',email:'',phone:'',role:'gestor_incorporadora',status:'ativo',creci_uf:null,creci_number:null,creci_type:null};
function ProfilesForm({api,notice}: {api: CorporateApi; notice: Notice}) {
  const [rows,setRows] = useState<Profile[]>([]); const [data,setData] = useState<Partial<Profile>>({...newUser});
  const [reason,setReason] = useState(''); const [busy,setBusy] = useState(false);
  useEffect(() => { let live=true; api.profiles().then(r => {if(live)setRows(r);}).catch(e => {if(live)notice(e.message);}); return () => {live=false;}; },[api,notice]);
  async function save(e: FormEvent) {
    e.preventDefault(); if(busy)return; setBusy(true);
    try { await api.saveProfile(data,reason.trim()); setRows(await api.profiles());setData({...newUser});setReason('');notice('Perfil corporativo salvo e auditado.'); }
    catch(e) { notice(e instanceof Error ? e.message : 'Falha ao salvar perfil.'); } finally {setBusy(false);}
  }
  async function invite(id: string) {setBusy(true);try {await api.invite(id);notice('Convite enviado para o e-mail cadastrado.');}
    catch(e){notice(e instanceof Error ? e.message : 'Falha no convite.');}finally{setBusy(false);}}
  return <section aria-labelledby="users-heading"><h2 id="users-heading">Cadastro de Usuários Corporativos da Incorporadora</h2>
    <p>A gestão rápida de recepcionistas permanece no Módulo Plantão. CPF de corretor não é solicitado nem armazenado.</p>
    <form onSubmit={save}><fieldset disabled={busy}><legend>{data.id ? 'Editar usuário corporativo' : 'Novo usuário corporativo'}</legend><div className="corp-grid">
      <Field name="full_name" label="Nome completo *" value={data.full_name} required onChange={v=>setData(d=>({...d,full_name:v}))}/>
      <Field name="display_name" label="Nome de exibição *" value={data.display_name} required maxLength={100} onChange={v=>setData(d=>({...d,display_name:v}))}/>
      <Field name="email" label="E-mail *" type="email" value={data.email} required disabled={!!data.auth_user_id} onChange={v=>setData(d=>({...d,email:v}))}/>
      <Field name="phone" label="Telefone" value={data.phone} onChange={v=>setData(d=>({...d,phone:v}))}/>
      <label className="corp-field">Perfil *<select name="role" value={data.role} onChange={e=>setData(d=>({...d,role:e.target.value as Role}))}>
        {corporateRoles.map(role=><option key={role} value={role}>{roleLabels[role]}</option>)}
      </select></label><StatusField value={data.status!} onChange={status=>setData(d=>({...d,status}))}/>
      <Field name="creci_uf" label="CRECI — UF (opcional)" value={data.creci_uf} maxLength={2} onChange={v=>setData(d=>({...d,creci_uf:v}))}/>
      <Field name="creci_number" label="CRECI — Número (opcional)" value={data.creci_number} onChange={v=>setData(d=>({...d,creci_number:v}))}/>
      <label className="corp-field">CRECI — Tipo<select name="creci_type" value={data.creci_type ?? ''} onChange={e=>setData(d=>({...d,creci_type:e.target.value as 'F'|'J'||null}))}>
        <option value="">Não informado</option><option value="F">Pessoa física</option><option value="J">Pessoa jurídica</option>
      </select></label></div>
      <Field name="profile_reason" label="Motivo da alteração *" value={reason} required maxLength={1000} onChange={setReason}/>
      <div className="corp-actions"><button disabled={reason.trim().length<5}>Salvar usuário</button>
        {data.id && <button type="button" className="corp-secondary" onClick={()=>{setData({...newUser});setReason('');}}>Cancelar edição</button>}</div>
    </fieldset></form>
    <div className="corp-table"><table><caption>Usuários corporativos cadastrados</caption><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Status / Acesso</th><th>Ações</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}><td>{row.full_name}</td><td>{row.email}</td><td>{roleLabels[row.role]}</td><td>{row.status} / {row.auth_user_id ? 'Vinculado' : 'Aguardando acesso'}</td>
      <td><button className="corp-secondary" disabled={busy} onClick={()=>{setData(row);setReason('');}}>Editar {row.display_name}</button>
      {!row.auth_user_id && row.status==='ativo' && <button disabled={busy} onClick={()=>invite(row.id)}>Enviar convite a {row.display_name}</button>}</td></tr>)}</tbody></table></div>
  </section>;
}
function PrivacyPanel({api,profile,notice}: {api: CorporateApi; profile: Profile; notice: Notice}) {
  const [rows,setRows]=useState<Customer[]>([]); const [selected,setSelected]=useState<string|null>(null);
  const [password,setPassword]=useState('');const [reason,setReason]=useState('');const [busy,setBusy]=useState(false);
  const [revealed,setRevealed]=useState<Customer|null>(null); const [end,setEnd]=useState(false);
  useEffect(()=>{let live=true;api.customers().then(r=>{if(live){setRows(r);setEnd(r.length<25);}}).catch(e=>{if(live)notice(e.message);});return()=>{live=false;};},[api,notice]);
  useEffect(()=>{if(!revealed)return;const timer=window.setTimeout(()=>setRevealed(null),60000);return()=>window.clearTimeout(timer);},[revealed]);
  // This listener belongs exclusively to the corporate module; shift clock/state is untouched.
  useEffect(()=>{const hide=()=>{if(document.hidden){setRevealed(null);setPassword('');}};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);},[]);
  async function reveal(e: FormEvent){e.preventDefault();if(!selected||busy)return;setBusy(true);setRevealed(null);
    const enteredPassword=password;setPassword('');
    try{const value=await api.reveal(selected,enteredPassword,reason.trim());if(!document.hidden)setRevealed(value);setSelected(null);setReason('');notice('Visualização autorizada e registrada na auditoria.');}
    catch(e){notice(e instanceof Error?e.message:'Acesso não autorizado.');}finally{setPassword('');setBusy(false);}}
  async function more(){setBusy(true);try{const next=await api.customers(rows[rows.length - 1]);setRows(r=>[...r,...next]);setEnd(next.length<25);}
    catch(e){notice(e instanceof Error?e.message:'Falha na consulta.');}finally{setBusy(false);}}
  return <section aria-labelledby="privacy-heading"><h2 id="privacy-heading">Consulta protegida de clientes</h2>
    <p>O servidor entrega os dados mascarados. Cada consulta é registrada na trilha de auditoria.</p>
    {!canReveal(profile.role)&&<p className="corp-note">Seu perfil consulta somente dados mascarados.</p>}
    <div className="corp-table"><table><caption>Histórico de visitas — verificação de acesso LGPD</caption><thead><tr><th>Registro</th><th>Cliente</th><th>Telefone</th><th>Acesso</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.customer_name}</td><td>{row.phone}</td><td>
      {canReveal(profile.role)?<button disabled={busy} onClick={()=>{setSelected(row.id);setRevealed(null);setPassword('');setReason('');}}>Solicitar visualização</button>:'Mascarado'}</td></tr>)}</tbody></table></div>
    {!rows.length&&<p>Nenhum cliente encontrado no histórico.</p>}
    {!end&&<button className="corp-secondary" disabled={busy} onClick={more}>Carregar mais clientes</button>}
    {selected&&<form onSubmit={reveal} aria-label="Confirmar visualização de dados"><fieldset disabled={busy}><legend>Confirmação de acesso</legend>
      <p>Registro: {selected}. Informe sua própria senha. Não inclua dados pessoais no motivo.</p>
      <Field name="confirmation_password" label="Confirme sua senha *" type="password" value={password} required maxLength={1024} onChange={setPassword}/>
      <Field name="access_reason" label="Motivo da visualização *" value={reason} required maxLength={1000} onChange={setReason}/>
      <div className="corp-actions"><button disabled={!password||reason.trim().length<5}>Confirmar e visualizar</button>
      <button type="button" className="corp-secondary" onClick={()=>{setSelected(null);setPassword('');setReason('');}}>Cancelar</button></div></fieldset></form>}
    {revealed&&<div className="corp-sensitive" aria-label="Dados pessoais autorizados"><p><strong>{revealed.customer_name}</strong></p><p>{revealed.phone}</p>
      <p>Visíveis por até 60 segundos nesta tela.</p><button onClick={()=>setRevealed(null)}>Ocultar agora</button></div>}
  </section>;
}
function AuditPanel({api,notice}: {api: CorporateApi; notice: Notice}){
  const [rows,setRows]=useState<Audit[]>([]);const [busy,setBusy]=useState(false);const [end,setEnd]=useState(false);
  useEffect(()=>{let live=true;api.audit().then(r=>{if(live){setRows(r);setEnd(r.length<50);}}).catch(e=>{if(live)notice(e.message);});return()=>{live=false;};},[api,notice]);
  async function load(more: boolean){setBusy(true);try{const r=await api.audit(more?rows[rows.length - 1]?.id:undefined);setRows(prev=>more?[...prev,...r]:r);setEnd(r.length<50);}
    catch(e){setRows([]);notice(e instanceof Error?e.message:'Falha na auditoria.');}finally{setBusy(false);}}
  return <section aria-labelledby="audit-heading"><h2 id="audit-heading">Trilha de Auditoria Imutável</h2><p>Histórico somente para leitura. Eventos não podem ser editados ou excluídos pela aplicação.</p>
    <button onClick={()=>load(false)} disabled={busy}>Atualizar auditoria</button>
    <div className="corp-table"><table><caption>Eventos mais recentes — horário de Brasília</caption><thead><tr><th>Data / Hora</th><th>Usuário / Perfil</th><th>Ação / Registro</th><th>Motivo</th><th>Origem</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.id}><td>{new Date(r.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</td><td>{r.user_id??'Administração do banco'}<br/>{roleLabels[r.role as Role]??r.role}</td>
      <td>{r.action}<br/>{r.target_table}<br/>{r.record_id}</td><td>{r.reason??'—'}</td><td>{r.ip_address??'IP não informado'}<br/>{r.user_agent??'—'}</td></tr>)}</tbody></table></div>
    {!end&&<button className="corp-secondary" disabled={busy} onClick={()=>load(true)}>Carregar eventos anteriores</button>}
  </section>;
}
export default function CorporateWorkspace({profile,signOut,api=corporateApi}: {profile: Profile; signOut:()=>void; api?: CorporateApi}) {
  const [tab,setTab]=useState('developer');const [message,notice]=useState('');
  return <div className="corp"><header className="corp-header"><div><p>FASE 2 · MÓDULO 1A</p><h1>Administração da Incorporadora</h1>
    <p>{profile.display_name} · {roleLabels[profile.role]}</p></div><div className="corp-actions"><a href="/">Voltar ao Plantão</a><button className="corp-secondary" onClick={signOut}>Sair</button></div></header>
    <main className="corp-main"><nav aria-label="Administração corporativa">
      <button aria-pressed={tab==='developer'} onClick={()=>{setTab('developer');notice('');}}>Incorporadora Titular</button>
      {profile.role==='admin_sistema'&&<button aria-pressed={tab==='users'} onClick={()=>{setTab('users');notice('');}}>Usuários Corporativos</button>}
      {canReadCustomers(profile.role)&&<button aria-pressed={tab==='privacy'} onClick={()=>{setTab('privacy');notice('');}}>Consulta Protegida</button>}
      {canReveal(profile.role)&&<button aria-pressed={tab==='audit'} onClick={()=>{setTab('audit');notice('');}}>Auditoria Imutável</button>}
    </nav>{message&&<p role="status" className="corp-note">{message}</p>}
    {tab==='developer'&&<DeveloperForm api={api} profile={profile} notice={notice}/>}
    {tab==='users'&&profile.role==='admin_sistema'&&<ProfilesForm api={api} notice={notice}/>}
    {tab==='privacy'&&canReadCustomers(profile.role)&&<PrivacyPanel api={api} profile={profile} notice={notice}/>}
    {tab==='audit'&&canReveal(profile.role)&&<AuditPanel api={api} notice={notice}/>}
    </main></div>;
}
