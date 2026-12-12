/** Server-only handler. Never import into the browser bundle. */
export type EdgeConfig = { url: string; anonKey: string; serviceKey: string; appOrigin: string };
export function corporateAccess(config: EdgeConfig, fetcher: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' });
    const origin = request.headers.get('origin');
    const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
    if (!config.url || !config.anonKey || !config.serviceKey || !config.appOrigin) return respond(503, { error: 'Serviço corporativo não configurado.' });
    if (origin && origin !== config.appOrigin) return respond(403, { error: 'Origem não autorizada.' });
    headers.set('Access-Control-Allow-Origin', config.appOrigin);
    headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type');
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return respond(405, { error: 'Método não permitido.' });
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return respond(401, { error: 'Entre na área corporativa.' });
    const call = async (path: string, key: string, bearer: string, body?: unknown) => {
      const res = await fetcher(`${config.url}${path}`, { method: body === undefined ? 'GET' : 'POST',
        headers: { apikey: key, Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, data };
    };
    try {
      const raw = await request.text();
      if (raw.length > 6000) return respond(413, { error: 'Solicitação excede o limite.' });
      let body: { action?: string; record_id?: string; password?: string; reason?: string };
      try { body = JSON.parse(raw); } catch { return respond(400, { error: 'Solicitação inválida.' }); }
      if (!body || typeof body !== 'object' || !['unmask', 'invite'].includes(body.action ?? '') ||
        typeof body.record_id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.record_id)) {
        return respond(400, { error: 'Operação ou registro inválido.' });
      }
      const identity = await call('/auth/v1/user', config.anonKey, token);
      if (!identity.ok || !identity.data?.id || !identity.data?.email_confirmed_at) return respond(401, { error: 'Sessão inválida ou e-mail não confirmado.' });
      const profile = await call('/rest/v1/rpc/corporate_me', config.anonKey, token, {});
      if (!profile.ok || profile.data?.status !== 'ativo') return respond(403, { error: 'Perfil corporativo não autorizado.' });
      const role = profile.data.role;
      if (body.action === 'unmask' ? !['admin_sistema', 'diretor_vendas'].includes(role) : role !== 'admin_sistema') {
        return respond(403, { error: 'Seu perfil não permite esta operação.' });
      }
      const reason = body.action === 'invite' ? 'Convite de acesso ao módulo corporativo' : body.reason?.trim();
      if (typeof reason !== 'string' || reason.length < 5 || reason.length > 1000 ||
        (body.action === 'unmask' && (typeof body.password !== 'string' || !body.password || body.password.length > 1024))) {
        return respond(400, { error: 'Informe sua senha e um motivo de 5 a 1000 caracteres.' });
      }
      const audit = (operation: string) => call('/rest/v1/rpc/corporate_sensitive_action', config.serviceKey, config.serviceKey, {
        p_actor: identity.data.id, p_operation: operation, p_record: body.record_id, p_reason: reason,
        p_ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
        p_agent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
      });
      const permission = await audit(`${body.action}_attempt`);
      if (!permission.ok) return respond(403, { error: 'Operação indisponível. Confira o cadastro e aguarde antes de tentar novamente.' });
      if (body.action === 'invite') {
        // Email and redirect are server-derived, never arbitrary client destinations.
        const invite = await call(`/auth/v1/invite?redirect_to=${encodeURIComponent(`${config.appOrigin}/corporativo`)}`,
          config.serviceKey, config.serviceKey, { email: permission.data.email });
        const logged = await audit(invite.ok ? 'invite_sent' : 'invite_failed');
        if (!logged.ok || !invite.ok) return respond(502, { error: 'Convite não confirmado. Verifique o provedor de e-mail e se a conta já existe no Auth.' });
        return respond(200, { sent: true });
      }
      const verification = await call('/auth/v1/token?grant_type=password', config.anonKey, config.anonKey,
        { email: identity.data.email, password: body.password });
      body.password = undefined;
      const verified = verification.ok && verification.data?.user?.id === identity.data.id;
      // Revoke only the disposable password-check session, never the user's main session.
      if (verification.data?.access_token) {
        await fetcher(`${config.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: {
          apikey: config.anonKey, Authorization: `Bearer ${verification.data.access_token}`,
        } }).catch(() => undefined);
      }
      if (!verified) {
        await audit('unmask_denied');
        return respond(403, { error: 'Não foi possível confirmar sua senha.' });
      }
      // Rechecks active role in SQL after password confirmation; revocation wins races.
      const revealed = await audit('unmask_reveal');
      if (!revealed.ok) return respond(403, { error: 'Não foi possível autorizar esta visualização.' });
      return respond(200, revealed.data);
    } catch {
      // Never serialize upstream errors, tokens, passwords or request bodies.
      return respond(503, { error: 'Serviço indisponível. Os dados permanecem protegidos.' });
    }
  };
}
