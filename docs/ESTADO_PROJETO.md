# Estado Atual do Projeto — CRM-PLANTAOVENDAS

- **Última entrega funcional de referência:** PR #18 (Commit `738f356`) — 402 testes aprovados na entrega.
- **Base documental integrada na `main`:** PR #21 (Commit `96e20b0`) — Fluxogramas Oficiais do Plantão consolidados.
- **Banco de Dados (Supabase / Bolt):** Migração `20261121140000_plantao_final_operations.sql` já aplicada (204k tokens restantes na conta ativa do Bolt.new).
- **Motores Congelados (Intactos):** `coreDistribution.ts`, `shiftSchedule.ts`, `pauseAndPartners.ts`, `intake.ts`, `fallbackOrchestrator.ts`.
- **Recursos Entregues no Módulo de Plantão:**
  - Fechamento automático às 21:00h + Chave *Dia de Assinatura Caixa (Estender Plantão)*.
  - Entrada *Atendimento Agendado* na Recepção e Relatórios (com fila própria de mérito planejada para a Fase 2).
  - Contadores datados de mérito preparados em `crm_private.merit_indicator_events` (*Indicações, Retornos, Reservas e Pastas de Documentos*).
  - Comissões divididas padronizadas visualmente como **Fifty**.
- **Fluxogramas Oficiais Salvos:**
  - [`docs/FLUXOGRAMAS_PLANTAO.md`](FLUXOGRAMAS_PLANTAO.md): Fluxos 1, 2A, 2B, 2C, 3 e 4 do Módulo Plantão.
  - [`docs/FLUXOGRAMAS_FASE2.md`](FLUXOGRAMAS_FASE2.md): Fluxos 1A, 1B, 1C e 1D da Fase 2 — Incorporadora/Perfis/Auditoria, Empreendimento/SPE/Matrículas/SQLs, Dossiê/Malha Física e Vendas/Correspondente Caixa.
  - Os documentos Mermaid são a referência salva para a próxima etapa. A especificação documental não representa implementação dos novos módulos.
- **Próxima Etapa — Codificação da Fase 2, Módulo 1A:**
  1. Implementar o cadastro da Incorporadora Titular e os perfis corporativos: Admin Sistema, Diretor Vendas, Gestor Incorporadora, Gerente Produto e Coordenador Plantão.
  2. Implementar a regra de acesso a dados pessoais: Gestor com dados mascarados; Diretor/Admin com senha e motivo para desmascarar.
  3. Implementar auditoria imutável APPEND-ONLY. A gestão rápida de recepcionistas permanece no Módulo Plantão.
- **Sequência Planejada da Fase 2:** após o Módulo 1A, implementar 1B (Empreendimento e SPE), 1C (Dossiê e Malha Física) e 1D (Vendas, Reservas, Pastas MCMV e Correspondente Bancário), além da Fila Semanal de Mérito (Sexta 19h) prevista para esta fase.
