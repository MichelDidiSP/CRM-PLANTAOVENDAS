import { corporateAccess } from './handler.ts';
Deno.serve(corporateAccess({
  url: Deno.env.get('SUPABASE_URL') ?? '',
  anonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  appOrigin: (Deno.env.get('CORPORATE_APP_ORIGIN') ?? '').replace(/\/$/, ''),
}));
