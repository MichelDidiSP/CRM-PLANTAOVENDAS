\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.expect_error(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement;
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM ~ expected THEN RETURN; END IF;
   RAISE EXCEPTION 'Erro inesperado: % (esperado %)', SQLERRM,expected;
 END;
 RAISE EXCEPTION 'A operação deveria ter sido recusada: %',statement;
END;
$$;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('a1000000-0000-0000-0000-000000000001','admin@example.com',now()),
 ('a1000000-0000-0000-0000-000000000002','diretor@example.com',now()),
 ('a1000000-0000-0000-0000-000000000003','gestor@example.com',now()),
 ('a1000000-0000-0000-0000-000000000004','coordenador@example.com',now()),
 ('a1000000-0000-0000-0000-000000000005','inativo@example.com',now()),
 ('a1000000-0000-0000-0000-000000000006','bloqueado@example.com',now()),
 ('a1000000-0000-0000-0000-000000000007','corretor@example.com',now()),
 ('a1000000-0000-0000-0000-000000000008','unconfirmed@example.com',NULL),
 ('a1000000-0000-0000-0000-000000000009','pending@example.com',now()),
 ('a1000000-0000-0000-0000-000000000010','outsider@example.com',now());
INSERT INTO crm_private.user_profiles(id,auth_user_id,full_name,display_name,email,role,status)
SELECT ('b1000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,
 CASE WHEN n=9 THEN NULL ELSE ('a1000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid END,
 'Pessoa '||n,'Pessoa '||n,email,role,status FROM (VALUES
 (1,'admin@example.com','admin_sistema','ativo'),(2,'diretor@example.com','diretor_vendas','ativo'),
 (3,'gestor@example.com','gestor_incorporadora','ativo'),(4,'coordenador@example.com','coordenador_plantao','ativo'),
 (5,'inativo@example.com','admin_sistema','inativo'),(6,'bloqueado@example.com','admin_sistema','bloqueado'),
 (7,'corretor@example.com','corretor','ativo'),(8,'unconfirmed@example.com','admin_sistema','ativo'),
 (9,'pending@example.com','gerente_produto','ativo')) t(n,email,role,status);
INSERT INTO public.visits(id,customer_name,phone,visit_reason,created_at) VALUES
 ('c1000000-0000-0000-0000-000000000001','Cliente Confidencial','11998761234','Primeira visita','2048-01-23T10:00:00-03:00');

-- Private tables have RLS, deny direct access, and never store broker CPF.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='crm_private' AND table_name='user_profiles' AND column_name ILIKE '%cpf%') THEN RAISE EXCEPTION 'CPF de corretor armazenado'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname='crm_private'
   AND c.relname IN ('developers','user_profiles','audit_access_logs') AND NOT c.relrowsecurity) THEN RAISE EXCEPTION 'RLS ausente'; END IF;
 IF has_function_privilege('anon','public.corporate_me()','EXECUTE') OR
    has_function_privilege('authenticated','public.corporate_sensitive_action(uuid,text,uuid,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'RPC privilegiada exposta'; END IF;
END $$;
SET LOCAL ROLE anon;
SELECT pg_temp.expect_error('SELECT public.corporate_me()','permission denied');
SELECT pg_temp.expect_error('SELECT * FROM crm_private.developers','permission denied');
SELECT pg_temp.expect_error('SELECT * FROM crm_private.audit_access_logs','permission denied');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_error('SELECT public.corporate_me()','não autorizado');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000005',true);
SELECT pg_temp.expect_error('SELECT public.corporate_me()','inativo');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000006',true);
SELECT pg_temp.expect_error('SELECT public.corporate_me()','bloqueado');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000007',true);
SELECT pg_temp.expect_error('SELECT public.corporate_me()','não autorizado');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000008',true);
SELECT pg_temp.expect_error('SELECT public.corporate_me()','não autorizado');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000010',true);
SELECT pg_temp.expect_error('SELECT public.corporate_me()','não autorizado');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000009',true);
DO $$ BEGIN IF public.corporate_me()->>'auth_user_id'<>'a1000000-0000-0000-0000-000000000009' THEN RAISE EXCEPTION 'Perfil confirmado não foi vinculado'; END IF; END $$;
-- Gestor can edit the owner but sees customers only through a masked projection.
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000003',true);
SELECT set_config('request.headers','{"user-agent":"SQL security tests","x-forwarded-for":"192.0.2.1"}',true);
SELECT public.corporate_save_developer('{"legal_name":"Titular Ltda","trade_name":"Titular","cnpj":"12.345.678/0001-90",
 "state_registration":"123","municipal_registration":"456","postal_code":"01000-000","street":"Rua Teste","address_number":"10",
 "complement":"Sala 1","neighborhood":"Centro","city":"São Paulo","state":"sp","corporate_email":"CONTATO@example.com",
 "corporate_phone":"1130000000","legal_representative":"Representante Legal"}','Cadastro inicial autorizado');
DO $$ DECLARE d jsonb; clients jsonb; BEGIN
 d:=public.corporate_get_developer();
 IF d->>'cnpj'<>'12345678000190' OR d->>'status'<>'ativo' OR d->>'state'<>'SP' OR d->>'legal_representative'<>'Representante Legal' THEN RAISE EXCEPTION 'Dados da incorporadora perdidos'; END IF;
 clients:=public.corporate_customer_page();
 IF clients::text LIKE '%Cliente Confidencial%' OR clients::text LIKE '%11998761234%' OR clients->0->>'masked'<>'true' THEN RAISE EXCEPTION 'PII exposta ao gestor'; END IF;
END $$;
SELECT pg_temp.expect_error('SELECT public.corporate_list_profiles()','Somente Admin');
SELECT pg_temp.expect_error('SELECT public.corporate_audit_page()','restrita');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_profile('{"role":"admin_sistema"}','Escalada de acesso')$q$,'Somente Admin');
SELECT pg_temp.expect_error($q$SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000003','unmask_reveal','c1000000-0000-0000-0000-000000000001','Motivo válido')$q$,'permission denied');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000004',true);
SELECT public.corporate_get_developer();
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_developer('{}','Alteração inválida')$q$,'Sem permissão');
SELECT pg_temp.expect_error('SELECT public.corporate_customer_page()','Sem acesso');
-- Admin-only management, no role injection, verified Auth identity never accepted from a form.
SELECT set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_profile('{"full_name":"Recepção","display_name":"Recepção","email":"r@example.com","role":"recepcao"}','Cadastro inválido')$q$,'somente perfis corporativos');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_profile('{"id":"b1000000-0000-0000-0000-000000000001","full_name":"Admin","display_name":"Admin","email":"admin@example.com","role":"gestor_incorporadora"}','Remover administrador')$q$,'ao menos um administrador');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_profile('{"id":"b1000000-0000-0000-0000-000000000001","full_name":"Admin","display_name":"Admin","email":"changed@example.com","role":"admin_sistema"}','Alterar e-mail')$q$,'E-mail vinculado');
SELECT public.corporate_save_profile('{"full_name":"Nova Gestora","display_name":"Gestora","email":" NEW@example.com ","role":"gestor_incorporadora",
 "auth_user_id":"a1000000-0000-0000-0000-000000000001","phone":"11988887777","creci_uf":"sp","creci_number":"12345","creci_type":"F"}','Cadastro da nova gestora');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_profile('{"full_name":"Duplicado","display_name":"Duplicado","email":"new@example.com","role":"gestor_incorporadora"}','Cadastro duplicado')$q$,'duplicate key');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_developer('{"legal_name":"Titular","trade_name":"Titular","cnpj":"123"}','Correção de CNPJ')$q$,'check constraint');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_developer('{"cnpj":"12345678000190"}','Campos ausentes')$q$,'not-null constraint');
SELECT pg_temp.expect_error($q$SELECT public.corporate_save_developer('{}','')$q$,'motivo');
DO $$ DECLARE rows jsonb; BEGIN
 rows:=public.corporate_list_profiles();
 IF rows::text LIKE '%"role": "corretor"%' THEN RAISE EXCEPTION 'Cadastro corporativo incluiu corretor'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(rows) r WHERE r->>'email'='new@example.com' AND r->>'auth_user_id' IS NULL) THEN RAISE EXCEPTION 'Identidade forjada aceita'; END IF;
 IF jsonb_array_length(public.corporate_audit_page())=0 THEN RAISE EXCEPTION 'Auditoria vazia'; END IF;
END $$;
RESET ROLE;
-- Table owner cannot rewrite/delete/truncate the log through ordinary SQL either.
SELECT pg_temp.expect_error('UPDATE crm_private.audit_access_logs SET reason=''editado'' WHERE id IS NOT NULL','Auditoria imutável');
SELECT pg_temp.expect_error('DELETE FROM crm_private.audit_access_logs WHERE id IS NOT NULL','Auditoria imutável');
SELECT pg_temp.expect_error('TRUNCATE crm_private.audit_access_logs','Auditoria imutável');
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM crm_private.audit_access_logs WHERE user_id='a1000000-0000-0000-0000-000000000003'
  AND role='gestor_incorporadora' AND action='consulta_cliente_mascarado' AND record_id='c1000000-0000-0000-0000-000000000001'
  AND ip_address='192.0.2.1' AND user_agent='SQL security tests') THEN RAISE EXCEPTION 'Consulta sensível não auditada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM crm_private.audit_access_logs WHERE action='insert' AND target_table='developers' AND reason='Cadastro inicial autorizado') THEN RAISE EXCEPTION 'Alteração crítica não auditada'; END IF;
END $$;
SET LOCAL ROLE service_role;
SELECT pg_temp.expect_error($q$SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000003','unmask_reveal','c1000000-0000-0000-0000-000000000001','Motivo válido')$q$,'Perfil não autorizado');
SELECT pg_temp.expect_error($q$SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_reveal','c1000000-0000-0000-0000-000000000001',' ')$q$,'Motivo obrigatório');
SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_attempt','c1000000-0000-0000-0000-000000000001','Validar cadastro','192.0.2.2','Edge test');
SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_denied','c1000000-0000-0000-0000-000000000001','Validar cadastro','192.0.2.2','Edge test');
DO $$ DECLARE result jsonb; BEGIN
 result:=public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_reveal','c1000000-0000-0000-0000-000000000001','Validar cadastro','192.0.2.2','Edge test');
 IF result->>'customer_name'<>'Cliente Confidencial' OR result->>'phone'<>'11998761234' THEN RAISE EXCEPTION 'Revelação autorizada incorreta'; END IF;
 FOR i IN 1..4 LOOP PERFORM public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_attempt','c1000000-0000-0000-0000-000000000001','Validar cadastro'); END LOOP;
END $$;
SELECT pg_temp.expect_error($q$SELECT public.corporate_sensitive_action('a1000000-0000-0000-0000-000000000002','unmask_attempt','c1000000-0000-0000-0000-000000000001','Motivo válido')$q$,'Limite');
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM crm_private.audit_access_logs WHERE action='unmask_reveal' AND reason='Validar cadastro'
  AND user_id='a1000000-0000-0000-0000-000000000002' AND ip_address='192.0.2.2') THEN RAISE EXCEPTION 'Revelação não auditada'; END IF;
END $$;
ROLLBACK;
