"""Corporate browser smoke test using explicit fake HTTP responses, never production data.
Run Vite with VITE_SUPABASE_URL=https://corporate.example and a nonsecret test anon key.
"""
import base64
import json
import sys
import time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

out = Path('test-results')
out.mkdir(exist_ok=True)
actor = 'a1000000-0000-0000-0000-000000000001'
customer_id = 'c1000000-0000-0000-0000-000000000001'

def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

def exercise(browser, base, role, width):
    page = browser.new_page(viewport={'width': width, 'height': 900})
    user = {'id': actor, 'email': 'admin@example.com', 'email_confirmed_at': '2026-12-12T12:00:00Z',
            'aud': 'authenticated', 'app_metadata': {'provider': 'email'}, 'user_metadata': {}}
    profile = {'id': actor, 'auth_user_id': actor, 'full_name': 'Usuário de Homologação', 'display_name': 'Homologação',
               'email': user['email'], 'role': role, 'status': 'ativo'}
    developer = {'legal_name': 'Incorporadora Exemplo Ltda', 'trade_name': 'Incorporadora Exemplo',
                 'cnpj': '12345678000190', 'status': 'ativo', 'city': 'São Paulo', 'state': 'SP'}
    saved = []
    def handle(route):
        request = route.request
        path = urlparse(request.url).path
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
        if request.method == 'OPTIONS':
            route.fulfill(status=204, headers=headers)
            return
        data = request.post_data_json if request.post_data else {}
        result = None
        if path == '/auth/v1/token':
            assert data['email'] == user['email']
            token = '.'.join([encode({'alg': 'HS256'}), encode({'sub': actor, 'exp': int(time.time())+3600, 'role': 'authenticated'}), 'fixture'])
            result = {'access_token': token, 'refresh_token': 'fixture', 'expires_in': 3600, 'token_type': 'bearer', 'user': user}
        elif path == '/auth/v1/logout':
            result = {}
        elif path.endswith('/corporate_me'):
            result = profile
        elif path.endswith('/corporate_get_developer'):
            result = developer
        elif path.endswith('/corporate_save_developer'):
            assert data['p_reason'] == 'Conferência cadastral'
            saved.append(data)
            result = data['p_data']
        elif path.endswith('/corporate_list_profiles'):
            result = [profile]
        elif path.endswith('/corporate_customer_page'):
            result = [{'id': customer_id, 'created_at': '2026-12-12T12:00:00Z', 'customer_name': 'Cliente protegido', 'phone': '(**) *****-****', 'masked': True}]
        elif path.endswith('/corporate_audit_page'):
            result = [{'id': 1, 'user_id': actor, 'role': role, 'action': 'unmask_reveal', 'target_table': 'visits',
                       'record_id': customer_id, 'reason': 'Conferência cadastral', 'created_at': '2026-12-12T12:00:00Z'}]
        elif path.endswith('/corporate-access'):
            assert role == 'admin_sistema' and data['action'] == 'unmask'
            assert data['password'] == 'senha-de-teste' and data['reason'] == 'Conferência cadastral'
            result = {'id': customer_id, 'customer_name': 'Cliente Fictício', 'phone': '11900000000', 'masked': False}
        else:
            raise AssertionError(f'Unexpected request: {path}')
        route.fulfill(status=200, content_type='application/json', body=json.dumps(result), headers=headers)
    page.route('https://corporate.example/**', handle)
    try:
        page.goto(base+'/corporativo')
        page.get_by_label('E-mail', exact=True).fill(user['email'])
        page.get_by_label('Senha', exact=True).fill('senha-de-teste')
        page.get_by_role('button', name='Entrar', exact=True).click()
        expect(page.get_by_role('heading', name='Cadastro da Incorporadora Titular')).to_be_visible()
        expect(page.get_by_label('Razão Social *', exact=True)).to_have_value(developer['legal_name'])
        page.get_by_label('Motivo da alteração *', exact=True).fill('Conferência cadastral')
        page.get_by_role('button', name='Salvar incorporadora').click()
        expect(page.get_by_role('status')).to_contain_text('salvo e auditado')
        assert len(saved) == 1
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(out / f'corporate-{role}-{width}.png'), full_page=True)
        if role == 'admin_sistema':
            page.get_by_role('button', name='Usuários Corporativos', exact=True).click()
            expect(page.locator('select[name=role] option')).to_have_count(5)
        page.get_by_role('button', name='Consulta Protegida', exact=True).click()
        expect(page.get_by_text('Cliente protegido', exact=True)).to_be_visible()
        if role == 'admin_sistema':
            page.get_by_role('button', name='Solicitar visualização').click()
            page.get_by_label('Confirme sua senha *', exact=True).fill('senha-de-teste')
            page.get_by_label('Motivo da visualização *', exact=True).fill('Conferência cadastral')
            page.get_by_role('button', name='Confirmar e visualizar').click()
            expect(page.get_by_text('Cliente Fictício', exact=True)).to_be_visible()
            page.get_by_role('button', name='Ocultar agora').click()
            expect(page.get_by_text('Cliente Fictício', exact=True)).to_have_count(0)
            page.get_by_role('button', name='Auditoria Imutável', exact=True).click()
            expect(page.get_by_role('heading', name='Trilha de Auditoria Imutável')).to_be_visible()
        else:
            expect(page.get_by_role('button', name='Solicitar visualização')).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(out / f'corporate-access-{role}-{width}.png'), full_page=True)
        page.get_by_role('button', name='Sair', exact=True).click()
        expect(page.get_by_role('heading', name='Área Corporativa', exact=True)).to_be_visible()
        assert page.evaluate("Object.keys(localStorage).every(k => !k.includes('corporate-auth'))")
        print(f'{role}/{width}: login, cadastro, permissões, máscara e saída validados')
    finally:
        page.close()

with sync_playwright() as p:
    browser = p.chromium.launch()
    try:
        for width in (1440, 390):
            for role in ('admin_sistema', 'gestor_incorporadora'):
                exercise(browser, sys.argv[1], role, width)
    finally:
        browser.close()
