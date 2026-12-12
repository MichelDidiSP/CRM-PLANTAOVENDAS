import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({create:vi.fn(),rpc:vi.fn(),invoke:vi.fn()}));
vi.mock('@supabase/supabase-js',()=>({createClient:mocks.create}));
beforeEach(()=>{vi.resetModules();vi.clearAllMocks();vi.stubEnv('VITE_SUPABASE_URL','https://project.example');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public-key');mocks.create.mockReturnValue({rpc:mocks.rpc,functions:{invoke:mocks.invoke}});});
it('usa somente cliente real e sessão em memória',async()=>{
 const {corporateClient}=await import('./api');corporateClient();corporateClient();
 expect(mocks.create).toHaveBeenCalledTimes(1);expect(mocks.create).toHaveBeenCalledWith('https://project.example','public-key',{
  auth:{persistSession:false,detectSessionInUrl:true,storageKey:'crm-corporate-auth'},
 });
});
it('falha fechada sem configuração e não cria banco mock',async()=>{
 vi.stubEnv('VITE_SUPABASE_URL','');const {corporateClient}=await import('./api');expect(()=>corporateClient()).toThrow('Configure a conexão');expect(mocks.create).not.toHaveBeenCalled();
});
it('consulta clientes exclusivamente pela projeção mascarada RPC',async()=>{
 mocks.rpc.mockResolvedValue({data:[],error:null});const {corporateApi}=await import('./api');await corporateApi.customers();
 expect(mocks.rpc).toHaveBeenCalledWith('corporate_customer_page',{p_before:null,p_before_id:null});
});
it('envia confirmação de senha somente à Edge Function',async()=>{
 mocks.invoke.mockResolvedValue({data:{masked:false},error:null});const {corporateApi}=await import('./api');await corporateApi.reveal('id','password','Motivo válido');
 expect(mocks.rpc).not.toHaveBeenCalled();expect(mocks.invoke).toHaveBeenCalledWith('corporate-access',{body:{action:'unmask',record_id:'id',password:'password',reason:'Motivo válido'}});
});
it('propaga falha de RPC sem substituir por dados de demonstração',async()=>{
 mocks.rpc.mockResolvedValue({data:null,error:{message:'Perfil bloqueado'}});const {corporateApi}=await import('./api');await expect(corporateApi.me()).rejects.toThrow('Perfil bloqueado');
});
