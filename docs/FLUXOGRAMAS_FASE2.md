# Fluxogramas Oficiais - Fase 2

Especificação dos Módulos 1A a 1D para orientar a implementação da Fase 2. Continuidade dos [Fluxogramas Oficiais do Plantão](FLUXOGRAMAS_PLANTAO.md).

## Fluxo 1A: Incorporadora Titular, Perfis Corporativos e Auditoria Imutável

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Cadastro da Incorporadora Titular"]):::azul --> CAD["Razão Social / Nome Fantasia / CNPJ / Endereço / Contato"]:::branco
    CAD --> PERFIS["Cadastrar Usuários e Definir Perfis Corporativos"]:::azul
    PERFIS --> ADMIN["Admin Sistema"]:::verde
    PERFIS --> DIRETOR["Diretor Vendas"]:::verde
    PERFIS --> GESTOR["Gestor Incorporadora"]:::verde
    PERFIS --> GERENTE["Gerente Produto"]:::verde
    PERFIS --> COORD["Coordenador Plantão"]:::verde
    ADMIN --> ACESSO
    DIRETOR --> ACESSO
    GESTOR --> ACESSO
    GERENTE --> ACESSO
    COORD --> ACESSO
    ACESSO["Aplicar Permissões do Perfil Corporativo"]:::azul --> LGPD{"Regra de Acesso a Dados Pessoais — LGPD"}:::amarelo
    LGPD -->|Gestor Incorporadora| MASCARA["Visualiza Dados Pessoais Mascarados"]:::branco
    LGPD -->|Diretor Vendas / Admin Sistema| PEDIDO["Solicitar Senha + Motivo para Desmascarar"]:::amarelo
    PEDIDO --> VALIDA{"Senha Válida e Motivo Informado?"}:::amarelo
    VALIDA -->|Sim| REVELA["Autoriza Visualização dos Dados Pessoais"]:::verde
    VALIDA -->|Não| NEGA["Nega Desmascaramento / Mantém Dados Mascarados"]:::branco
    LGPD -->|Demais Perfis| LIMITES["Respeita Permissões Corporativas / Sem Desmascaramento Privilegiado"]:::branco
    MASCARA --> AUD
    REVELA --> AUD
    NEGA --> AUD
    LIMITES --> AUD
    AUD["Auditoria Imutável APPEND-ONLY: Apenas Acrescenta Eventos / Sem Editar ou Excluir Histórico"]:::azul
    AUD --> EVENTO["Registra Usuário, Data/Hora, Ação, Resultado e Motivo da Solicitação"]:::branco
    EVENTO --> PROX(["Conecta ao Fluxo 1B"]):::azul

    PERFIS -.-> RECEP["Recepcionista: Gestão Rápida Permanece no Módulo Plantão Devido à Alta Rotatividade"]:::branco
```

## Fluxo 1B: Cadastro Inicial do Empreendimento, SPE Constituída e Matrículas/SQLs

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Continuação do Fluxo 1A"]):::azul --> IDENT["Primeiro: Identificação do Empreendimento — Nome / Código / Fase"]:::branco
    IDENT --> CONSTITUIDA{"SPE Já Constituída?"}:::amarelo
    CONSTITUIDA -->|Não| BLOQ["Cadastro Não Prossegue Sem SPE Constituída"]:::amarelo
    BLOQ -->|Após Constituição| CONSTITUIDA
    CONSTITUIDA -->|Sim| SPE["Cadastro Obrigatório da SPE: Razão Social / CNPJ / NIRE"]:::verde
    SPE --> AFETACAO["Registrar Patrimônio de Afetação da SPE"]:::branco
    AFETACAO --> MAT["Cadastrar Matrícula do Terreno"]:::azul
    MAT --> SQL["Vincular SQL de São Paulo à Matrícula — Setor / Quadra / Lote"]:::branco
    SQL --> MAIS_SQL{"Há Outro SQL para Esta Matrícula?"}:::amarelo
    MAIS_SQL -->|Sim: Múltiplos SQLs Permitidos| SQL
    MAIS_SQL -->|Não| MAIS_MAT{"Há Outra Matrícula?"}:::amarelo
    MAIS_MAT -->|Sim| PROX_MAT["+ Próxima Matrícula"]:::verde
    PROX_MAT --> MAT
    MAIS_MAT -->|Não| MAE["Campo Aberto para Futura Matrícula-Mãe / Preenchimento Posterior"]:::branco
    MAT -.-> SEM_FIN["Sem Dados Financeiros de Pagamento dos Terrenos"]:::branco

    MAE --> MACRO["Parâmetros Técnicos Macro do Empreendimento"]:::azul
    MACRO --> ENQUADRA["MCMV / HIS-2 / HMP / R2V"]:::branco
    ENQUADRA --> FISICO["Torres / Pavimentos / Quantidade de Unidades / Restrições"]:::branco
    FISICO --> ESCOPO["Nesta Etapa: Sem Vincular Gerentes ou Configurar o Stand"]:::branco
    ESCOPO --> PROX(["Conecta ao Fluxo 1C"]):::azul
```

## Fluxo 1C: Dossiê Documental (3 Trilhas) e Malha Física de Unidades

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    IN(["Empreendimento Cadastrado no Fluxo 1B"]):::azul --> TRILHAS{"Trilha do Dossiê?"}:::amarelo
    TRILHAS -->|1: Jurídico / Societário| JUR["Contrato Social da SPE / Junta Comercial / RI / Afetação / Memorial / Alvará"]:::branco
    JUR --> J_ACESSO["Acesso Restrito à Diretoria e aos Gestores"]:::amarelo
    J_ACESSO --> J_VERSAO["Uma Única Versão Ativa por Documento"]:::verde
    J_VERSAO --> AUD
    J_VERSAO -->|Quando Houver Substituição| J_HIST["Preserva Versão Superada no Histórico Imutável / Nova Versão Torna-se a Única Ativa"]:::branco
    J_HIST --> AUD

    TRILHAS -->|2: Comerciais de Fechamento| COM["Minuta de Contrato + Quadro Resumo"]:::branco
    COM --> VINC["Vincular ao Cliente / Pasta / Equipe de Vendas / Correspondente Caixa"]:::verde
    VINC --> C1["1º Nível: Corretor — Menor Acesso"]:::amarelo
    C1 -->|Permissões Crescentes| C2["2º Nível: Coordenador"]:::amarelo
    C2 -->|Permissões Crescentes| C3["3º Nível: Gerente Produto"]:::amarelo
    C3 -->|Permissões Crescentes| C4["4º Nível: Diretoria — Maior Acesso"]:::amarelo
    C4 --> AUD

    TRILHAS -->|3: Apresentação e Malha Física| GAL["Galeria de Imagens do Empreendimento"]:::branco
    GAL --> MALHA["Montar Malha Física das Unidades"]:::azul
    MALHA --> NUM["Nº da Unidade"]:::verde
    NUM --> TIPO["Tipologia"]:::verde
    TIPO --> PLANTA["Planta"]:::verde
    PLANTA --> VARIA["Permite Variações de Tipologia e Planta na Mesma Prumada"]:::branco
    VARIA --> MAIS{"Cadastrar Próxima Unidade?"}:::amarelo
    MAIS -->|Sim| NUM
    MAIS -->|Não| AUD

    AUD["Registra Eventos no Log de Auditoria Imutável APPEND-ONLY"]:::azul --> PROX(["Conecta ao Fluxo 1D"]):::azul
```

## Fluxo 1D: Trilha de Venda, Pré-Análise Renda e Correspondente Bancário (Módulo Vendas)

```mermaid
flowchart TD
    classDef azul fill:#0055FF,stroke:#003399,color:#FFFFFF,stroke-width:2px;
    classDef amarelo fill:#FFCC00,stroke:#B38F00,color:#000000,stroke-width:2px;
    classDef verde fill:#009933,stroke:#006622,color:#FFFFFF,stroke-width:2px;
    classDef branco fill:#FFFFFF,stroke:#333333,color:#000000,stroke-width:2px;

    LIVRE(["Unidade Livre"]):::azul --> RENDA["Planilha de Composição de Renda na Mesa"]:::branco
    RENDA --> PRE{"Filtro Automático de Pré-Análise de Renda: Aprovado?"}:::amarelo
    PRE -->|Não| MANTEM["Unidade Permanece Livre"]:::branco
    MANTEM --> LIVRE
    PRE -->|Sim| AUT{"Gerente Produto ou Coordenador Autoriza o Bloqueio?"}:::amarelo
    AUT -->|Não / Tentativa do Corretor| NEGA["Sem Bloqueio: Corretor Nunca Define Escolhida"]:::amarelo
    NEGA --> LIVRE
    AUT -->|Sim| ESC["Unidade Escolhida"]:::verde
    ESC --> CONTAGEM["Prazo de 72h: Contagem Começa às 00:00 de D+1"]:::azul
    CONTAGEM --> WHATS["Canal Automatizado de WhatsApp para Documentos"]:::verde
    WHATS --> SCAN["Scanner do Stand: Digitalizar e Anexar à Pasta"]:::branco
    SCAN --> COMPLETA{"Pasta Completa?"}:::amarelo
    COMPLETA -->|Não| VENCIDO
    COMPLETA -->|Sim| ENVIO["Envio Eletrônico da Pasta Completa ao Correspondente Bancário Caixa"]:::verde

    CONTAGEM -.-> VENCIDO{"Prazo Vigente de 72h Expirou com Unidade Ainda Escolhida?"}:::amarelo
    VENCIDO -->|Não| WHATS
    VENCIDO -->|Sim| USOU{"Prorrogação Única Já Utilizada?"}:::amarelo
    USOU -->|Sim| LIBERA["Libera Unidade / Retorna a Livre"]:::branco
    USOU -->|Não| PRORROGA{"Gerente Produto Autoriza Mais 72h?"}:::amarelo
    PRORROGA -->|Não| LIBERA
    PRORROGA -->|Sim| EXTRA["Prorroga Vencimento em +72h / Marca Única Prorrogação Utilizada"]:::verde
    EXTRA --> WHATS
    EXTRA -.-> VENCIDO
    LIBERA --> LIVRE

    ENVIO --> RESULTADOS
    subgraph RESULTADOS["Parecer do Correspondente Caixa — 5 Resultados"]
        direction LR
        R1["1. Exige Docs"]:::amarelo ~~~ R2["2. Aprovado Parcial"]:::amarelo ~~~ R3["3. Restrição CPF Recuperável"]:::amarelo ~~~ R4["4. Não Aprovado"]:::branco ~~~ R5["5. Aprovado Total"]:::verde
    end
    class RESULTADOS branco;

    RESULTADOS -->|1: Exige Docs| WHATS
    RESULTADOS -->|2: Aprovado Parcial| PARCIAL{"Renegociar Pró-Soluto ou Trocar Unidade?"}:::amarelo
    PARCIAL -->|Pró-Soluto| AJUSTA["Renegocia Condições e Atualiza a Pasta"]:::branco
    AJUSTA --> ENVIO
    PARCIAL -->|Trocar Unidade| TROCA["Libera Unidade Anterior / Seleciona Outra Unidade Livre"]:::branco
    TROCA --> LIVRE
    RESULTADOS -->|3: Restrição CPF Recuperável| CPF["Define Prazo para Regularizar a Restrição do CPF"]:::amarelo
    CPF --> REGULARIZA["Regulariza CPF e Atualiza Documentos"]:::branco
    REGULARIZA --> ENVIO
    RESULTADOS -->|4: Não Aprovado| LIBERA
    RESULTADOS -->|5: Aprovado Total| CONFIRMA{"Unidade Continua Escolhida Dentro do Prazo Vigente?"}:::amarelo
    CONFIRMA -->|Não| LIBERA
    CONFIRMA -->|Sim| RESERVA["Reserva + Sinal Retido até a Demanda Mínima"]:::verde
    RESERVA --> DM{"Demanda Mínima Atingida?"}:::amarelo
    DM -->|Não| AGUARDA["Mantém Reserva e Sinal até a Demanda Mínima"]:::branco
    AGUARDA --> DM
    DM -->|Sim| EVENTO["Evento de Assinatura no Fim de Semana"]:::azul
    EVENTO --> PRE_ESC["Pré-Escriturada"]:::verde
    PRE_ESC --> RI["Registro no RI na Matrícula-Mãe"]:::branco
    RI --> ESCRITURADA(["Escriturada"]):::verde
```

No Fluxo 1D, **D** é a data da escolha da unidade. As 72 horas começam às **00:00 de D+1**; somente o Gerente Produto pode conceder a prorrogação de mais 72 horas, uma única vez. Os cinco resultados do correspondente são alternativas, apresentados em uma faixa horizontal.
