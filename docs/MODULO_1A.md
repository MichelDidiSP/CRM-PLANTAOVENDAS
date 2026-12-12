# Fase 2 — Módulo 1A: Incorporadora, Perfis e Auditoria

Implementação do [Fluxo 1A](FLUXOGRAMAS_FASE2.md). A área corporativa fica em **`/corporativo`**, acessível pelo link **Área Corporativa** no Plantão. As telas, a autenticação e o cliente Supabase são separados dos motores e do relógio do Plantão.

## Escopo e permissões

Uma incorporadora titular por instalação, identificada por Razão Social, Nome Fantasia e CNPJ obrigatório e único. O cadastro inclui inscrições, endereço completo, contatos, representante legal e status. O CNPJ é normalizado para letras maiúsculas e números, com validação de formato de 14 caracteres (12 alfanuméricos e 2 dígitos); não há consulta à Receita nem validação de situação cadastral.

| Perfil ativo | Incorporadora | Usuários corporativos | Clientes nesta área | Auditoria |
| --- | --- | --- | --- | --- |
| Admin Sistema | Consultar/editar | Cadastrar/editar/bloquear/convidar | Mascarados; pode revelar com senha e motivo | Consultar |
| Diretor de Vendas | Consultar/editar | Sem acesso | Mascarados; pode revelar com senha e motivo | Consultar |
| Gestor da Incorporadora | Consultar/editar | Sem acesso | Somente mascarados | Sem acesso ao log completo |
| Gerente de Produto | Consultar | Sem acesso | Sem acesso | Sem acesso |
| Coordenador de Plantão | Consultar | Sem acesso | Sem acesso | Sem acesso |

A matriz acima é aplicada pelas RPCs no PostgreSQL, em cada operação, além da apresentação das telas. Somente perfis ativos com e-mail confirmado no Supabase Auth entram. Perfis bloqueados/inativos perdem acesso nas próximas requisições, mesmo com JWT ainda válido. Alterações exigem motivo. O último administrador ativo com identidade vinculada não pode ser desativado/rebaixado pela aplicação; as alterações de perfis são serializadas no banco.

`user_profiles` suporta também Gerente de Parcerias, Gerente de Equipe, Diretor de Imobiliária, Recepção, Corretor e Correspondente Bancário, mas o cadastro desta etapa aceita exclusivamente os cinco perfis corporativos. A gestão rápida da Recepção continua no Plantão. CPF de corretor não existe neste modelo; CRECI/UF/número/tipo são opcionais.

## Autenticação e fluxo de dados

1. O usuário entra com e-mail/senha no Supabase Auth. O navegador guarda a sessão **somente em memória**, sem `localStorage`/`sessionStorage`. Recarregar a página exige novo login. O cliente corporativo não usa o fallback de banco simulado do Plantão.
2. As RPCs identificam o usuário por `auth.uid()`. Atribuições de perfil não vêm de `user_metadata` nem do formulário. Um cadastro pendente só é vinculado a uma identidade Auth com **o mesmo e-mail confirmado**. Não existe cadastro público que conceda o primeiro administrador.
3. A consulta protegida retorna projeção mascarada de `visits`: identificador, data, nome substituído por “Cliente protegido” e telefone mascarado. O nome e telefone reais não são enviados nessa resposta, nem para Admin/Diretor. Cada registro consultado gera evento de acesso.
4. Admin/Diretor informa a própria senha e motivo (5 a 1000 caracteres) para um registro específico. O navegador chama a Edge Function `corporate-access` com seu JWT.
5. A função valida o JWT em `GET /auth/v1/user`, consulta o perfil ativo, registra a tentativa e verifica a senha novamente no Supabase Auth usando **o e-mail da identidade autenticada**. Confirma que o resultado é da mesma identidade. Um booleano de confirmação ou JWT renovado não substitui essa verificação.
6. Após a senha válida, somente a função no servidor pode chamar a RPC `corporate_sensitive_action` com `service_role`. O banco verifica novamente o perfil, grava a auditoria e devolve os campos daquele cliente. Se a auditoria falhar, a resposta não revela dados. Senhas e tokens não são registrados nos logs da aplicação.
7. A sessão descartável usada na confirmação de senha é encerrada com `scope=local`. A sessão principal não é encerrada. A visualização é ocultada após 60 segundos, ao mudar de tela, ao ocultar a aba ou ao sair. Há limite de cinco tentativas por usuário em 15 minutos no banco.

A chave `service_role` existe somente no ambiente da Edge Function, nunca em variável `VITE_*` ou no bundle. Os identificadores de ator, e-mail do convite e destino do convite são determinados no servidor. A origem permitida é configurada por `CORPORATE_APP_ORIGIN`.

## Auditoria e limites de segurança

As três tabelas ficam em `crm_private`, com RLS e sem acesso direto para `anon`/`authenticated`. As funções têm `search_path` fixo e permissões explícitas. O log é append-only: triggers rejeitam `UPDATE`, `DELETE` e `TRUNCATE`, inclusive em comandos normais executados pelo dono da tabela. Não há vínculo com exclusão em cascata de usuários no log. Isso não impede um superusuário de alterar o próprio esquema/desabilitar triggers; a administração do banco exige controle separado.

O log registra usuário, perfil, ação, tabela, registro, motivo, data/hora e, quando fornecidos pelo gateway, IP e agente do navegador. IP/agente são metadados de contexto e **não são usados para autorizar acesso**. Ações de consulta, inserção, atualização, exclusão administrativa, vinculação, convite e desmascaramento ficam registradas; as tentativas de senha incorreta também são registradas. O log não guarda cópia da PII revelada, senha, JWT ou chave de serviço. Não inclua PII no motivo digitado.

**Limite da etapa:** as políticas e RPCs anônimas do Plantão anterior continuam intactas. `public.visits` e alguns relatórios/rotinas legados ainda permitem acesso anônimo a dados pessoais. Portanto, a máscara é uma garantia das **novas APIs corporativas**, não uma proteção global de todo o CRM contra acesso pelas APIs antigas. Antes de usar dados pessoais reais em produção, a etapa de autenticação do Plantão deverá substituir esses acessos compartilhados e aplicar autorização/auditoria também aos endpoints legados. Desativar essas rotas nesta entrega alteraria os fluxos operacionais que foram explicitamente preservados.

## Implantação

Esta entrega prepara os arquivos; não aplica alterações ao banco de produção nem envia convites automaticamente.

1. Aplicar somente a nova migração **`supabase/migrations/20261212120000_corporate_module_1a.sql`**, após as migrações anteriores já aplicadas. Não reaplicar os rascunhos históricos duplicados por Bolt. No Supabase, `auth.users`, `anon`, `authenticated` e `service_role` já existem; o CI usa equivalentes de teste.
2. Criar/confirmar o primeiro usuário administrativo no painel **Authentication > Users** do Supabase. Desativar cadastro público se não houver outro módulo que o exija. Configurar política de senha e serviço de e-mail para os convites. O usuário inicial deve possuir senha e e-mail confirmado.
3. Executar, como administrador do banco, o bootstrap abaixo, substituindo o e-mail e os nomes pelos valores reais. Nenhuma senha é inserida em SQL. O comando não promove automaticamente um perfil preexistente.

```sql
DO $$
DECLARE admin_id uuid;
BEGIN
  SELECT id INTO admin_id FROM auth.users
  WHERE lower(email) = 'administrador@empresa.com.br'
    AND email_confirmed_at IS NOT NULL;
  IF admin_id IS NULL THEN
    RAISE EXCEPTION 'Crie e confirme o usuário no Supabase Auth antes do bootstrap.';
  END IF;
  INSERT INTO crm_private.user_profiles
    (auth_user_id, full_name, display_name, email, role, status)
  VALUES
    (admin_id, 'Nome do Administrador', 'Administrador',
     'administrador@empresa.com.br', 'admin_sistema', 'ativo');
END;
$$;
```

4. Definir `CORPORATE_APP_ORIGIN` nos secrets das Edge Functions para a origem HTTPS da aplicação, sem caminho (exemplo: `https://crm.empresa.com.br`). `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são variáveis do ambiente Supabase. Nunca publicar a chave de serviço no frontend.
5. Publicar `supabase functions deploy corporate-access`. O `supabase/config.toml` desliga a verificação legada do gateway apenas para essa função; **o handler sempre valida o JWT diretamente no Supabase Auth**, inclusive em projetos com chaves assimétricas.
6. Adicionar `https://crm.empresa.com.br/corporativo` à lista de Redirect URLs do Auth. Publicar o frontend com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O host deve servir `index.html` também em `/corporativo` (fallback de SPA).
7. Entrar em `/corporativo`, cadastrar a incorporadora, cadastrar os perfis e clicar em **Enviar convite** para usuários novos. O e-mail leva à tela de definição de senha. Contas já existentes/confirmadas com o mesmo e-mail são vinculadas ao salvar o perfil; seu gerenciamento de senha continua no Auth. O e-mail de perfil já vinculado não pode ser alterado nesta tela.
8. Validar com contas Admin, Diretor e Gestor: edição permitida, máscara, negativa de senha errada, revelação com motivo e registro na trilha. Não enviar dados reais para homologação enquanto a exposição legada descrita acima permanecer.

## Validação

- `npm test`: testes originais preservados e novos testes de permissões, telas e handler da Edge Function.
- `npm run typecheck` e `npm run build`.
- `deno check supabase/functions/corporate-access/index.ts` no CI.
- `supabase/tests/corporate_module_1a.sql` no PostgreSQL com `pg-safeupdate` real: RBAC, vinculação, unicidade, último administrador, máscara, privilégios, auditoria imutável, limite de tentativas e revelação pelo canal de serviço.
- O CI ignora os rascunhos duplicados e a segunda exportação Bolt de `2026112119*`, cujo conteúdo já foi aplicado pelas migrações anteriores. Os arquivos históricos permanecem intactos.
- As verificações anteriores de Chromium e PostgreSQL continuam no mesmo workflow. Nenhum teste anterior ou motor congelado foi alterado.

Referências de implementação: [getUser](https://supabase.com/docs/reference/javascript/auth-getuser), [signInWithPassword](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [inviteUserByEmail](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail).
