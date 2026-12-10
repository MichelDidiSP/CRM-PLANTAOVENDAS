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
