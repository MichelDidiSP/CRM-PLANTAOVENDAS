export const roleLabels = {
  admin_sistema: 'Admin Sistema', diretor_vendas: 'Diretor de Vendas', gestor_incorporadora: 'Gestor da Incorporadora',
  gerente_produto: 'Gerente de Produto', coordenador_plantao: 'Coordenador de Plantão',
  gerente_parcerias: 'Gerente de Parcerias', gerente_equipe: 'Gerente de Equipe', diretor_imobiliaria: 'Diretor de Imobiliária',
  recepcao: 'Recepção', corretor: 'Corretor', correspondente_bancario: 'Correspondente Bancário',
} as const;
export type Role = keyof typeof roleLabels;
export const corporateRoles: Role[] = ['admin_sistema','diretor_vendas','gestor_incorporadora','gerente_produto','coordenador_plantao'];
export type Status = 'ativo' | 'inativo' | 'bloqueado';
export type Profile = { id: string; auth_user_id: string | null; full_name: string; display_name: string; email: string;
  phone: string | null; role: Role; status: Status; creci_uf: string | null; creci_number: string | null; creci_type: 'F' | 'J' | null };
export type Developer = { id?: string; legal_name: string; trade_name: string; cnpj: string; status: Status;
  state_registration: string; municipal_registration: string; postal_code: string; street: string; address_number: string;
  complement: string; neighborhood: string; city: string; state: string; country: string;
  corporate_email: string; corporate_phone: string; legal_representative: string };
export type Audit = { id: number; user_id: string | null; role: string; action: string; target_table: string;
  record_id: string | null; reason: string | null; ip_address: string | null; user_agent: string | null; created_at: string };
export type Customer = { id: string; customer_name: string; phone: string | null; created_at?: string; masked: boolean };
export const canEditDeveloper = (role: Role) => ['admin_sistema','diretor_vendas','gestor_incorporadora'].includes(role);
export const canReveal = (role: Role) => ['admin_sistema','diretor_vendas'].includes(role);
export const canReadCustomers = (role: Role) => canReveal(role) || role === 'gestor_incorporadora';
export const normalizeCnpj = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const validCnpjFormat = (value: string) => /^[A-Z0-9]{12}[0-9]{2}$/.test(normalizeCnpj(value));
export const emptyDeveloper: Developer = { legal_name:'',trade_name:'',cnpj:'',status:'ativo',state_registration:'',municipal_registration:'',
 postal_code:'',street:'',address_number:'',complement:'',neighborhood:'',city:'',state:'',country:'Brasil',corporate_email:'',corporate_phone:'',legal_representative:'' };
