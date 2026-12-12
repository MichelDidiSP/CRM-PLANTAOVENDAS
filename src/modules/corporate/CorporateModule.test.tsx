// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({getSession:vi.fn(),onAuthStateChange:vi.fn(),signInWithPassword:vi.fn(),updateUser:vi.fn(),signOut:vi.fn(),me:vi.fn()}));
vi.mock('./api',()=>({corporateClient:()=>({auth:m}),corporateApi:{me:m.me}}));
vi.mock('./CorporateWorkspace',()=>({default:({profile,signOut}:{profile:{display_name:string};signOut:()=>void})=><div>{profile.display_name}<button onClick={signOut}>Sair</button></div>}));
import CorporateModule from './CorporateModule';
let root:Root;let div:HTMLDivElement;let event:(name:string)=>void;
const profile={id:'id',role:'admin_sistema',status:'ativo',display_name:'Admin autenticado'};
async function settle(work:()=>void=()=>{}){await act(async()=>{work();for(let i=0;i<30;i++)await Promise.resolve();});}
async function value(type:string,text:string){await settle(()=>{const input=div.querySelector<HTMLInputElement>(`input[type="${type}"]`)!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,text);input.dispatchEvent(new Event('input',{bubbles:true}));});}
async function submit(){await settle(()=>div.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));}
beforeEach(()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.clearAllMocks();window.history.replaceState(null,'','/corporativo');
 div=document.createElement('div');document.body.appendChild(div);root=createRoot(div);
 m.getSession.mockResolvedValue({data:{session:null}});m.me.mockResolvedValue(profile);
 m.onAuthStateChange.mockImplementation(callback=>{event=callback;return {data:{subscription:{unsubscribe:vi.fn()}}};});
 m.signInWithPassword.mockResolvedValue({error:null});m.updateUser.mockResolvedValue({error:null});m.signOut.mockResolvedValue({error:null});
});
afterEach(async()=>{await settle(()=>root.unmount());div.remove();window.history.replaceState(null,'','/');vi.useRealTimers();vi.unstubAllGlobals();});
it('login consulta o perfil corporativo e sair limpa a tela',async()=>{
 await settle(()=>root.render(<CorporateModule/>));await value('email','admin@example.com');await value('password','senha');await submit();
 expect(m.signInWithPassword).toHaveBeenCalledWith({email:'admin@example.com',password:'senha'});expect(div.textContent).toContain('Admin autenticado');
 expect(div.querySelector('input[type="password"]')).toBeNull();await settle(()=>div.querySelector('button')!.click());
 expect(m.signOut).toHaveBeenCalledWith({scope:'local'});expect(div.textContent).not.toContain('Admin autenticado');
});
it('perfil não autorizado nunca abre a área administrativa',async()=>{
 m.me.mockRejectedValue(new Error('Perfil corporativo bloqueado'));await settle(()=>root.render(<CorporateModule/>));await value('email','blocked@example.com');await value('password','senha');await submit();
 expect(div.textContent).toContain('Perfil corporativo bloqueado');expect(div.textContent).not.toContain('Admin autenticado');expect(div.querySelector<HTMLInputElement>('input[type="password"]')!.value).toBe('');
});
it('convite permite definir senha sem pedir a senha anterior',async()=>{
 window.history.replaceState(null,'','/corporativo#type=invite');m.getSession.mockResolvedValue({data:{session:{access_token:'invite-token'}}});
 await settle(()=>root.render(<CorporateModule/>));expect(div.textContent).toContain('Definir senha de acesso');expect(div.querySelector('input[type="email"]')).toBeNull();
 await value('password','nova-senha-segura');await submit();expect(m.updateUser).toHaveBeenCalledWith({password:'nova-senha-segura'});expect(window.location.hash).toBe('');expect(div.textContent).toContain('Admin autenticado');
});
it('resposta pendente de perfil não restaura sessão encerrada',async()=>{
 let resolve!:(p:unknown)=>void;m.getSession.mockResolvedValue({data:{session:{access_token:'token'}}});m.me.mockReturnValue(new Promise(r=>{resolve=r;}));
 await settle(()=>root.render(<CorporateModule/>));await settle(()=>event('SIGNED_OUT'));await settle(()=>resolve(profile));
 expect(div.textContent).not.toContain('Admin autenticado');
});
it('login pendente não restaura sessão após evento de saída',async()=>{
 let resolve!:(p:unknown)=>void;m.me.mockReturnValue(new Promise(r=>{resolve=r;}));
 await settle(()=>root.render(<CorporateModule/>));await value('email','admin@example.com');await value('password','senha');await submit();
 await settle(()=>event('SIGNED_OUT'));await settle(()=>resolve(profile));
 expect(div.textContent).not.toContain('Admin autenticado');expect(div.querySelector('fieldset')!.disabled).toBe(false);
});
