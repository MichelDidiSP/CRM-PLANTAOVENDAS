// @vitest-environment jsdom
import { act } from 'react';
import { createRoot,type Root } from 'react-dom/client';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import CorporateWorkspace from './CorporateWorkspace';
import type { CorporateApi } from './api';
import { emptyDeveloper,type Profile,type Role } from './domain';
let container: HTMLDivElement;let root:Root;let api:CorporateApi;
const profile:Profile={id:'profile',auth_user_id:'auth-id',full_name:'Administrador',display_name:'Admin',email:'admin@example.com',phone:null,role:'admin_sistema',status:'ativo',creci_uf:null,creci_number:null,creci_type:null};
const customer={id:'customer-id',customer_name:'Cliente protegido',phone:'(**) *****-****',masked:true,created_at:'2026-12-12T12:00:00Z'};
async function settle(work:()=>void=()=>{}){await act(async()=>{work();for(let i=0;i<30;i++)await Promise.resolve();});}
async function render(role:Role='admin_sistema'){await settle(()=>root.render(<CorporateWorkspace profile={{...profile,role}} api={api} signOut={()=>root.render(<p>Sessão encerrada</p>)}/>));}
function button(text:string){return [...container.querySelectorAll('button')].find(b=>b.textContent===text)!;}
async function click(text:string){await settle(()=>button(text).click());}
async function input(name:string,value:string){await settle(()=>{
 const field=container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));
});}
async function submit(){await settle(()=>container.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
beforeEach(()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
 api={me:vi.fn().mockResolvedValue(profile),developer:vi.fn().mockResolvedValue({...emptyDeveloper,legal_name:'Incorporadora Teste',trade_name:'Teste',cnpj:'12345678000190'}),
  saveDeveloper:vi.fn().mockImplementation(async d=>d),profiles:vi.fn().mockResolvedValue([profile]),saveProfile:vi.fn().mockResolvedValue(profile),
  audit:vi.fn().mockResolvedValue([{id:1,role:'admin_sistema',user_id:'auth-id',action:'update',target_table:'developers',reason:'Correção cadastral',created_at:'2026-12-12T12:00:00Z'}]),
  customers:vi.fn().mockResolvedValue([customer]),reveal:vi.fn().mockResolvedValue({...customer,customer_name:'Maria Exemplo',phone:'11987654321',masked:false}),invite:vi.fn().mockResolvedValue({sent:true})};
});
afterEach(async()=>{await settle(()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();});
describe('telas corporativas 1A',()=>{
 it('carrega e salva a incorporadora com motivo e dados completos',async()=>{
  await render();expect(container.textContent).toContain('Cadastro da Incorporadora Titular');
  await input('street','Rua Exemplo');await input('reason','Correção do endereço');await submit();
  expect(api.saveDeveloper).toHaveBeenCalledWith(expect.objectContaining({street:'Rua Exemplo',cnpj:'12345678000190'}),'Correção do endereço');
  expect(container.textContent).toContain('salvo e auditado');
 });
 it('coordenador somente consulta e não recebe atalhos de usuários ou clientes',async()=>{
  await render('coordenador_plantao');expect(button('Usuários Corporativos')).toBeUndefined();expect(button('Consulta Protegida')).toBeUndefined();
  expect(container.querySelector('fieldset')!.disabled).toBe(true);expect(button('Salvar incorporadora')).toBeUndefined();
 });
 it('cadastro corporativo oferece cinco perfis e nenhum CPF',async()=>{
  await render();await click('Usuários Corporativos');
  const options=[...container.querySelectorAll('select[name="role"] option')].map(o=>o.getAttribute('value'));
  expect(options).toHaveLength(5);expect(options).not.toContain('recepcao');expect(container.querySelector('input[name="cpf"]')).toBeNull();
  await input('full_name','Gestora Teste');await input('display_name','Gestora');await input('email','gestora@example.com');await input('profile_reason','Criação de acesso corporativo');await submit();
  expect(api.saveProfile).toHaveBeenCalledWith(expect.objectContaining({full_name:'Gestora Teste',role:'gestor_incorporadora'}),'Criação de acesso corporativo');
 });
 it('gestor recebe apenas PII mascarada e não pode solicitar senha para revelar',async()=>{
  await render('gestor_incorporadora');await click('Consulta Protegida');expect(container.textContent).toContain('Cliente protegido');
  expect(container.textContent).not.toContain('Maria Exemplo');expect(button('Solicitar visualização')).toBeUndefined();expect(api.reveal).not.toHaveBeenCalled();
 });
 it('diretor confirma senha e motivo, revela, limpa senha e oculta após 60 segundos',async()=>{
  vi.useFakeTimers();await render('diretor_vendas');await click('Consulta Protegida');await click('Solicitar visualização');
  expect(button('Confirmar e visualizar').disabled).toBe(true);await input('confirmation_password','senha-segura');await input('access_reason','Conferência de cadastro');await submit();
  expect(api.reveal).toHaveBeenCalledWith('customer-id','senha-segura','Conferência de cadastro');expect(container.textContent).toContain('Maria Exemplo');
  expect(container.querySelector('input[type="password"]')).toBeNull();await settle(()=>vi.advanceTimersByTime(60000));expect(container.textContent).not.toContain('Maria Exemplo');
 });
 it('falha de confirmação mantém máscara e apaga a senha digitada',async()=>{
  vi.mocked(api.reveal).mockRejectedValue(new Error('Senha não confirmada'));await render();await click('Consulta Protegida');await click('Solicitar visualização');
  await input('confirmation_password','incorreta');await input('access_reason','Motivo válido');await submit();
  expect(container.textContent).not.toContain('Maria Exemplo');expect(container.textContent).toContain('Senha não confirmada');
  expect(container.querySelector<HTMLInputElement>('input[type="password"]')!.value).toBe('');
 });
 it('trocar de tela ou sair remove imediatamente os dados revelados',async()=>{
  await render();await click('Consulta Protegida');await click('Solicitar visualização');await input('confirmation_password','senha');await input('access_reason','Motivo válido');await submit();
  await click('Incorporadora Titular');expect(container.textContent).not.toContain('Maria Exemplo');await click('Sair');expect(container.textContent).toBe('Sessão encerrada');
 });
 it('auditoria é somente leitura e permite atualização',async()=>{
  await render();await click('Auditoria Imutável');expect(container.textContent).toContain('Correção cadastral');
  expect(container.querySelectorAll('input,select')).toHaveLength(0);expect(button('Excluir')).toBeUndefined();await click('Atualizar auditoria');expect(api.audit).toHaveBeenCalledTimes(2);
 });
 it('não oferece cadastro editável com conexão falha',async()=>{
  vi.mocked(api.developer).mockRejectedValue(new Error('Banco indisponível'));await render();expect(container.querySelector('fieldset')!.disabled).toBe(true);
  expect(container.textContent).toContain('Banco indisponível');expect(api.saveDeveloper).not.toHaveBeenCalled();
 });
});
