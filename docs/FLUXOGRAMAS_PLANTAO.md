# Fluxogramas Oficiais - Modulo Plantao

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    INICIO(["Corretor Registra Presenca"]):::azul --> FDS{"Botao Fim de Semana ou Feriado Ativa?"}:::amarelo
    FDS -->|Sim: Turno Unico| HM
    FDS -->|Nao: Dia Util| QUAL_TURNO{"Qual Turno Atual?"}:::amarelo
    QUAL_TURNO -->|Manha| HM{"Horario Chegada Manha"}:::amarelo
    QUAL_TURNO -->|Tarde| HT{"Horario Chegada Tarde"}:::amarelo

    HM -->|Antes 08:46| SM["Participa Sorteio 08:46h"]:::verde
    HM -->|08:46 ate 09:30| JM["Entra Final das Filas"]:::verde
    HM -->|Apos 09:30| RM["So Indicacoes e Agendados"]:::amarelo
    SM --> FM["Ativo nas Filas Manha"]:::azul
    JM --> FM

    HT -->|13:00 ate 13:45:59| ST["Participa Sorteio 13:46h"]:::verde
    HT -->|13:46 ate 14:30| JT["Entra Final das Filas Tarde"]:::verde
    HT -->|Apos 14:30| RT["So Indicacoes e Agendados"]:::amarelo
    ST --> FT["Ativo nas Filas Tarde"]:::azul
    JT --> FT

    FM --> VIRADA{"Atendimento Manha Ultrapassou Tarde?"}:::amarelo
    VIRADA -->|Sim| TRANS["Mantem Em Atendimento -> Entra Fila Tarde na Saida"]:::branco

    H21["Relogio 21:00h ou Manual"]:::azul --> CHAVE{"Chave Assinatura Caixa Ativa?"}:::amarelo
    CHAVE -->|Nao| CLOSE["Fecha Plantao + Grava Snapshot"]:::verde
    CHAVE -->|Sim| EXT["Estende ate Fechamento Manual"]:::branco
```

## Fluxo 2A: Recepção — Triagem Inicial, Consultas Sequenciais e Stand Vazio

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Cliente Chega na Recepção"]):::azul --> TEL["Cadastro: Telefone com DDD + Nome"]:::branco
    TEL --> CHECK_RET{"1ª Consulta: Encontrado no Histórico visits?"}:::amarelo
    CHECK_RET -->|Sim: Retorno Automático| DEF_RET["Define Motivo: Retorno -> Identifica Original"]:::verde
    CHECK_RET -->|Não| CHECK_AG{"2ª Consulta: Encontrado na Lista de Agendamentos?"}:::amarelo
    CHECK_AG -->|Sim: Antecipou ou Veio no Dia| AG_OK["Agendado: Mantém Benefício -> Fila Própria 2B"]:::verde
    CHECK_AG -->|Sim: Veio Após o Dia Agendado| AG_ATR["Agendado: Perde Benefício -> Fila Própria 2B"]:::amarelo
    CHECK_AG -->|Não| P1{"Pergunta 1: 1ª Visita ou Retorno?"}:::amarelo
    P1 -->|Retorno Manual| DEF_RET
    P1 -->|1ª Visita| P2{"Pergunta 2: Por Onde Veio?"}:::amarelo
    P2 -->|Marketing / Espontâneo| DEF_PV["Define Motivo: 1ª Visita / Decorado"]:::branco
    P2 -->|Ação Corretor Operação| DEF_IND["Pergunta 3: Identifica Corretor Operação"]:::verde
    P2 -->|Parceria Externa| PARC_DIR["Parceria: Direciona ao Gerente de Parcerias - 2B"]:::azul

    DEF_RET --> TODOS{"100% dos Corretores do Rodízio Ausentes?"}:::amarelo
    DEF_PV --> TODOS
    DEF_IND --> TODOS
    TODOS -->|Não: Há Presentes| SEGUE(["Segue para Fluxos 2B e 2C"]):::azul
    TODOS -->|Sim: Stand Vazio| M_AUS{"Tipo de Cliente?"}:::amarelo
    M_AUS -->|Novo / Decorado / Sem Tel.| Q1{"Quer Aguardar?"}:::amarelo
    Q1 -->|Sim| ESP1["Espera Prioritária: 100% ao 1º"]:::verde
    Q1 -->|Não| INC["Base Exclusiva Incorporadora"]:::azul
    M_AUS -->|Retorno| Q2{"Quer Aguardar Original?"}:::amarelo
    Q2 -->|Sim| ESP2["Espera Nominal: Original 100% / Outro Fifty"]:::branco
    Q2 -->|Não| ESP3["Espera Prioritária: Decisão Fifty ao 1º"]:::verde
    M_AUS -->|Indicação Operação| Q3{"Quer Aguardar Original?"}:::amarelo
    Q3 -->|Sim| ESP4["Espera Nominal + Botão Desistir"]:::branco
    Q3 -->|Não| ESP5["Despacho Prioritário ao 1º Elegível"]:::verde
```

## Fluxo 2B: Recepção — Roteamento Direto

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Triagem Concluída no Fluxo 2A"]):::azul --> TIPO{"Motivo da Visita?"}:::amarelo
    TIPO -->|1ª Visita| DIRETA["Próximo Corretor Livre da Fila Direta"]:::verde
    DIRETA --> PV_AT["Em Atendimento"]:::azul
    PV_AT --> PV_FIM["Na Saída: Vai para o Final da Fila Direta"]:::verde

    TIPO -->|Parceria Externa| PARC{"Parceiro Presente?"}:::amarelo
    PARC -->|Sim| PARC_SIM["Parceiro + Gerente de Parcerias"]:::verde
    PARC -->|Não| PARC_NAO["Direto ao Gerente de Parcerias"]:::verde
    PARC_SIM --> PARC_REGRA["Parceiro Sem Login no CRM / Não Consome Vez de Nenhuma Fila"]:::branco
    PARC_NAO --> PARC_REGRA

    TIPO -->|Decorado / Sem Telefone| INV["Chama Próximo Corretor Livre da Fila Inversa"]:::verde
    INV --> POS{"É o 1º ou 2º Livre Elegível na Fila Direta da Própria Empresa?"}:::amarelo
    POS -->|Sim| RECUSA{"Corretor Deseja Recusar?"}:::amarelo
    POS -->|Não: Recusa Não Permitida| DEC_AT["Atende Decorado / Sem Telefone"]:::azul
    RECUSA -->|Não| DEC_AT
    RECUSA -->|Sim| INV_FIM["Preserva Fila Direta / Move Somente para o Final da Fila Inversa"]:::branco
    INV_FIM --> AUD["Registra Recusa na Auditoria"]:::branco
    AUD --> INV_PROX["Chama Imediatamente o Próximo Livre da Fila Inversa"]:::verde
    INV_PROX --> POS
    DEC_AT --> DEC_SAIDA["Na Saída: Final da Fila Inversa / Fila Direta Preservada"]:::verde

    TIPO -->|Atendimento Agendado| MERITO["Fila Própria de Mérito"]:::azul
    MERITO --> AG_AT["Corretor Recebe o Atendimento Agendado"]:::verde
    AG_AT --> AG_FIM["Na Saída: Final da Fila de Mérito + Consome Vez e Vai ao Final da Fila Direta"]:::verde
```

## Fluxo 2C: Recepção — Retorno e Indicação

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Retorno ou Indicação Identificados"]):::azul --> TIPO{"Tipo de Cliente?"}:::amarelo
    TIPO -->|Retorno| R_ORIG{"Corretor Original Livre?"}:::amarelo
    R_ORIG -->|Sim| ORIGINAL["Atende com o Original / Comissão 100%"]:::verde
    R_ORIG -->|Ocupado / Ausente / Em Pausa / Turnover| R_IMEDIATO["Busca Substituto para Despacho Imediato / Sem Aguardar o Original"]:::azul
    R_IMEDIATO --> R_EQ{"Há Corretor Presente, Elegível e Livre na Equipe?"}:::amarelo
    R_EQ -->|Sim| R_EQ_ULT["Seleciona Último Livre da Equipe na Fila Direta"]:::verde
    R_EQ -->|Não| R_EMP{"Há Corretor Presente, Elegível e Livre na Empresa?"}:::amarelo
    R_EMP -->|Sim| R_EMP_ULT["Seleciona Último Livre da Empresa na Fila Direta"]:::verde
    R_EMP -->|Não| R_OUT{"Há Corretor Presente, Elegível e Livre na Outra Empresa?"}:::amarelo
    R_OUT -->|Sim| R_OUT_ULT["Seleciona Último Livre da Outra Empresa na Fila Direta"]:::verde
    R_OUT -->|Não| R_SEM["Sem Corretor Elegível: Aguarda Disponibilidade / Stand Vazio: Fluxo 2A"]:::branco
    R_SEM -->|Ao Haver Disponibilidade| R_ORIG
    R_EQ_ULT --> R_AT["Despacha Imediatamente / Fifty Condicional entre Original e Substituto"]:::verde
    R_EMP_ULT --> R_AT
    R_OUT_ULT --> R_AT
    R_AT --> R_PRAZO["Gerência Define Prazo para Proposta + Reserva + Pasta de Documentos"]:::branco
    R_PRAZO --> R_COND{"Proposta, Reserva e Pasta Concluídas Dentro do Prazo?"}:::amarelo
    R_COND -->|Sim| R_FIFTY["Confirma Fifty: 50% Original + 50% Substituto"]:::verde
    R_COND -->|Não| R_VENCEU{"Prazo da Gerência Encerrado?"}:::amarelo
    R_VENCEU -->|Não| R_PEND["Mantém Fifty Condicional em Apuração"]:::branco
    R_PEND --> R_COND
    R_VENCEU -->|Sim| R_100["Comissão Retorna a 100% do Corretor Original"]:::verde

    TIPO -->|Indicação Operação| I_ORIG{"Situação do Corretor Original?"}:::amarelo
    I_ORIG -->|Livre| ORIGINAL
    I_ORIG -->|Ausente / Em Pausa| I_AGUARDA{"Cliente Quer Aguardar o Original?"}:::amarelo
    I_AGUARDA -->|Sim| I_NOMINAL["Espera Nominal + Botão Desistir / Atender com Outro"]:::branco
    I_NOMINAL -->|Original Presente e Livre| ORIGINAL
    I_NOMINAL -->|Cliente Clica em Desistir| I_EQ
    I_AGUARDA -->|Não| I_EQ{"Há Corretor Presente, Elegível e Livre na Equipe?"}:::amarelo
    I_EQ -->|Sim| I_EQ_ULT["Seleciona Último Livre da Equipe na Fila Direta"]:::verde
    I_EQ -->|Não| I_EMP{"Há Corretor Presente, Elegível e Livre na Empresa?"}:::amarelo
    I_EMP -->|Sim| I_EMP_ULT["Seleciona Último Livre da Empresa na Fila Direta"]:::verde
    I_EMP -->|Não| I_SEM["Aguarda Elegível da Equipe ou Empresa / Stand Vazio: Fluxo 2A"]:::branco
    I_SEM -->|Ao Haver Disponibilidade| I_EQ
    I_EQ_ULT --> I_FIFTY["Despacha com Fifty: 50% Original + 50% Substituto"]:::verde
    I_EMP_ULT --> I_FIFTY
```

## Fluxo 3: Chamadas (3x 2 Minutos), Encerramento e Mérito

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Corretor Selecionado para Atendimento"]):::azul --> INICIA["Inicia Contador na 1ª Chamada"]:::branco
    INICIA --> CHAMA["Exibe Chamada / Aguarda 2 Minutos"]:::azul
    CHAMA --> COMP{"Corretor Compareceu?"}:::amarelo
    COMP -->|Não| LIMITE{"Já Foram 3 Chamadas de 2 Minutos?"}:::amarelo
    LIMITE -->|Não| NOVA["Avança para a 2ª ou 3ª Chamada"]:::branco
    NOVA --> CHAMA
    LIMITE -->|Sim| PAUSA["Define Corretor como Em Pausa / Rotina do Fluxo 4"]:::amarelo
    PAUSA --> PROX["Chama Próximo Corretor Elegível da Fila Correspondente"]:::verde
    PROX --> INICIA

    COMP -->|Sim| AT["Define Em Atendimento"]:::verde
    AT --> SAIDA["Corretor Encerra / Registra Horário Exato da Saída"]:::azul
    SAIDA --> DESEMPATE["Desempate de Reentrada: Quem Encerra Primeiro Reentra Primeiro"]:::branco
    DESEMPATE --> TIPO{"Tipo do Atendimento Encerrado?"}:::amarelo
    TIPO -->|1ª Visita| PV["Vai para o Final da Fila Direta"]:::verde
    TIPO -->|Atendimento Agendado| AG["Vai para o Final da Fila de Mérito + Final da Fila Direta"]:::verde
    TIPO -->|Decorado / Sem Telefone| DEC["Vai Somente para o Final da Fila Inversa / Preserva Fila Direta"]:::verde
    TIPO -->|Indicação / Retorno| IR["Mantém Todas as Posições nas Filas"]:::verde

    PV --> REG["Indicadores Datados por Corretor / Sem Duplicar o Mesmo Evento"]:::azul
    AG --> REG
    DEC --> REG
    IR --> REG
    REG --> RECEP["Indicações e Retornos: Registro Automático dos Atendimentos Válidos"]:::verde
    REG --> VENDAS["Reservas e Pastas de Documentos: Eventos Datados do Módulo de Vendas"]:::branco
```

## Fluxo 4: Rotina Exclusiva da Pausa, Retorno e Abono

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Corretor Assume Status Em Pausa"]):::azul --> MARCA["Registra Início da Pausa e Posição Original"]:::branco
    MARCA --> OCULTA["Sai da Exibição Ativa das Filas"]:::branco
    OCULTA --> TEMPO["Relógio Ativo Conta o Tempo Contínuo da Pausa"]:::azul
    TEMPO --> VOLTA["Corretor Registra Retorno"]:::azul
    VOLTA --> PRAZO{"Retornou em Até 2 Horas, Inclusive?"}:::amarelo
    PRAZO -->|Sim: Até 120 Minutos| VEZ{"A Vez Original Já Passou?"}:::amarelo
    PRAZO -->|Não: Mais de 120 Minutos| ABONO{"Gerente Abonou a Ausência?"}:::amarelo
    ABONO -->|Sim| VEZ
    ABONO -->|Não| BLOQ["Bloqueado nas Filas pelo Período"]:::amarelo
    BLOQ --> PROPRIOS["Atende Somente Indicações Próprias e Agendados Próprios"]:::branco

    VEZ -->|Não| MANTEM["Mantém Exatamente a Posição Original"]:::verde
    VEZ -->|Sim| SEGUNDO["Reentra como 2º Próximo / Turno + 1"]:::verde
    MANTEM --> ATIVO(["Retorna à Exibição Ativa das Filas"]):::azul
    SEGUNDO --> ATIVO
```
