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
