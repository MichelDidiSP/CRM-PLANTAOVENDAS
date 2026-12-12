import { beforeEach,describe,expect,it,vi } from 'vitest';
import { corporateAccess,type EdgeConfig } from '../../../supabase/functions/corporate-access/handler';
const actor='aaaaaaaa-1111-1111-1111-111111111111';const record='bbbbbbbb-1111-1111-1111-111111111111';
const config: EdgeConfig={url:'https://supabase.example',anonKey:'public-key',serviceKey:'server-secret',appOrigin:'https://crm.example'};
const validBody={action:'unmask',record_id:record,password:'secret-password',reason:'Conferência autorizada'};
let role='diretor_vendas';let active=true;let validToken=true;let passwordMatches=true;let wrongUser=false;let refuseAudit=false;let refuseAttempt=false;
let calls: {url:string;options:RequestInit;body:any}[]=[];
const fetcher=vi.fn(async (url: string | URL | Request,options?:RequestInit)=>{
 const address=String(url);const body=options?.body?JSON.parse(String(options.body)):null;calls.push({url:address,options:options!,body});
 const result=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
 if(address.endsWith('/auth/v1/user'))return result(validToken?{id:actor,email:'director@example.com',email_confirmed_at:'2026-12-12'}:{},validToken?200:401);
 if(address.endsWith('/corporate_me'))return result({id:'profile',role,status:active?'ativo':'bloqueado'},active?200:403);
 if(address.endsWith('/corporate_sensitive_action')){
   if(body.p_operation==='unmask_attempt'&&refuseAttempt)return result({},403);
   if(body.p_operation==='unmask_reveal')return result({id:record,customer_name:'Cliente Confidencial',phone:'11999999999',masked:false},refuseAudit?403:200);
   return result({email:'invited@example.com'});
 }
 if(address.includes('/auth/v1/token'))return result(passwordMatches?{user:{id:wrongUser?'someone-else':actor},access_token:'disposable-token'}:{},passwordMatches?200:400);
 return result({});
}) as unknown as typeof fetch;
const request=(body:unknown=validBody,headers:Record<string,string>={Authorization:'Bearer validated-token',Origin:config.appOrigin})=>new Request('https://edge.example',{
 method:'POST',headers:{'Content-Type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body),
});
beforeEach(()=>{calls=[];role='diretor_vendas';active=true;validToken=true;passwordMatches=true;wrongUser=false;refuseAudit=false;refuseAttempt=false;vi.clearAllMocks();});
describe('Edge Function: confirmação de senha no servidor',()=>{
 it('revela somente após validar token, perfil, senha do mesmo usuário e auditoria',async()=>{
  const response=await corporateAccess(config,fetcher)(request({...validBody,p_actor:'attacker',email:'attacker@example.com',passwordConfirmed:true}));
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({customer_name:'Cliente Confidencial',masked:false});
  expect(calls.find(c=>c.url.includes('/auth/v1/token'))!.body).toEqual({email:'director@example.com',password:'secret-password'});
  expect(calls.filter(c=>c.body?.p_operation).map(c=>c.body.p_operation)).toEqual(['unmask_attempt','unmask_reveal']);
  expect(calls.filter(c=>c.body?.p_operation).every(c=>c.body.p_actor===actor)).toBe(true);
  expect(calls.some(c=>c.url.endsWith('/auth/v1/logout?scope=local'))).toBe(true);
  expect(response.headers.get('cache-control')).toBe('no-store');
 });
 it.each(['gestor_incorporadora','gerente_produto','corretor','recepcao'])('nega desmascaramento ao perfil %s mesmo com senha',async r=>{
  role=r;expect((await corporateAccess(config,fetcher)(request())).status).toBe(403);expect(calls.some(c=>c.url.includes('/token'))).toBe(false);
 });
 it('rejeita senha inválida e registra recusa sem devolver PII ou segredo',async()=>{
  passwordMatches=false;const response=await corporateAccess(config,fetcher)(request());const text=await response.text();
  expect(response.status).toBe(403);expect(calls.some(c=>c.body?.p_operation==='unmask_denied')).toBe(true);
  expect(calls.some(c=>c.body?.p_operation==='unmask_reveal')).toBe(false);expect(text).not.toMatch(/secret|Confidencial|11999999999/);
 });
 it('recusa senha que autentica outra identidade',async()=>{wrongUser=true;expect((await corporateAccess(config,fetcher)(request())).status).toBe(403);});
 it('nega perfil bloqueado mesmo com JWT válido',async()=>{active=false;expect((await corporateAccess(config,fetcher)(request())).status).toBe(403);});
 it('nega token inválido',async()=>{validToken=false;expect((await corporateAccess(config,fetcher)(request())).status).toBe(401);});
 it('nega acesso sem token',async()=>{expect((await corporateAccess(config,fetcher)(request(validBody,{}))).status).toBe(401);expect(calls).toHaveLength(0);});
 it.each([{...validBody,reason:' '},{...validBody,password:undefined},{...validBody,reason:'a'.repeat(1001)}])('não aceita senha/motivo ausente ou inválido',async body=>{
   expect((await corporateAccess(config,fetcher)(request(body))).status).toBe(400);expect(calls.some(c=>c.url.includes('/token'))).toBe(false);
 });
 it('falha fechada quando a auditoria ou autorização do banco falha após a senha',async()=>{
  refuseAudit=true;const response=await corporateAccess(config,fetcher)(request());expect(response.status).toBe(403);expect(await response.text()).not.toContain('Cliente Confidencial');
 });
 it('respeita limite de tentativas aplicado pelo banco antes de verificar senha',async()=>{
  refuseAttempt=true;expect((await corporateAccess(config,fetcher)(request())).status).toBe(403);expect(calls.some(c=>c.url.includes('/token'))).toBe(false);
 });
 it('limita origem, método, formato e tamanho',async()=>{
  const handler=corporateAccess(config,fetcher);
  expect((await handler(request(validBody,{Origin:'https://untrusted.example'}))).status).toBe(403);
  expect((await handler(new Request('https://edge.example'))).status).toBe(405);
  expect((await handler(request('invalid'))).status).toBe(400);
  expect((await handler(request('x'.repeat(6001)))).status).toBe(413);
 });
 it('trata preflight e ausência de configuração',async()=>{
  expect((await corporateAccess(config,fetcher)(new Request('https://edge.example',{method:'OPTIONS',headers:{Origin:config.appOrigin}}))).status).toBe(204);
  expect((await corporateAccess({...config,serviceKey:''},fetcher)(request())).status).toBe(503);
 });
 it('convida somente para o e-mail cadastrado e URL configurada no servidor',async()=>{
  role='admin_sistema';const response=await corporateAccess(config,fetcher)(request({action:'invite',record_id:record,email:'attacker@example.com',redirectTo:'https://untrusted.example'}));
  expect(response.status).toBe(200);const invite=calls.find(c=>c.url.includes('/auth/v1/invite'))!;
  expect(invite.body).toEqual({email:'invited@example.com'});expect(decodeURIComponent(invite.url)).toContain('https://crm.example/corporativo');
  expect(calls.filter(c=>c.body?.p_operation).map(c=>c.body.p_operation)).toEqual(['invite_attempt','invite_sent']);
 });
 it('diretor não pode convidar usuários',async()=>{expect((await corporateAccess(config,fetcher)(request({action:'invite',record_id:record}))).status).toBe(403);});
 it('não serializa mensagens de erro que possam conter credenciais',async()=>{
  const failing=vi.fn().mockRejectedValue(new Error('secret-password server-secret'));
  const response=await corporateAccess(config,failing)(request());expect(response.status).toBe(503);expect(await response.text()).not.toContain('secret');
 });
});
