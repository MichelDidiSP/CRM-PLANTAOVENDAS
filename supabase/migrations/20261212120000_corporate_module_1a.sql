-- Phase 2 / Module 1A. Private corporate data; no changes to shift engines or legacy APIs.
BEGIN;
CREATE TABLE crm_private.developers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  legal_name text NOT NULL CHECK (length(trim(legal_name)) BETWEEN 2 AND 200),
  trade_name text NOT NULL CHECK (length(trim(trade_name)) BETWEEN 2 AND 200),
  cnpj text NOT NULL UNIQUE CHECK (cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$'),
  state_registration text, municipal_registration text,
  postal_code text, street text, address_number text, complement text,
  neighborhood text, city text, state text CHECK (state IS NULL OR state ~ '^[A-Z]{2}$'),
  country text NOT NULL DEFAULT 'Brasil', corporate_email text, corporate_phone text,
  legal_representative text,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo','bloqueado')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE crm_private.user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 200),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  phone text, creci_uf text CHECK (creci_uf IS NULL OR creci_uf ~ '^[A-Z]{2}$'),
  creci_number text, creci_type text CHECK (creci_type IS NULL OR creci_type IN ('F','J')),
  role text NOT NULL CHECK (role IN ('admin_sistema','diretor_vendas','gestor_incorporadora',
    'gerente_produto','coordenador_plantao','gerente_parcerias','gerente_equipe','diretor_imobiliaria',
    'recepcao','corretor','correspondente_bancario')),
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo','bloqueado')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
-- No FK/cascade to mutable users: the historical identity must survive deactivation.
CREATE TABLE crm_private.audit_access_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid, role text NOT NULL, action text NOT NULL,
  target_table text NOT NULL, record_id text, reason text,
  ip_address inet, user_agent text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX corporate_audit_created ON crm_private.audit_access_logs (created_at DESC, id DESC);
CREATE INDEX corporate_audit_actor ON crm_private.audit_access_logs (user_id, action, created_at DESC);
ALTER TABLE crm_private.developers ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_private.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_private.audit_access_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON crm_private.developers, crm_private.user_profiles, crm_private.audit_access_logs FROM PUBLIC, anon, authenticated;

CREATE FUNCTION crm_private.reject_audit_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN RAISE EXCEPTION 'Auditoria imutável: alteração ou exclusão não permitida.' USING ERRCODE = '42501'; END;
$$;
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON crm_private.audit_access_logs
FOR EACH ROW EXECUTE FUNCTION crm_private.reject_audit_mutation();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON crm_private.audit_access_logs
FOR EACH STATEMENT EXECUTE FUNCTION crm_private.reject_audit_mutation();

CREATE FUNCTION crm_private.is_corporate(p_role text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
 SELECT coalesce(p_role = ANY(ARRAY['admin_sistema','diretor_vendas','gestor_incorporadora','gerente_produto','coordenador_plantao']), false)
$$;

-- Actor identity is derived from verified auth.uid(), never from form fields.
-- Pending profiles bind only to an Auth identity with a verified matching email.
CREATE FUNCTION crm_private.corporate_actor(p_user uuid) RETURNS crm_private.user_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; verified_email text;
BEGIN
 SELECT lower(u.email) INTO verified_email FROM auth.users u WHERE u.id = p_user AND u.email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL THEN RAISE EXCEPTION 'Acesso corporativo não autorizado.' USING ERRCODE = '42501'; END IF;
 SELECT * INTO p FROM crm_private.user_profiles WHERE auth_user_id = p_user;
 IF NOT FOUND THEN
   UPDATE crm_private.user_profiles SET auth_user_id = p_user, updated_at = now()
   WHERE auth_user_id IS NULL AND email = verified_email AND status = 'ativo'
     AND crm_private.is_corporate(role) RETURNING * INTO p;
   IF FOUND THEN
     INSERT INTO crm_private.audit_access_logs(user_id,role,action,target_table,record_id,reason)
     VALUES(p_user,p.role,'identidade_vinculada','user_profiles',p.id::text,'E-mail confirmado pelo Supabase Auth');
   END IF;
 END IF;
 IF p.id IS NULL OR p.status <> 'ativo' OR p.email <> verified_email OR NOT crm_private.is_corporate(p.role) THEN
   RAISE EXCEPTION 'Perfil corporativo inativo, bloqueado ou não autorizado.' USING ERRCODE = '42501';
 END IF;
 RETURN p;
END;
$$;
CREATE FUNCTION crm_private.corporate_log(p_actor crm_private.user_profiles, p_action text,
 p_table text, p_id text DEFAULT NULL, p_reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE h jsonb; ip inet;
BEGIN
 h := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 BEGIN ip := nullif(split_part(h->>'x-forwarded-for',',',1),'')::inet; EXCEPTION WHEN invalid_text_representation THEN ip := NULL; END;
 INSERT INTO crm_private.audit_access_logs(user_id,role,action,target_table,record_id,reason,ip_address,user_agent)
 VALUES(p_actor.auth_user_id,p_actor.role,p_action,p_table,p_id,left(p_reason,1000),ip,left(h->>'user-agent',500));
END;
$$;
-- Critical mutations are audited by database trigger, including privileged maintenance.
CREATE FUNCTION crm_private.audit_corporate_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE actor crm_private.user_profiles; actor_id uuid := auth.uid(); changed_id uuid;
BEGIN
 SELECT * INTO actor FROM crm_private.user_profiles WHERE auth_user_id = actor_id;
 IF TG_TABLE_NAME='user_profiles' AND TG_OP IN ('UPDATE','DELETE') THEN
   IF OLD.auth_user_id=actor_id THEN actor.role := OLD.role; END IF;
 END IF;
 actor.auth_user_id := actor_id; actor.role := coalesce(actor.role,'administracao_banco');
 changed_id := CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END;
 PERFORM crm_private.corporate_log(actor,lower(TG_OP),TG_TABLE_NAME,changed_id::text,
   coalesce(nullif(current_setting('crm.corporate_reason',true),''),'Manutenção administrativa no banco'));
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER developers_audit AFTER INSERT OR UPDATE OR DELETE ON crm_private.developers FOR EACH ROW EXECUTE FUNCTION crm_private.audit_corporate_change();
CREATE TRIGGER profiles_audit AFTER INSERT OR UPDATE OR DELETE ON crm_private.user_profiles FOR EACH ROW EXECUTE FUNCTION crm_private.audit_corporate_change();

CREATE FUNCTION public.corporate_me() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 PERFORM crm_private.corporate_log(p,'consulta_perfil_proprio','user_profiles',p.id::text);
 RETURN to_jsonb(p);
END;
$$;
CREATE FUNCTION public.corporate_get_developer() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; result jsonb;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 SELECT to_jsonb(d) INTO result FROM crm_private.developers d;
 PERFORM crm_private.corporate_log(p,'consulta_incorporadora','developers',result->>'id');
 RETURN result;
END;
$$;
CREATE FUNCTION public.corporate_save_developer(p_data jsonb, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; d crm_private.developers; result crm_private.developers;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 IF p.role NOT IN ('admin_sistema','diretor_vendas','gestor_incorporadora') THEN RAISE EXCEPTION 'Sem permissão para editar a incorporadora.' USING ERRCODE = '42501'; END IF;
 IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Informe o motivo da alteração (5 a 1000 caracteres).'; END IF;
 d := jsonb_populate_record(NULL::crm_private.developers,p_data);
 PERFORM set_config('crm.corporate_reason',trim(p_reason),true);
 INSERT INTO crm_private.developers(legal_name,trade_name,cnpj,state_registration,municipal_registration,
 postal_code,street,address_number,complement,neighborhood,city,state,country,corporate_email,corporate_phone,legal_representative,status)
 VALUES(trim(d.legal_name),trim(d.trade_name),regexp_replace(upper(d.cnpj),'[^A-Z0-9]','','g'),d.state_registration,d.municipal_registration,
 d.postal_code,d.street,d.address_number,d.complement,d.neighborhood,d.city,nullif(upper(d.state),''),coalesce(nullif(d.country,''),'Brasil'),
 nullif(lower(trim(d.corporate_email)),''),d.corporate_phone,d.legal_representative,coalesce(d.status,'ativo'))
 ON CONFLICT(singleton) DO UPDATE SET legal_name=excluded.legal_name,trade_name=excluded.trade_name,cnpj=excluded.cnpj,
 state_registration=excluded.state_registration,municipal_registration=excluded.municipal_registration,postal_code=excluded.postal_code,
 street=excluded.street,address_number=excluded.address_number,complement=excluded.complement,neighborhood=excluded.neighborhood,
 city=excluded.city,state=excluded.state,country=excluded.country,corporate_email=excluded.corporate_email,
 corporate_phone=excluded.corporate_phone,legal_representative=excluded.legal_representative,status=excluded.status,updated_at=now()
 WHERE crm_private.developers.id IS NOT NULL RETURNING * INTO result;
 RETURN to_jsonb(result);
END;
$$;
CREATE FUNCTION public.corporate_list_profiles() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; result jsonb;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 IF p.role <> 'admin_sistema' THEN RAISE EXCEPTION 'Somente Admin Sistema gerencia usuários.' USING ERRCODE = '42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(u) ORDER BY u.full_name,u.id),'[]') INTO result
 FROM crm_private.user_profiles u WHERE crm_private.is_corporate(u.role);
 PERFORM crm_private.corporate_log(p,'consulta_usuarios','user_profiles'); RETURN result;
END;
$$;
CREATE FUNCTION public.corporate_save_profile(p_data jsonb, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; u crm_private.user_profiles; old_user crm_private.user_profiles; result crm_private.user_profiles; linked uuid;
BEGIN
 -- Serialize administrative changes, protecting the last administrator against concurrent demotions.
 PERFORM pg_advisory_xact_lock(12121,1);
 p := crm_private.corporate_actor(auth.uid());
 IF p.role <> 'admin_sistema' THEN RAISE EXCEPTION 'Somente Admin Sistema gerencia usuários.' USING ERRCODE = '42501'; END IF;
 IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Informe o motivo da alteração (5 a 1000 caracteres).'; END IF;
 u := jsonb_populate_record(NULL::crm_private.user_profiles,p_data);
 IF NOT crm_private.is_corporate(u.role) THEN RAISE EXCEPTION 'Este cadastro aceita somente perfis corporativos. Recepção permanece no Plantão.'; END IF;
 IF u.id IS NOT NULL THEN
   SELECT * INTO old_user FROM crm_private.user_profiles WHERE id = u.id FOR UPDATE;
   IF NOT FOUND OR NOT crm_private.is_corporate(old_user.role) THEN RAISE EXCEPTION 'Perfil corporativo não encontrado.'; END IF;
   IF old_user.auth_user_id IS NOT NULL AND lower(trim(u.email)) <> old_user.email THEN RAISE EXCEPTION 'E-mail vinculado ao Auth não pode ser alterado neste cadastro.'; END IF;
   IF old_user.role = 'admin_sistema' AND old_user.status = 'ativo' AND
     (u.role <> 'admin_sistema' OR coalesce(u.status,'ativo') <> 'ativo') AND NOT EXISTS (
       SELECT 1 FROM crm_private.user_profiles other JOIN auth.users identity ON identity.id=other.auth_user_id
       WHERE other.id <> u.id AND other.role='admin_sistema' AND other.status='ativo'
         AND identity.email_confirmed_at IS NOT NULL AND lower(identity.email)=other.email
     ) THEN RAISE EXCEPTION 'Mantenha ao menos um administrador ativo com acesso confirmado.'; END IF;
 END IF;
 SELECT id INTO linked FROM auth.users WHERE lower(email)=lower(trim(u.email)) AND email_confirmed_at IS NOT NULL;
 PERFORM set_config('crm.corporate_reason',trim(p_reason),true);
 INSERT INTO crm_private.user_profiles(id,auth_user_id,full_name,display_name,email,phone,role,status,creci_uf,creci_number,creci_type)
 VALUES(coalesce(u.id,gen_random_uuid()),coalesce(old_user.auth_user_id,linked),trim(u.full_name),trim(u.display_name),lower(trim(u.email)),u.phone,u.role,
 coalesce(u.status,'ativo'),nullif(upper(u.creci_uf),''),nullif(u.creci_number,''),nullif(u.creci_type,''))
 ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name,display_name=excluded.display_name,email=excluded.email,phone=excluded.phone,
 role=excluded.role,status=excluded.status,creci_uf=excluded.creci_uf,creci_number=excluded.creci_number,creci_type=excluded.creci_type,updated_at=now()
 WHERE crm_private.user_profiles.id=u.id RETURNING * INTO result;
 RETURN to_jsonb(result);
END;
$$;
CREATE FUNCTION public.corporate_audit_page(p_before bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; result jsonb;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 IF p.role NOT IN ('admin_sistema','diretor_vendas') THEN RAISE EXCEPTION 'Consulta de auditoria restrita à administração e diretoria.' USING ERRCODE='42501'; END IF;
 PERFORM crm_private.corporate_log(p,'consulta_auditoria','audit_access_logs');
 SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id DESC),'[]') INTO result FROM (
 SELECT * FROM crm_private.audit_access_logs WHERE p_before IS NULL OR id < p_before ORDER BY id DESC LIMIT 50) a;
 RETURN result;
END;
$$;
-- Mask at the SQL projection: raw PII never reaches the corporate browser on these reads.
CREATE FUNCTION public.corporate_customer_page(p_before timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; result jsonb; row record;
BEGIN
 p := crm_private.corporate_actor(auth.uid());
 IF p.role NOT IN ('admin_sistema','diretor_vendas','gestor_incorporadora') THEN RAISE EXCEPTION 'Sem acesso aos dados de clientes.' USING ERRCODE='42501'; END IF;
 result := '[]';
 FOR row IN SELECT v.id,v.created_at FROM public.visits v
 WHERE p_before IS NULL OR (v.created_at,v.id) < (p_before,coalesce(p_before_id,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
 ORDER BY v.created_at DESC,v.id DESC LIMIT 25 LOOP
   result := result || jsonb_build_array(jsonb_build_object('id',row.id,'created_at',row.created_at,
     'customer_name','Cliente protegido','phone','(**) *****-****','masked',true));
   PERFORM crm_private.corporate_log(p,'consulta_cliente_mascarado','visits',row.id::text);
 END LOOP;
 RETURN result;
END;
$$;

-- Service-only bridge. Only the Edge Function can call reveal after checking the password
-- against Supabase Auth. A client-side boolean, actor id or refreshed JWT is never proof.
CREATE FUNCTION public.corporate_sensitive_action(p_actor uuid,p_operation text,p_record uuid,p_reason text,
 p_ip text DEFAULT NULL,p_agent text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE p crm_private.user_profiles; result jsonb; ip inet; target crm_private.user_profiles;
BEGIN
 p := crm_private.corporate_actor(p_actor);
 IF p_operation IN ('unmask_attempt','unmask_denied','unmask_reveal') THEN
   IF p.role NOT IN ('admin_sistema','diretor_vendas') THEN RAISE EXCEPTION 'Perfil não autorizado a desmascarar.' USING ERRCODE='42501'; END IF;
   IF length(trim(coalesce(p_reason,''))) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Motivo obrigatório (5 a 1000 caracteres).'; END IF;
   IF p_operation='unmask_attempt' THEN
     PERFORM pg_advisory_xact_lock(hashtext(p_actor::text),12122);
     IF (SELECT count(*) FROM crm_private.audit_access_logs WHERE user_id=p_actor AND action='unmask_attempt'
       AND created_at > now()-interval '15 minutes') >= 5 THEN RAISE EXCEPTION 'Limite de confirmações atingido. Aguarde 15 minutos.'; END IF;
   END IF;
   IF p_operation='unmask_reveal' THEN
     SELECT jsonb_build_object('id',v.id,'customer_name',v.customer_name,'phone',v.phone,'masked',false)
       INTO result FROM public.visits v WHERE v.id=p_record;
     IF result IS NULL THEN RAISE EXCEPTION 'Cliente não encontrado.'; END IF;
   ELSE result := jsonb_build_object('email',p.email); END IF;
 ELSIF p_operation IN ('invite_attempt','invite_sent','invite_failed') THEN
   IF p.role <> 'admin_sistema' THEN RAISE EXCEPTION 'Somente Admin Sistema convida usuários.' USING ERRCODE='42501'; END IF;
   SELECT * INTO target FROM crm_private.user_profiles WHERE id=p_record AND status='ativo' AND crm_private.is_corporate(role);
   IF NOT FOUND THEN RAISE EXCEPTION 'Perfil corporativo ativo não encontrado.'; END IF;
   IF p_operation='invite_attempt' THEN
     IF target.auth_user_id IS NOT NULL THEN RAISE EXCEPTION 'Usuário já possui acesso vinculado.'; END IF;
     PERFORM pg_advisory_xact_lock(hashtext(p_record::text),12123);
     IF EXISTS(SELECT 1 FROM crm_private.audit_access_logs WHERE record_id=p_record::text AND action='invite_attempt'
       AND created_at > now()-interval '1 minute') THEN RAISE EXCEPTION 'Aguarde um minuto para reenviar o convite.'; END IF;
   END IF;
   result := jsonb_build_object('email',target.email);
 ELSE RAISE EXCEPTION 'Operação inválida.'; END IF;
 BEGIN ip := nullif(p_ip,'')::inet; EXCEPTION WHEN invalid_text_representation THEN ip := NULL; END;
 INSERT INTO crm_private.audit_access_logs(user_id,role,action,target_table,record_id,reason,ip_address,user_agent)
 VALUES(p.auth_user_id,p.role,p_operation,CASE WHEN p_operation LIKE 'invite_%' THEN 'user_profiles' ELSE 'visits' END,
 p_record::text,left(trim(p_reason),1000),ip,left(p_agent,500));
 RETURN result;
END;
$$;

-- Explicit privileges: no direct private-table reads, no public EXECUTE defaults.
REVOKE ALL ON FUNCTION crm_private.reject_audit_mutation(),crm_private.is_corporate(text),
 crm_private.corporate_actor(uuid),crm_private.corporate_log(crm_private.user_profiles,text,text,text,text),
 crm_private.audit_corporate_change() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.corporate_me(),public.corporate_get_developer(),public.corporate_save_developer(jsonb,text),
 public.corporate_list_profiles(),public.corporate_save_profile(jsonb,text),public.corporate_audit_page(bigint),
 public.corporate_customer_page(timestamptz,uuid),public.corporate_sensitive_action(uuid,text,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.corporate_me(),public.corporate_get_developer(),public.corporate_save_developer(jsonb,text),
 public.corporate_list_profiles(),public.corporate_save_profile(jsonb,text),public.corporate_audit_page(bigint),
 public.corporate_customer_page(timestamptz,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.corporate_sensitive_action(uuid,text,uuid,text,text,text) TO service_role;
COMMIT;
