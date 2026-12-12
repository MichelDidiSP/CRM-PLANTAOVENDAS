import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Audit, Customer, Developer, Profile } from './domain';
// Separate from the legacy shift client. No mock fallback and no persistent token storage.
let instance: SupabaseClient | undefined;
export function corporateClient() {
  if (!instance) {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('Configure a conexão com o Supabase para usar a área corporativa.');
    instance = createClient(url, key, { auth: { persistSession: false, detectSessionInUrl: true, storageKey: 'crm-corporate-auth' } });
  }
  return instance;
}
async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await corporateClient().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
async function edge<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await corporateClient().functions.invoke('corporate-access', { body });
  if (error) {
    const response = error.context;
    const detail = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(detail?.error ?? 'Não foi possível concluir a operação no servidor.');
  }
  return data as T;
}
export const corporateApi = {
  me: () => rpc<Profile>('corporate_me'),
  developer: () => rpc<Developer | null>('corporate_get_developer'),
  saveDeveloper: (data: Developer, reason: string) => rpc<Developer>('corporate_save_developer', { p_data: data, p_reason: reason }),
  profiles: () => rpc<Profile[]>('corporate_list_profiles'),
  saveProfile: (data: Partial<Profile>, reason: string) => rpc<Profile>('corporate_save_profile', { p_data: data, p_reason: reason }),
  audit: (before?: number) => rpc<Audit[]>('corporate_audit_page', { p_before: before ?? null }),
  customers: (before?: Customer) => rpc<Customer[]>('corporate_customer_page', { p_before: before?.created_at ?? null, p_before_id: before?.id ?? null }),
  reveal: (id: string, password: string, reason: string) => edge<Customer>({ action:'unmask',record_id:id,password,reason }),
  invite: (id: string) => edge<{sent: boolean}>({ action:'invite',record_id:id }),
};
export type CorporateApi = typeof corporateApi;
