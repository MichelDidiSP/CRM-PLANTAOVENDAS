import { describe, expect, it } from 'vitest';
import { canEditDeveloper,canReadCustomers,canReveal,corporateRoles,normalizeCnpj,roleLabels,validCnpjFormat } from './domain';
describe('permissões corporativas de apresentação (autoridade permanece no SQL)',()=>{
 it('mantém todos os 11 perfis no modelo e somente cinco no cadastro corporativo',()=>{
   expect(Object.keys(roleLabels)).toHaveLength(11);expect(corporateRoles).toHaveLength(5);
   expect(corporateRoles).not.toContain('recepcao');expect(corporateRoles).not.toContain('corretor');
 });
 it.each(Object.keys(roleLabels) as (keyof typeof roleLabels)[])('limita a visualização privilegiada de %s',role=>{
   expect(canReveal(role)).toBe(['admin_sistema','diretor_vendas'].includes(role));
   expect(canReadCustomers(role)).toBe(['admin_sistema','diretor_vendas','gestor_incorporadora'].includes(role));
   expect(canEditDeveloper(role)).toBe(['admin_sistema','diretor_vendas','gestor_incorporadora'].includes(role));
 });
 it('normaliza CNPJ sem exigir armazenamento somente numérico',()=>{
   expect(normalizeCnpj('12.345.678/0001-90')).toBe('12345678000190');
   expect(normalizeCnpj('ab.cde.123/0001-45')).toBe('ABCDE123000145');
   expect(validCnpjFormat('12.345.678/0001-90')).toBe(true);expect(validCnpjFormat('ABCDE123000145')).toBe(true);
   expect(validCnpjFormat('123')).toBe(false);expect(validCnpjFormat('123456780001AB')).toBe(false);
 });
});
