# OrdaX Apps — roadmap transversal e registro histórico

> **STATUS: PLANEJAMENTO/REFERÊNCIA, NÃO SSOT DE EXECUÇÃO.** A direção corrente do Forge está exclusivamente em [ARCHITECTURE.md](https://github.com/ordaxsystems/forge/blob/main/docs/ARCHITECTURE.md). Para apps individuais, source, manifests, migrations e contratos atuais prevalecem. Não interpretar prioridades, SHAs, versões ou “próximos passos” datados abaixo como fila global.

## Orchestrator de 2026-11-01 — decisão histórica substituída

A antiga direção de instância única com Administrador Geral Groq foi substituída pela arquitetura GPT-first em 2026-11-06. O conteúdo abaixo permanece apenas para preservar contexto de evolução e não deve orientar novas implementações quando divergir do roadmap GPT-first ou do source atual.

## Direção Project-First do OrdaX Orchestrator — decisão do proprietário (2026-10-21; histórico)

### Alvo de continuidade 24h (2026-10-23)

O produto deve retomar etapas limitadas sem depender de um turno ou da janela do ChatGPT. GPT é o provedor principal quando houver uma rota autorizada; Groq pode assumir uma nova etapa pelo mesmo Model Router após falha confirmada e a partir do mesmo checkpoint. OrdaX MCP/Runtime continuam sendo a fronteira de ferramentas e efeitos; Platform mantém grants/receipts; Scheduler, Background Runtime e Intelligence existentes no OS compõem a continuidade. Esses blocos ainda não estão integrados para autonomia: o OS declara scheduler/background e providers externos desativados, Runtime não chama modelos e o Groq atual do Lab roda no Electron. **Não há autonomia 24h implementada.** A sequência, os owners e o gate estão no [plano Project-First existente](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/PROJECT-FIRST-IMPLEMENTATION-PLAN.md#composição-de-autonomia-contínua--alvo-posterior-sem-serviço-paralelo).

### Prioridade revisada: GitHub remoto antes de workspace local (2026-10-22)

O proprietário definiu que a primeira etapa de uso deve começar por um projeto
vinculado a um repositório GitHub remoto. A conversa lógica principal do projeto
usa o executor real do ChatGPT Web já pertencente ao Apps/Electron; várias
conversas físicas do GPT continuam sendo uma única conversa lógica persistida no
App. Groq/API é opcional: pode atuar em análise consultiva e só pode substituir
uma mensagem GPT quando a checagem de saúde permitida prova que o envio não
ocorreu. Entrega `submitted` ou `uncertain` nunca aciona fallback nem replay.

O App pode guardar e encaminhar a URL canônica como referência, mas URL ou
resposta textual não comprovam leitura/alteração. A tarefa enviada ao ChatGPT
deve identificar o remoto e usar somente a integração GitHub realmente
disponível naquela sessão; se ela não estiver conectada ou não tiver permissão,
o trabalho deve parar e informar o bloqueio. O Host Node não possui o transporte
GPT Web e não pode ser apresentado como prova desse fluxo. Arquivos locais, Git
local e Runtime continuam na etapa posterior, pelos owners e grants existentes.

Esta prioridade não autoriza criar OAuth, token store ou conector GitHub paralelo:
acesso autenticado da aplicação precisa reutilizar um contrato público do owner
Platform quando disponível. O primeiro aceite é criar/vincular a URL, manter o
histórico conversacional e encaminhar o destino remoto ao GPT sem alegar leitura
ou execução sem evidência.

---

**Arquitetura final autorizada:** o OrdaX Orchestrator gerencia projetos reais, acompanha Git/alterações/testes e usa o GPT como ferramenta, sem duplicar Runtime. Para acesso local, consome capacidades tipadas do owner **ordax-runtime** e grants dos owners **ordax-platform/OS**. A ordem atual é remota primeiro, conforme a decisão de 2026-10-22 acima; binding local, watcher, executor de missão e autonomia permanecem fases posteriores, ainda não concluídas.

**Primeiro gate atual:** criar/vincular URL GitHub remota, manter a conversa principal no executor GPT Web já existente e encaminhar o destino remoto sem inventar acesso ou efeito. Groq permanece opcional e não lê GitHub. Integração GitHub autenticada do App depende do contrato público do Platform, sem OAuth ou token store duplicado. PR Apps [#268](https://github.com/ordaxsystems/ordax-apps/pull/268) foi mesclada; preservar Flow/Grátis e envio VESTE incerto. Fontes:
[RFC](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/PROJECT-FIRST-ARCHITECTURE.md),
[plano M0–M7](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/PROJECT-FIRST-IMPLEMENTATION-PLAN.md),
[handoff Codex](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/CODEX-HANDOFF.md),
[aceite VESTE](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/VESTE-PROJECT-FIRST-E2E.md).
Os incrementos de chat/alpha.10 descritos abaixo são **histórico e fundação**, não conclusão dessa arquitetura.

## Prova real de continuidade ChatGPT Web — 2026-10-25

Em Electron de desenvolvimento da worktree e perfil staged isolado, o smoke
`live-ui-continuity-smoke.cjs` enviou duas mensagens reais ao ChatGPT Web, girou
para um segundo segmento e comprovou recuperação de um marcador via checkpoint
local do mesmo Task. Após fechar/reabrir o candidato, a sessão, o Task, os dois
segmentos e as quatro mensagens foram recuperados; `SQLite quick_check=ok`.
`npm run validate` terminou com 471/471 testes. O ciclo também corrigiu a criação
não serializada de janelas Electron e a seleção ambígua do alvo CDP.

Limites: sessão observada como `session_present`, identidade/conta `not_verified`;
nenhuma troca real de conta, projeto VESTE, GitHub, workspace Runtime/Platform,
site, pacote instalável ou execução 24 h foi comprovada. Esta evidência é um gate
do transporte Web experimental em Electron; **não** fecha R0 remoto nem o aceite
de VESTE. Detalhes e IDs estão no [handoff](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/CODEX-HANDOFF.md)
e no [roteiro E2E](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/VESTE-PROJECT-FIRST-E2E.md).

## Snapshot local para handoff entre conversas — 2026-10-25

O Orchestrator agora expõe `Store.buildTaskHandoffSnapshot(taskId, {request})`,
que projeta do SQLite vigente um arquivo textual `.txt` determinístico em
memória: checkpoint, todas as memórias ativas, até oito mensagens históricas
selecionadas dentro da Task, IDs de origem e hash SHA-256. Memórias arquivadas,
conteúdo do transcript completo e fontes de outra Task não são exportados; o
limite de 1 MB falha fechado sem truncar. O manifesto contém somente IDs,
versão, hash e tamanho, e indica `deliveryState=not_attached`.

`npm run validate` passou com **511/511 testes**, incluindo três novos testes de
determinismo, escopo de fontes, isolamento entre Tasks e limite de tamanho. O
E2E GPT Web 9+1 registrado em [VESTE E2E 3.4](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/VESTE-PROJECT-FIRST-E2E.md)
continuou sem anexo: o contexto inline foi suficiente e não demonstrou benefício
de arquivo.

Limite: o snapshot existe apenas como valor em memória retornado pelo Store; o
Lab ainda não grava nem anexa o arquivo, não observa upload na conversa GPT e não
vincula uma confirmação a um Run. O próximo aceite de arquivo deve comparar
recuperação seletiva, pacote inline e `.txt` com a mesma pergunta e gabarito;
depois, um E2E deve comprovar upload observável e hash/version/source ligados ao
Run. A identidade da conta GPT permanece `not_verified`; nenhuma autonomia 24 h
foi comprovada.

---

## Teste real solicitado — loja VESTE e espera de resposta longa

Owner Apps, candidata alpha.7 atestada no computador do proprietário: login
confirmado, projeto/orquestrador e duas frentes criados no modo App. Envio real
vinculou conversa ChatGPT; resposta ainda crescendo expirou no limite fixo de
180 segundos, preservando parcial e recibo incerto sem reenvio. Alpha.8 troca
somente o orçamento de observação: idle de três minutos renovado por conteúdo
novo, teto absoluto de quinze minutos e os mesmos gates de término. Aceite:
resposta com progresso ultrapassa três minutos; parada/limite absoluto continuam
incertos; nenhum replay. Não representa site validado, release ou autonomia 24h.
[Evidências e limites](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-VESTE-REAL-2026-10-21.md).

## Continuidade solicitada — primeiro envio aprovado no Orchestrator

Owner Apps: alpha.7 liga frente preparada ao executor já existente, com
confirmação nativa de envio separada da criação, rascunho/revisão/permissões
revalidados, ledgers e recibo duráveis antes do transporte. Primeiro envio
somente, sem replay em falha/reinício. 366 testes locais aprovados. Contrato
host Runtime v1 permanece com sete leituras; catálogo local tem 19 ferramentas.
Sem alterar Flow/Grátis, instalar, chamar modelos reais ou ativar 24h.
[Escopo, riscos, aceite e gate real](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-FIRST-SEND-2026-10-21.md).

## Continuidade solicitada — propostas de frentes no Orchestrator Lab

Exceção explícita do proprietário: avançar a coordenação pelo chat central.
Owner Apps; alpha.6 usa o mesmo OrchestratorService/Store e action/approval
ledgers para preparar uma frente via API e criar Task+rascunho somente após
revisão nativa. Não cria outro executor/Memory/Identity, não altera Flow/Grátis
0.4.12 nem habilita envio ao GPT, MCP externo, instalação ou autonomia 24h.
[Aceite, limites e provas](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-WORK-PROPOSALS-2026-10-21.md).

# URGENTE — Roadmap mestre de aplicativos e ecossistema OrdaX OS

## Continuidade — renovação autenticada Runtime/Lab (2026-10-21)

Candidata alpha.3 acrescenta renovação da lease no mesmo canal privado, com
reautorização Product no host, mesma identidade/grant e rotação da chave antes
de limpar IDs de replay. Lease individual continua limitada a cinco minutos.
350 testes do produto e 38 bootstrap aprovados. Cliente Python e bridge JS reais
passaram 361 renovações em 24 horas de relógio simulado; isso não comprova 24h
de autonomia real. Runtime #182 contém cliente/launcher e teste Windows ampliado;
workflow Apps fixa o commit desse candidato e exige renovação no Electron
empacotado. Registro/provenance, OAuth/grants reais, MCP público e supervisor
contínuo continuam pendentes. Mesmas PRs; sem instalação ou envio ao GPT.
[Contrato, riscos e aceite](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-LEASE-RENEWAL-2026-10-21.md).

## Continuidade comprovada — launcher gerenciado do Lab (2026-10-21)

Runtime candidato valida inventário/hash do pacote inteiro e inicia o Lab por
pipe Windows local com DACL do usuário e confirmação do PID do filho pelo kernel.
Protocolo/Store únicos, sem descoberta visual, listener no App ou fallback de
transporte. **346 testes Windows e E2E com cliente Python + Electron empacotado
aprovados** no source Apps `92c510f8f587e6efbf3fbe81aa8d4b1d427e1b56`
([CI 39647922343](https://github.com/ordaxsystems/ordax-apps/actions/runs/39647922343)).
Runtime `23601f3f9764ea8c4ed226155adac6c3bb84f6f8`: 301 testes Windows / uma
exclusão preexistente, Linux/SDK mínimo aprovados. Fixtures CI não concedem
cadastro ou autoridade Product. Vínculo do registro/provenance, OAuth/grants,
MCP público e lease/24h continuam pendentes. Mesmas PRs draft #268 e Runtime #182.
[Contrato e evidências](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-RUNTIME-HOST-2026-10-21.md).

## Continuidade solicitada — canal privado Runtime/Orchestrator (2026-10-21)

App expõe sete leituras do mesmo serviço por contrato `ordax.orchestrator-host/1`
em pipe herdado, build/perfil conferidos, assinatura/expiração/antirreplay e sem
escritas. Candidato Runtime consome catálogo pinado e exige autorização Product
externa a ele. **345 testes Windows e E2E do App empacotado aprovados** no source
`68cd7ef0d9fcabbf869dc7bfc684b6a71eced139`
([CI 39642528709](https://github.com/ordaxsystems/ordax-apps/actions/runs/39642528709)).
Mesmo projeto/trabalho lido pela UI/MCP e host privado; identidade, assinatura,
replay e escrita recusados. Descritores dedicados 3/4 separam diagnósticos.
Runtime: 13 testes novos + 25 Gateway locais; contratos Windows/Linux/SDK mínimo
aprovados na [PR #182](https://github.com/ordaxsystems/ordax-runtime/pull/182).
A prova host usa fixture de autorização, sem grant Product real. Nenhuma nova autoridade OAuth/grant, canal
público ou ativação: launcher gerenciado e publicação continuam Platform/Runtime.
[Owners, contrato e aceite](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-RUNTIME-HOST-2026-10-21.md).

## Incremento solicitado — Orchestrator Lab e MCP sem visão (2026-10-21)

Exceção explícita à rodada geral: o proprietário pediu iniciar o MCP integrado
e atualizar front/backend do Lab. Owner Apps: serviço e domínio de projetos,
orquestradores, missão, chat e conversas de trabalho, catálogo de 14 operações
e adapter MCP local sobre o mesmo Store/executor. UI não usa screenshots para
descobrir/acionar operações próprias. Contexto remoto, OAuth/grants e transporte
continuam Platform/Runtime; nenhum novo backend de identidade, inferência global
ou executor de dispositivo foi criado. Testes locais iniciais: 330 produto e
38 bootstrap; gate App-only Windows empacotado adicionado, resultado consultar
no commit. Conector externo/24h/autonomia permanecem pendentes.
[Owner, contratos, limites, riscos e aceite](https://github.com/ordaxsystems/ordax-apps/blob/9cd7be822/forge/docs/audits/ORCHESTRATOR-MCP-APP-CONTRACT-2026-10-21.md).

## Frente P0 — Agentic Apps / Semantic UI / Test Runtime (2026-10-15)

Decisão transversal: todo app OrdaX first-party deve convergir para operação por **capabilities tipadas** e testes por **UI semântica**, mantendo mouse/teclado/screenshot como camadas de fallback ou validação da interação humana. IA local, GPT, Claude e futuros clientes devem usar a mesma semântica/capability; não criar forks por provedor nem exigir screenshot para descobrir controles de apps que o próprio OrdaX possui.

Piloto atual: ORDAX Studio 0.15.1 consolida mapa semântico, snapshot read-only/bounded, Goal Runner observacional e o layout Agentic Studio, sem autoridade, sem valores digitados e sem executor local paralelo. O Runtime já possui `browser.snapshot/click/type/screenshot` e `computer.screenshot/windows/focus_window/click/mouse_move/drag/scroll/type/hotkey/launch_app`; o próximo contrato pertence ao owner Runtime e deve expor snapshot semântico vivo do app por canal autenticado antes de ações semânticas. Ações semânticas, receipts de mutação, evidência visual atestada e promoção do padrão ao App SDK ficam condicionados a essas provas.

Plano, benchmark Codex, ownership, fases e critérios de paridade: [docs/AGENTIC-APP-TESTING.md](docs/AGENTIC-APP-TESTING.md). Não declarar “igual ao Codex” até os gates objetivos desse documento passarem no mesmo build.

## Recorte de produto Studio Web (MVP-04)

Reconciliado em 2026-10-09: a entrega Web/telefone prioriza o controle **autorizado** de um PC online, sem criar um segundo Runtime, banco de arquivos ou serviços de IA no Studio. O escopo atual, a distinção entre cliente Web e agente mobile, as dependências cloud e os critérios de aceitação ficam exclusivamente em [docs/STUDIO-WEB-INTEGRATION.md](docs/STUDIO-WEB-INTEGRATION.md). Os incrementos históricos abaixo documentam fontes e testes anteriores, sem constituir autoridade para ativar produção ou reinterpretar estado atual.


## Incremento — presença canônica do dispositivo para o plugin (2026-10-09)

Continuidade MVP-04/Studio: [Platform PR 114](https://github.com/ordaxsystems/ordax-platform/pull/114), source `0c85bf2`, adiciona a rota HTTP de presença online/offline autenticada pela credencial do dispositivo e delegada aos RPCs PostgreSQL existentes. Preserva coalescência, rejeita metadados de autoridade forjados e falha sem fallback/repetição. Owner Platform; Runtime mantém o heartbeat e a execução. A rota está ligada no source do Worker, mas o Runtime atual ainda usa WebSocket legado e não a chama; presença não comprova canal de execução ou grants. Apps permanece 0.14.1, sem cópia de Identity, grants, fila, presença ou loop. 95 testes Node, 175 Python em arquivo Git com LF canônico e Wrangler dry-run passaram; os três checks remotos da PR passaram no mesmo source. [Contrato, riscos e aceite](docs/STUDIO-WEB-INTEGRATION.md). Runtime PR 65 e Platform PR 113 já mescladas; remotos revistos e OS `1dcf620` preservado. Migração do consumidor, E2E de conta/dispositivo e ativação seguem pendentes; gate Cloudflare continua bloqueado por sete dependências. Piso MVP: 13 candidatos não assinados, 7 bloqueios, 0 instalações públicas verificadas.

## Incremento — recuperação de tarefas no owner Runtime (2026-10-09)

Continuidade MVP-04/Studio solicitada: [Runtime PR 65](https://github.com/ordaxsystems/ordax-runtime/pull/65), source `fd72a79`, valida ID/estado no cliente existente, conserva tarefas após falhas e expiração da espera e oferece consulta MCP sem repetir POST. Exceção/streams e identificação de versão do pacote foram corrigidos; não cria fila, grants, Memory, pairing ou executor paralelo. Runtime candidato 0.4.5; Apps permanece 0.14.1, sem alteração de UI/SDK/instalação neste computador. Suíte local Runtime: 166 testes, quatro pulados; 57 de pacote/host; wheel/compilação verificados. CI remoto passou contratos (166, um pulado), mínimo SDK (39), pacote, build e instalação/upgrade Windows efêmera; publicação de release pulada. Platform PR 112 já mesclada; handoff isolado na [PR 113](https://github.com/ordaxsystems/ordax-platform/pull/113), baseado no main `eb3cce6`, com CI verde. Remotos Apps/Platform/Runtime conferidos; OS avançou até `1dcf620` e o trabalho paralelo foi preservado. [Contratos, risco e aceite](docs/STUDIO-WEB-INTEGRATION.md). Migração canônica, distribuição e E2E real continuam pendentes; piso MVP mantém 13 candidatos não assinados, 7 bloqueios e nenhuma instalação pública verificada.

## Dependência — migração do plugin e acompanhamento de tarefas (2026-10-09)

MVP-04, continuidade solicitada: Platform prepara a mesma camada de leitura OAuth para dispositivos e status de requests, vinculada ao usuário/cliente exato e aos RPCs PostgreSQL existentes. As rotas atuais continuam legadas e o Runtime auditado ainda espera outro envelope; vínculo UUID/slug, consumidor, grants, queue/audit e proteção contra replay precisam migrar juntos. Owner Platform/Runtime; Apps registra a dependência sem criar Identity/execução ou mudar a versão 0.14.1. [Estado e critérios](docs/STUDIO-WEB-INTEGRATION.md), [source no owner Platform](https://github.com/ordaxsystems/ordax-platform/pull/112). Remoto OS 90f3549 preservado. Piso auditado: 13 candidatos não assinados, 7 bloqueios, 0 instalações públicas verificadas; source/CI não removem os gates de produção.

## Incremento — disponibilidade remota do Studio (2026-10-09)

MVP-04, continuidade solicitada: candidato 0.14.1 preserva nome/presença do Product, separa plataforma conectada de dispositivo informado online/offline/desconhecido e revalida antes de envios. Offline, remoção e falha de consulta bloqueiam POST sem repetir ações aceitas. Owner Apps; projeção do plugin pertence a Platform. Remotos consultados e PR OS 1546 do outro chat preservada. [Contratos, riscos, aceite e dependências reais Web/nuvem](docs/STUDIO-WEB-INTEGRATION.md). Não entrega executor GitHub/Cloudflare, sync global, composição Web, assinatura ou ativação; piso mantém 13 candidatos não assinados, 7 bloqueios, 0 instalações públicas verificadas.

## Incremento — navegação responsiva do Studio (2026-10-09)

MVP-04/Studio, exceção solicitada explicitamente para implementar o conceito aprovado: candidato 0.14.0 abre a conversa como entrada principal e separa Continuar, Projetos e visão do projeto. A mesma fonte oferece navegação inferior no mobile, contexto/rascunhos preservados, busca e preview em tela inteira ou lado a lado. A geometria nativa segue os slots DOM e oculta superfícies sob diálogos/navegação. Owner Apps; Runtime, Platform, SDK 1.12.0 e gates mantidos. [Escopo, risco, aceite e dependência real do OS Web](docs/STUDIO-RESPONSIVE-NAVIGATION.md), [provas](apps/studio/conversation/VERIFICATION.md). O painel OS não foi substituído por uma cópia da UI: composição verificada e adapter de conversas continuam pendentes. Auditor MVP: 13 candidatos não assinados, 7 bloqueados e 0 instalações públicas verificadas.

## Incremento comprovado — transporte Web do Studio (2026-10-09)

Continuidade explicitamente solicitada, MVP-04/Studio: candidato 0.13.3 valida o protocolo SSE, prazo de conexão/inatividade, confirmação terminal e eventos JSON/UTF-8; libera leitor/timers mesmo após cancelamento travado. Erro, EOF e perda de comunicação não repetem POST nem anunciam conclusão. Keepalive conserva gerações longas; recuperação consulta a mesma sessão. Owner Apps para cliente/parser; Runtime, Platform, SDK/grants e gates de entrega intactos. [Critérios, risco e pendências reais](docs/STUDIO-WEB-INTEGRATION.md), [provas](apps/studio/conversation/VERIFICATION.md). A revisão mobile do painel OS está na PR ordax-os#1532; a interface completa ainda não foi composta no OS Web.

## Incremento comprovado — disponibilidade Web e recuperação de abertura do Studio (2026-10-09)

Solicitação explícita do usuário, MVP-04/Studio: candidato 0.13.2 rejeita transporte ausente/HTML/JSON inválido, consulta estado antes dos rascunhos e só libera ações após inicialização. Retry explícito é serializado e conserva a sessão existente. O OS recebeu acesso Studio na navegação e apresentação honesta do painel de host. Isso ainda não integra a interface completa no OS Web: entrega canônica, adapter de conversas e preview continuam pendentes, com owners e critérios em [STUDIO-WEB-INTEGRATION.md](docs/STUDIO-WEB-INTEGRATION.md). Não foi criada outra fonte de Studio, Memory ou execução, nem habilitada instalação/produção.


## Incremento comprovado — recuperação de áudio do Studio (2026-10-09)

Solicitação explícita do usuário, exceção à rodada geral de polimento, MVP-04/Studio: candidato 0.13.1 corrige espera indefinida de áudio, perda do controle de encerramento ao recarregar, snapshots atrasados e resposta IPC perdida após início. Host publica estado/revisão, aplica prazo de 10 segundos por início/encerramento e conserva bloqueio quando não consegue provar saída. Cancelar durante início não repete voz nem aceita confirmação atrasada. UI recuperada não importa ditado sem sua revisão original.

Owner Apps para UX/candidato; contratos e autoridade Runtime/Platform/SDK preservados. 132 unitários, 35 cenários nativos, 25 preview/áudio/exclusão, 27 Python, 20 Node avançados, 5 host bridge e 8 distribuição passaram; pacote portátil conferido com 141 hashes/65 cópias de fonte. [Owner, riscos, aceite e recuperação](docs/STUDIO-AUDIO-RECOVERY.md), [evidências e limites de conta/hardware/distribuição](apps/studio/conversation/VERIFICATION.md). Piso MVP verificado: 13 candidatos não assinados, 7 bloqueios e 0 instalações públicas verificadas. Atualização da fonte remota pela PR 195; sem mesclagem, assinatura, publicação ou ativação de produção.

## Incremento comprovado — conversa Web principal e proteção de modo (2026-10-09)

Solicitação explícita do usuário, exceção à rodada geral de polimento, MVP-04/Studio: candidato local 0.13.0 abre novas conversas na sessão ChatGPT Web à esquerda, com preview fixo à direita; Studio · beta é a alternativa experimental. Compositor novo seleciona Chat apenas por controle público identificado e verifica o resultado. Modo desconhecido/Work/Codex bloqueia envio automatizado e início de áudio pelo Studio, incluindo mudança de modo antes do clique. Cota/modo são visíveis; modelos/raciocínio abrem controles observados da conta, sem catálogo fabricado. Falha ao iniciar áudio só libera o estado local após confirmar o encerramento; se a saída falhar, Encerrar continua disponível sem repetir o início.

Owner Apps para UX; host oficial/execução Runtime e plugin Platform preservam contratos/grants. 128 testes unitários, 35 cenários nativos, 19 preview/áudio/exclusão, 27 Python, 20 Node avançados, 5 host bridge e 8 de distribuição passaram. Candidato portátil conferido com 141 hashes/65 cópias de fonte. Fonte/conta real continuam estados separados: a sessão Free inspecionada não expôs seletor Chat/Work; sem identificação, automação bloqueada. Chat não é ilimitado nem promessa de “zero tokens”; envio manual no Web continua sob controle do usuário. [Política, aceite e limitações](docs/STUDIO-CHAT-MODE-SAFETY.md), [provas](apps/studio/conversation/VERIFICATION.md). CI remoto será acompanhado pela PR; não se anuncia promoção, assinatura, conta real, hardware ou paridade OS. Os 20 alvos mantêm 13 candidatos não assinados, 7 bloqueios e 0 instalações públicas verificadas.

## Incremento comprovado — atividade, contexto e recuperação do Studio (2026-10-09)

Solicitação explícita do usuário, exceção à rodada geral de polimento, MVP-04/Studio: candidato local 0.12.0 oferece Atividade por projeto/dispositivo, pendências visíveis, recibo copiável sem conteúdo privado e acesso direto ao contexto com fonte/horário/recibo antes do anexo ao rascunho. Corrige publicação de resultado/revisão antes da persistência, valida request/action/project, recupera ACK por consulta sem repetir POST e aplica espera crescente após falha de acompanhamento. Journals críticos danificados/perdidos bloqueiam envio, preservando evidência inclusive após reinício; backups anteriores não são promovidos silenciosamente.

124 unitários, 34 cenários Electron nativos e 17 de preview/áudio/exclusão passaram; checks de contratos/distribuição e pacote local 0.12.0 estão registrados nas [provas](apps/studio/conversation/VERIFICATION.md). Personal Jarvis, Letta, Pipecat/LiveKit e demais referências foram avaliados sem incorporar código/dependências externas. OS remoto foi consultado: Memory/Intelligence mantêm ownership, captura automática de projeto/sessão e adapters externos não foram habilitados. ChatGPT Web permanece transporte escolhido. [Referências, licenças, owner, riscos, aceite e próximos contratos](docs/STUDIO-ASSISTANT-REFERENCES.md). Não houve alteração de serviço remoto, mudança de SDK pin, execução real de dispositivo ou promoção de release; piso MVP continua 13 candidatos não assinados, 7 bloqueios e 0 instalações públicas verificadas.

## Incremento comprovado — áudio e exclusão de conversas (2026-10-09)

Solicitação explícita do usuário, exceção à rodada geral de polimento, MVP-04/Studio: candidato local 0.11.0 oferece menu por conversa na lateral, exclusão local ou também no ChatGPT com confirmação e journal anterior ao clique irreversível. Erros/estados incertos não repetem exclusão; falha de disco preserva histórico, rascunho e nome. Renomear/mover/excluir pela lateral não exige abrir a conversa alvo.

Leitura de respostas usa somente voz local disponível. Ditado/voz abrem controles públicos da mesma sessão ChatGPT na área de conversa, com preview preservado. Ditado volta para revisão e só limpa o Web após cópia durável; microfone exige ação/consentimento, com isolamento de frame/origem e encerramento ao recarregar/perder a UI. 112 testes unitários, 31 cenários Electron de compatibilidade e 17 de preview/áudio/exclusão passaram; regressão avançada 20 Node, 17 unittest e 10 boundary. Workspace/AI/actions e piso MVP passaram. Não houve exclusão na conta real, captura de áudio real, instalação/deploy do plugin ou mudança de autoridade. [Owner, contratos, riscos e aceite](docs/STUDIO-VOICE-CONVERSATION-ACTIONS.md), [provas](apps/studio/conversation/VERIFICATION.md). Gates de instalação oficial/produção e dependências Runtime/Platform permanecem intactos.

## Incremento comprovado — projetos e cadastro do plugin Studio (2026-10-09)

Solicitação explícita do usuário, exceção à rodada geral de polimento, MVP-04/Studio: candidato local 0.10.0 separa Criar projeto/Abrir projeto em diálogo compacto; criação deriva pasta e envia uma ação tipada, importação pede somente pasta relativa e vínculo exige catálogo autorizado. Cliques duplos não duplicam criação. Correção de concorrência drena observação anterior antes de abrir um novo compositor Web.

Diagnóstico sem login do **plugin ORDAX Studio** confirmou disponibilidade/OAuth/DCR e drift do issuer publicado. Cadastro assistido preenche campos públicos na sessão Web à esquerda, preserva edição do usuário e não conclui login, consentimento ou instalação. 97 unitários e 44 cenários Electron; no owner Platform, 35 testes MCP/OAuth e 18 de pacote/grants/anotações. Não foi liberada execução anônima nem mudado o serviço remoto. Sessão Product real, teste de ferramenta em dispositivo e instalação na conta seguem sem prova; picker externo/GitHub/preview automático dependem dos owners. [Provas e limites](docs/STUDIO-PLUGIN-TESTING.md). Gates de assinatura/publicação/produção intactos; continuam 13 candidatos MVP e nenhuma instalação pública verificada.

## Incremento comprovado — entrada e projetos no Studio (2026-10-09)

Solicitação explícita do usuário, MVP-04/Studio: candidato local 0.9.0 abre em Início sem selecionar conversa/projeto; entrar no projeto mostra visão geral e preview, sem enviar mensagem nem selecionar o último chat. Notas do projeto são contexto opcional e visível no primeiro envio, dentro dos limites existentes. A ponte corrigiu envio multilinha e continua bloqueando mudança no rascunho preparado.

Cliente/UX de criação e importação usam os contratos públicos já existentes `workspace.project_create`/`workspace.bind_project`, após revisão, por Product REST; vínculo local exige catálogo confirmado. Execução real requer sessão/grants do Runtime. Seleção de pasta externa, clone GitHub, recuperação automática de contexto canônico e provisionamento do preview continuam dependências dos owners, sem execução alternativa via paths/shell. Ownership, riscos, critérios e handoff em [STUDIO-PROJECT-ONBOARDING.md](docs/STUDIO-PROJECT-ONBOARDING.md); provas em [VERIFICATION.md](apps/studio/conversation/VERIFICATION.md). Os 20 alvos permanecem com 13 candidatos não assinados, 7 bloqueios e nenhuma instalação pública verificada; pacote local não autoriza distribuição/produção.

## Incremento comprovado — navegador e preview responsivo do Studio (2026-10-09)

Por solicitação explícita do usuário, MVP-04/Studio recebe candidato local 0.8.0: entrar em um projeto sincroniza seu endereço de preview; o painel oferece navegador manual separado, voltar/avançar/host e retorno ao preview preservado. Desktop/tablet/celular, rotação e escala usam viewport CSS real. Trocar projeto fecha o navegador anterior e retorna ao preview atual. Nenhuma automação de browser ou execução de servidor foi acrescentada à autoridade do app.

Owner Apps para UX/source, Runtime para host oficial/execução e plataforma para contratos/lifecycle. O pacote Windows local inclui Electron/Chromium; não inclui todo o ORDAX Runtime nem instala dependências dos projetos. Integração OS/instalador oficial e provisionamento seguem pendentes, detalhados em [STUDIO-PREVIEW-DEPENDENCIES.md](docs/STUDIO-PREVIEW-DEPENDENCIES.md). Evidências em [VERIFICATION.md](apps/studio/conversation/VERIFICATION.md); candidato local não promove release.

## Incremento comprovado — preview fixo no Studio (2026-10-09)

Por solicitação explícita do usuário, MVP-04/Studio recebe o candidato local 0.7.0: preview visual fixo à direita, endereço persistido por projeto e ChatGPT Web como alternativa na área esquerda, preservando sessão/conversa/rascunho. O preview usa view isolada sem preload/Node/IPC, não compartilha cookies do ChatGPT e bloqueia navegação para outras origens. Falhas não exibem conteúdo antigo. UI Apps, host/execução Runtime e Product/plugin Platform mantêm ownership separado.

**Dependência confirmada:** o Runtime local tem start/stop, mas seu gateway Product e a Platform expõem somente `project.preview_status`; a resposta Product remove a URL. O candidato carrega um endereço configurado de servidor já ativo; não provisiona host nem contorna grants via terminal. O próximo contrato necessário e seus critérios de aceite estão em [STUDIO-PREVIEW-HANDOFF.md](docs/STUDIO-PREVIEW-HANDOFF.md). Evidências em [VERIFICATION.md](apps/studio/conversation/VERIFICATION.md); publicação, integração no host oficial, conta real e paridade integral continuam pendentes.

## Incremento comprovado — conversas por projeto no Studio (2026-10-09)

Por solicitação explícita do usuário, MVP-04/Studio recebe o candidato local 0.6.1 em `apps/studio/conversation`: lateral de projetos, Sem projeto, busca restrita ao agrupamento, conversas e rascunhos por projeto, mover conversas, renomear/remover grupos sem excluir chats. Histórico schema 2 é preservado em Sem projeto; schema 3 registra projetos e vínculos opcionais de dispositivo/projeto. As operações de organização exigem persistência e desfazem mudanças em memória em caso de falha. Não cria Projects no ChatGPT nem duplica o serviço global Projects do OS.

O vínculo com arquivos parte de `projects.list` observado no Product API autorizado; não cria grants. Troca de contexto com edição/continuidade pendente é bloqueada. Owner Apps para UI/histórico local, Runtime para execução/host oficial e Platform para plugin. Evidências e comandos em [VERIFICATION.md](apps/studio/conversation/VERIFICATION.md). Distribuição local continua sem assinatura/publicação; paridade integral do workspace avançado e ativação oficial permanecem pendentes.

> **LEITURA PRIORITÁRIA EM TODA ANÁLISE, PLANEJAMENTO OU IMPLEMENTAÇÃO DE `ordax-apps`.**
> Este é o plano de produto e de execução; **não** substitui os contratos, os locks, os manifests, o CI nem as políticas de trust canônicas. A palavra "urgente" indica prioridade de leitura e triagem, não permissão para ignorar gates.

| Campo | Valor |
| --- | --- |
| Atualização inicial | 2026-10-08 |
| Estado | **PROPOSTA / ROADMAP VIVO** — execução condicionada a evidências e aprovação técnica |
| Repositório canônico dos apps | `ordaxsystems/ordax-apps` |
| Horizonte | 0–30, 31–90 e 91–180 dias, **relativos ao início efetivo do ciclo**, não compromissos de entrega |
| Objetivo | Apps first-party úteis, integrados, seguros, portáteis e distribuíveis, com extensões open source avaliadas caso a caso |
| Responsabilidade | Produto dos apps aqui; serviços centrais e autoridade permanecem nos owners definidos abaixo |
| Regra de leitura | Ler este arquivo **junto com** `README.md`, `HANDOFF.md`, `apps/README.md` e os contratos pertinentes antes de alterar código |

## PRIORIDADE ATUAL — MVP MÍNIMO PARA TODOS ANTES DO POLIMENTO

**Decisão operacional (2026-10-08):** fechar o mínimo comum de **todos os 20 alvos** antes de retomar ciclos de melhoria detalhada de cada app. A fonte única continua `ordax-apps.workspace.json`, e a elegibilidade de Store já pertence a `tools/app-package/catalog_inventory.py`. A auditoria integrada `tools/verify_mvp_app_minimum.py` apenas cruza essas fontes, aplica piso mínimo de 13 candidatos existentes e relata explicitamente os alvos bloqueados. **Não publica, instala nem habilita apps.**

**Primeira linha de execução:** priorizar source/cutover/metadata/compatibility/entrypoint/package verificável para cada app elegível e preservar Studio como caso de distribuição próprio. **Segunda linha:** encaminhar os releases pelas rotas assinadas já previstas na plataforma, não recriar o instalador da Store. **Terceira:** atualizações e polimento por app, exceto falhas de segurança ou perda de dados que continuam P0.

**Documento executável:** [MVP MÍNIMO — todos os aplicativos](docs/MVP-MINIMO-TODOS-APPS.md). O Store candidate unsigned não autoriza instalação; as políticas MVP/Stable, catálogo verificado e lifecycle de produção pertencem ao OrdaX OS.

## Trilho empresarial compartilhado — fundação Financeiro (08/10/2026)

A solicitação de reutilizar aplicativos genéricos em centenas de nichos
(Pizzaria, Impressão 3D, Varejo etc.) **não cria apps por profissão**.
`apps/finance/src/domain/ledger.mjs` inicia a implementação do domínio de
fluxo de caixa, com centavos inteiros, histórico imutável, escopo declarado e
testes de revisão/estorno. O source é preparação **não distribuível**, pois
não possui manifesto, runtime, compatibilidade ou dados persistentes.

**Bloqueio externo verificável:** `ordax.app-data/1` publicado atualmente
suporta `ownerScope=device`, não autoriza dados financeiros multiempresa.
A escrita e o lançamento de Finanças, Vendas ou Estoque ficam bloqueados
até existir um port público empresarial por owner/Space com grants,
persistência transacional e prova de isolamento/revogação. Não criar
App Data paralelo, autenticação ad hoc, nem substituir o próximo marco de
20 apps do MVP por candidatos inventados. Os 20 alvos existentes e o piso
de 13 candidatos não mudam nesta etapa.

SSOT técnico e próximos gates: [`apps/finance/README.md`](apps/finance/README.md)
e [`docs/BUSINESS-APPS-DOMAINS.md`](docs/BUSINESS-APPS-DOMAINS.md).
Os domínios de Vendas (pedidos e transições) e Estoque (movimentos físicos,
quantidade não negativa e estornos) também têm source e testes reais, mas
permanecem não distribuíveis até haver App Data por owner/Space.
O aplicativo de Vendas deverá ser proprietário de pedidos; Estoque, de
movimentações de quantidade; Finanças, de movimentos financeiros. A
integração futura será mediada por actions/eventos idempotentes do SDK,
não pela cópia de dados entre apps ou Profiles.

## 1. Decisão de produto

**Criar experiências OrdaX próprias sempre que a integração profunda ao sistema for o diferencial.** Reutilizar bibliotecas, protocolos e serviços open source quando reduzirem custo e risco, sem copiar marca, UX proprietária, código incompatível ou criar uma segunda autoridade da plataforma.

O objetivo não é acumular ícones: é construir fluxos em que **Arquivos → Pesquisa → Notas → Projetos → Studio → Automação** compartilhem contexto autorizado, formatos e ações tipadas. O OrdaX Intelligence pode descobrir as capacidades dos apps por manifests, mas **conhecer uma ação não significa poder executá-la**.

### Resultados esperados

1. Aplicativos úteis e acessíveis, inclusive sem IA e quando offline for viável.
2. Experiência coerente em OrdaX OS; Studio também mantém alvo Windows pelo mesmo source portátil.
3. Integração por App SDK público, grants opacos, ações tipadas e confirmação quando aplicável.
4. Distribuição verificável e reversível, sem poder de instalação na Store UI.
5. Ecossistema extensível a apps de terceiros sem privilégio especial para first-party.
6. Decisões de build/integrate/fork registradas com licença, custo, segurança e manutenção.

## 2. Estado real de partida — não confundir source com disponibilidade

O workspace (`ordax-apps.workspace.json`) declara **20 alvos first-party**. Em 2026-10-08, a triagem do repositório encontrou **14 diretórios com `app.json`**:

| App | ID | Estado de partida |
| --- | --- | --- |
| ORDAX Studio | `studio` | Source portátil canônico; preservar boundary OS/Windows/provider-neutral |
| Notas | `notes` | Source canônico; **ativação de distribuição em produção bloqueada** por trust/publicação |
| Calculadora | `calculator` | Suíte básica implementada; validar readiness de release |
| Relógio | `clock` | Foreground timer/cronômetro; background aguarda scheduling público |
| Conversor | `converter` | Básico implementado; conversão cambial requer fonte atual |
| Calendário | `calendar` | Local/read-only; escrita de eventos depende de contratos |
| Visualizador de Texto | `text-viewer` | Viewer básico implementado |
| Visualizador de Imagens | `image-viewer` | Viewer básico implementado |
| Reprodutor de Mídia | `media-player` | Preview público bounded; evolução condicionada a grants |
| Visualizador PDF | `pdf-viewer` | Preview público bounded; edição ainda não comprovada |
| Desenho | `paint` | Canvas e exportação PNG; escrita no File Space aguarda write grant |
| Cores | `colors` | Utilitário básico |
| Mapa de Caracteres | `character-map` | Utilitário básico |
| Ferramentas | `toolbox` | UUID, senhas, SHA-256 de texto, Base64 e URL encode/decode |

**Seis alvos no workspace sem `app.json` confirmado nesta triagem:** `files`, `internet`, `assistant`, `projects`, `activity` e `network`. São alvos/candidatos, **não** releases prontas. Antes de iniciar qualquer um, pesquisar se existe implementação autoritativa, PR em curso ou boundary correspondente no owner correto.

**Superfícies estruturais fora deste repositório:** `store`, `settings`, `account` e `system`. Não recriar esses serviços como apps removíveis.

**Owners canônicos atuais (corrigidos; use `repository-ownership.json` para a autoridade vigente):**

- Apps first-party: `ordaxsystems/ordax-apps`.
- OS/core, host Native, serviços e lifecycle sistêmico: `ordaxsystems/ordax-os`.
- Intelligence portátil: `ordaxsystems/ordax-intelligence`, consumido pelo OS conforme o lock/cutover vigente.
- Windows Runtime/Device Host/Computer Control: `ordaxsystems/ordax-runtime`.
- Control Plane, Product MCP, grants remotos e conectores: `ordaxsystems/ordax-platform`.
- Surface visual: `ordaxsystems/ordax-surface`; Desktop host/packaging: `ordaxsystems/ordax-desktop`.

## 3. Restrições inegociáveis

- **Uma fonte de verdade por app**; proibir implementações autoritativas duplicadas entre repositórios.
- Apps consomem **somente contratos públicos e versionados**. Não importar `system/services/*`, não duplicar Identity, Memory global, sync, permissões, updater, signing, device pairing ou provider credentials.
- `ai/manifest.json` é `authority=none` e `declarative-only`. `actions/manifest.json` é `proposal-only`; não há execução direta pelo modelo/app. Grants, Action Gateway, policy, confirmação e receipts pertencem às fronteiras autorizadas.
- Não passar raw paths, shell/argv, tokens, segredos ou chamadas genéricas de device como substitutos de resource grants opacos.
- Source cutover, package candidate, catálogo, publicação e ativação são **gates separados**.
- A Store apresenta/discover; **não instala, assina nem decide versões**.
- Uninstall de app e exclusão de App Data são operações distintas.
- Nenhum app é considerado concluído apenas por ter manifesto, ícone, demo ou CI isolado.
- Não desbloquear Notes por chaves de produção geradas em chat/CI, relaxamento de trust ou permissão artificial.
- Studio é **provider-neutral**: ChatGPT, Codex, Claude, Gemini, Grok, modelos locais e futuros clientes são conectores, não forks do Studio.

Referências vinculantes: `HANDOFF.md`, `apps/README.md`, `docs/APP-INTELLIGENCE.md`, `docs/STUDIO-BOUNDARY.md`, `docs/BASIC-APPS.md` e os locks/migrations pertinentes.

## 4. Como priorizar e decidir

### Classificação

- **P0 — Fundação / desbloqueio:** dependência de segurança ou UX básica sem a qual outras propostas ficam artificiais.
- **P1 — Produto conectado:** valor alto após os ports/grants essenciais estarem disponíveis.
- **P2 — Expansão:** capacidades avançadas, integração complexa ou valor ainda não validado.
- **P3 — Exploração:** pesquisa, protótipos isolados, sem compromisso de produto.

Para comparar propostas, pontuar de 1 a 5: **valor ao usuário (30%) + sinergia entre apps (25%) + viabilidade (15%) + prontidão dos contratos (15%) + risco operacional/licença invertido (15%)**. Revisar com evidência de uso e não confundir pontuação com autorização de implementação.

### Build, integrate ou fork

| Estratégia | Usar quando | Condições |
| --- | --- | --- |
| **BUILD (preferência para UX first-party)** | Files, Assistant, Projects, Research, Flow, Activity e experiência integrada | MVP pequeno, App SDK público, sem recriar serviços de sistema |
| **INTEGRATE** | Motor de IA local, protocolos de sync/transfer, formatos, parsing, mídia | Interface/adapters tipados; licença, segurança, SBOM e compatibilidade revisados |
| **FORK** | Projeto maduro supre necessidade quase integral e manutenção é sustentável | Decisão formal; obrigações de licença, branding, updates, CVEs e upstream ownership |
| **REFERÊNCIA DE PRODUTO** | UX/funcionalidades úteis mas código/licença/arquitetura não servem | Implementação original, sem copiar código ou identidade visual |

## 5. Backlog mestre — ordem técnica sugerida

**Regra:** os itens P0 de segurança e contratos vêm antes da ativação/integração dependente. Desenvolvimento visual pode ocorrer em paralelo em mocks, sem alegar funcionalidade final.

| Ordem | Prioridade | Entrega | Owner de produto | Dependência crítica | Esforço inicial |
| --- | --- | --- | --- | --- | --- |
| G0 | P0 | Inventário real, matriz de contratos e readiness dos 14 apps | Apps + owners externos | CI, App SDK e estado dos locks | M |
| G1 | P0 | Trust/publicação/lifecycle de produção de Notes (gate operacional) | **Plataforma / operador**, não app | Trust anchor, autorização de publicação/ativação | Externo/bloqueado |
| 01 | P0 | `files` — OrdaX Arquivos | Apps | File Space read/list e write grants tipados | L |
| 02 | P0 | `internet` — navegador/pesquisa web | Apps | Host webview seguro, rede autorizada, isolamento | L |
| 03 | P0 | `assistant` — OrdaX Assistant | Apps (UI) + Intelligence (plataforma) | Catálogo semântico, proposals, confirmação | L |
| 04 | P0 | Qualidade/integração de `studio` e `notes` | Apps | SDK pinado, adapters, trust/lifecycle | M |
| 05 | P1 | `projects` — OrdaX Projects | Apps | Spaces/Projects públicos e grants de recursos | M/L |
| 06 | P1 | OrdaX Research — novo app candidato | Apps | Internet + arquivos/notas autorizados | M |
| 07 | P1 | OrdaX Flow — novo app candidato | Apps (editor) + Action Gateway (plataforma) | Actions tipadas, confirmação, receipts, scheduling | L |
| 08 | P1 | `network` / OrdaX Connect | Apps (UX) + Runtime/Control Plane | Pairing, rede e transferência autorizados | L |
| 09 | P1 | `activity` / Timeline | Apps (UX) + plataforma | Eventos auditáveis, retenção e privacidade | M |
| 10 | P1 | Notes + PDF + Files: documentos pesquisáveis | Apps | Indexação autorizada, parsing, resource grants | M |
| 11 | P2 | App Forge como **modo do Studio** | Studio | Templates, validação SDK, preview/sandbox | L |
| 12 | P2 | Brain como **experiência do Assistant/Research** | Apps (UI) + Memory (plataforma) | Busca autorizada, provenance e consentimento | L |
| 13 | P2 | Media Library + compartilhamento local | Apps | Media preview, storage/network grants | M/L |
| 14 | P2 | Calendário com eventos/alarme | `calendar`/`clock` | Persistência, notifications e scheduling | M |
| 15 | P2 | Capture/Recorder/ZIP/Clipboard | Apps | Brokers públicos específicos, I/O bounded | L |
| 16 | P3 | Design avançado, e-mail, contatos, mapas, clima | Apps/conectores | OAuth, dados sensíveis, geodados, licensing | L/XL |

**Não criar novos apps separados por conveniência:** `Brain` não substitui Memory global; `Flow` não vira executor; `Connect` não duplica sync/pairing; `Timeline` não vira sistema de auditoria; `App Forge` deve começar como funcionalidade do Studio; `Documents` começa como fluxo Files/PDF/Notes.

## 6. MVPs com escopo, dependências e critérios de aceite

### MVP-01 — OrdaX Arquivos (`files`, P0)
**Problema:** navegar, organizar e abrir recursos sem revelar paths físicos. **MVP:** listar Spaces/arquivos, buscar por nome, visualizar metadados, abrir com app compatível, criar pasta/renomear/mover/excluir **somente onde existir grant público apropriado**. **Dependências:** File Space, resource IDs/grants opacos, picker, file associations, confirmação para efeitos destrutivos. **Aceite:** nenhuma operação usa path bruto/endpoint privado; isolamento por Space; deny/expired/revoked grant testados; offline/local onde suportado; rollback preserva dados.

### MVP-02 — OrdaX Internet (`internet`, P0)
**Problema:** acesso web e pesquisas seguras. **MVP:** abas, favoritos, histórico local com exclusão, busca, downloads via broker, abrir URL por ação do usuário. **Estratégia:** integrar motor/webview mantido e isolado via host público, **não construir browser engine do zero**. **Dependências:** rede, sandbox, URL/download/file grants, política de cookies e sites não confiáveis. **Aceite:** nenhum conteúdo web consegue invocar actions privilegiadas; bloqueio de esquemas perigosos; downloads mediados; privacidade e limpeza de dados comprovadas.

### MVP-03 — OrdaX Assistant (`assistant`, P0)
**Problema:** acessar funções dos apps sem aprender comandos específicos. **MVP:** chat, descoberta de intents instalados, respostas com origem, seleção de provider (incluindo local quando disponível), propostas de ação com confirmação explícita. **Dependências:** Intelligence, manifests, Action Gateway, grants, receipts. **Aceite:** sem execução por texto livre; mudança de provider não muda autoridade; intent inexistente ou app não instalado falha fechado; controles de histórico e consentimento.

### MVP-04 — Studio + Notes confiáveis (P0)
**Problema:** fortalecer apps existentes antes de expandir. **MVP:** conformance de SDK, testes de actions, UX de erros/grants e distribuição por alvo; manter Studio portátil em OS/Windows. **Dependências:** App SDK global 1.12.0 e locks específicos; Notes mantém baseline próprio 1.6.0 até migração comprovada. **Aceite:** CI, paridade de adapters, install/reinstall/rollback e nenhum bypass de trust; produção de Notes permanece bloqueada até a cerimônia operacional canônica.

### MVP-05 — OrdaX Projects (`projects`, P1)
**Problema:** organizar trabalho multiapp. **MVP:** visão de projetos, vínculos a arquivos/notas, tarefas simples, atividade do projeto e abertura contextual no Studio. **Dependências:** Spaces/Projects públicos, referências estáveis e grants. **Aceite:** app não implementa um segundo serviço global de Projects; referências revogadas desaparecem/falham com segurança; colaboração/sync só com contrato publicado.

### MVP-06 — OrdaX Research (novo candidato, P1)
**Problema:** pesquisa fragmentada e sem rastreabilidade. **MVP:** perguntas, coleta de fontes via conector de rede autorizado, notas de leitura, citações/URLs, comparação e exportação para Notes/Projects. **Dependências:** Internet, storage autorizado, provedor de IA opcional. **Aceite:** distinguir citação, inferência e conteúdo gerado; registrar data e origem; bloquear prompt injection como instrução operacional; funcionar parcialmente sem IA.

### MVP-07 — OrdaX Flow (novo candidato, P1)
**Problema:** tarefas repetitivas entre apps. **MVP:** editor de fluxo com gatilho manual, sequência de actions tipadas, dry-run, confirmação, histórico de execução e cancelamento. **Dependências:** registry de capabilities, Action Gateway, grants, receipts; gatilhos temporizados apenas com scheduling público. **Aceite:** nenhum executor próprio/daemon oculto; replay e idempotência; operações destrutivas confirmadas; revogação interrompe próximas etapas.

### MVP-08 — OrdaX Connect (`network`, P1)
**Problema:** mover recursos entre dispositivos. **MVP:** descobrir dispositivos pareados, enviar/receber arquivo com confirmação, status e falhas recuperáveis. **Dependências:** pairing e device policy no Runtime/Control Plane; transporte seguro; file grants. **Aceite:** não reinventar trust/sync; nenhuma transferência sem consentimento; isolamento por dispositivo e logs mínimos; testar rede indisponível.

### MVP-09 — OrdaX Timeline (`activity`, P1)
**Problema:** retomar atividades e entender alterações. **MVP:** feed por app/projeto, filtros, links para recursos ainda autorizados, controles de retenção/pausa/apagamento. **Dependências:** eventos auditáveis expostos pela plataforma. **Aceite:** privacidade por padrão, sem coletar conteúdo secreto, sem rastreamento invisível; acesso ao histórico limitado por actor/Space.

### MVP-10 — Documents (evolução de `files` + `pdf-viewer` + `notes`, P1)
**Problema:** documentos difíceis de consultar. **MVP:** preview, pesquisa textual quando autorizada, metadados, anotações não destrutivas e exportação. **Dependências:** parsing bounded, indexação permission-aware, File Space grants. **Aceite:** não reescrever PDFs originais sem grant; arquivos malformados testados; conteúdo privado não entra em índice global por padrão.

### MVP-11 — OrdaX App Forge (modo de `studio`, P2)
**Problema:** transformar ideias em miniapps seguros. **MVP:** prompt → especificação → template validado → preview isolado → testes → package candidate local. **Dependências:** SDK, schemas, sandbox, validadores de package. **Aceite:** nenhum prompt concede capabilities; package gerado não instala/publica sozinho; código e licenças rastreáveis; templates auditáveis.

### MVP-12 — OrdaX Brain (visão de `assistant`/`research`, P2)
**Problema:** recuperar conhecimento autorizado de vários apps. **MVP:** busca unificada em fontes opt-in, citações, filtro por Space/projeto e esquecimento/remoção por fonte. **Dependências:** Memory/RAG da plataforma, índices com ACL, consentimento. **Aceite:** **não** criar segundo Memory service; resultados respeitam grants atuais; revogação elimina acesso; nenhuma retenção implícita em providers.

### MVP-13 — Media Library (evolução de `media-player`, P2)
**Problema:** biblioteca local pouco navegável. **MVP:** playlists, metadados, capas, reprodução autorizada e retomada. **Dependências:** media preview bounded, acesso por resource grant. **Aceite:** codecs/licenças revisados; sem varredura irrestrita do filesystem; biblioteca separada dos bytes originais.

### MVP-14 — Calendário + Alarmes (`calendar`/`clock`, P2)
**Problema:** agendar compromissos e alertas persistentes. **MVP:** eventos locais, lembretes, timezone e recorrência básica **após** publicação dos contratos. **Dependências:** storage e scheduling/notifications públicos. **Aceite:** sem polling oculto, alarmes de background falsos ou serviços privilegiados no app; DST e revogação testados.

### MVP-15 — Utilidades ampliadas (P2)
**Problema:** tarefas cotidianas de arquivo/captura. **MVP:** ZIP bounded, clipboard com permissão, screenshot/áudio/câmera **apenas para as capacidades com broker publicado**. **Dependências:** I/O binário, clipboard/capture grants, media permissions. **Aceite:** por recurso, sem "acesso total" genérico; cancelamento, limites de tamanho e limpeza de temporários.

### MVP-16 — Ecossistema de extensões (P2/P3)
**Problema:** instalar apps confiáveis sem centralizar todo desenvolvimento no time. **MVP:** documentação do SDK, templates, checklist de compatibilidade, catálogo de candidatos e UX de permissões. **Dependências:** trust, signing/publication, lifecycle do owner de plataforma. **Aceite:** third-party usa os mesmos contratos; Store não vira instalador; publicação exige revisão de provenance/licença e gates de produção.

## 7. Roadmap por ondas e dependências

Os dias abaixo são **janelas de planejamento**, não datas prometidas. Cada onda começa somente quando houver equipe, capacidade e aprovação. O trabalho pode ser paralelo, mas não é permitido saltar gates.

### Onda 0 — Preparação e segurança (dias 0–15)

1. Congelar inventário verificável de apps, owners, versões, testes, APIs públicas e gaps.
2. Revalidar `HANDOFF.md`, locks do SDK, migration de Notes e distribuição de Studio; criar matriz de bloqueios.
3. Definir APIs necessárias para Files (resource grants), Internet (webview/network/download), Assistant (actions), Projects (links) e Flow (receipts).
4. Abrir issues por épico com owner, contrato, teste, dependência, risco e critério de aceite.
5. Confirmar com a plataforma o plano de trust operacional; **não** automatizar assinatura de produção em CI/chat.
6. Estabelecer métricas, testes de boundary, acessibilidade e threat modeling mínimos.

**Gate de saída:** inventário aprovado, owners explícitos, zero nova dependência privada e issues priorizadas.

### Onda 1 — Fundação de apps (dias 16–30)

1. Files: protótipo funcional de navegação/abertura com recursos autorizados; escrita somente se grants existirem.
2. Internet: prova de isolamento do webview/host e política de downloads, antes de UX completa.
3. Assistant: descoberta de manifests e proposals em ambiente de teste; nenhuma execução direta.
4. Studio/Notes: manter CI e lifecycle estáveis; documentação de gaps e UX de permissões.
5. Projects: protótipo somente leitura com links reais, se contrato de Spaces/Projects permitir.

**Gate de saída:** demos testáveis, cenários deny/revoke e CI de integração; **não** declarar release production-ready.

### Onda 2 — Fluxos integrados (dias 31–90)

1. Files + Internet + Assistant: MVPs com testes E2E e degradação segura.
2. Projects: integração real com Notes/Studio e links autorizados.
3. Research: fontes/citações/exportação para Projects/Notes.
4. Flow: editor, dry-run e execução somente por gateway autorizado; se não houver gateway, entregar apenas simulador.
5. Connect: spike técnico de protocolo open source e pairing, sem substituir owner do Runtime.
6. Timeline: protótipo com eventos de teste e privacy review.
7. Executar piloto com usuários e medir sucesso, falhas e revogações.

**Gate de saída:** fluxos ponta a ponta provados, feedback de usuários e riscos classificados; releases apenas após package/trust/lifecycle.

### Onda 3 — Consolidação e ecossistema (dias 91–180)

1. Refinar estabilidade, acessibilidade, localização pt-BR e documentação dos MVPs P0/P1.
2. Evoluir PDF/Notes/Files para Documents; expandir Media quando houver grants.
3. Prototipar App Forge no Studio, sem publicação automática.
4. Prototipar Brain via Memory público, opt-in e filtros de acesso.
5. Habilitar funcionalidades de calendário, alarmes e captura **somente** conforme brokers públicos forem publicados.
6. Publicar guia de terceiros e pipeline de candidates; ativação de produção continua sob trust e operador.
7. Reavaliar P2/P3 com dados de uso, licenças, segurança e capacidade de manutenção.

**Gate de saída:** qualidade comprovada e backlog reordenado; não sacrificar G0 para atingir datas.

### Caminho crítico resumido

`Trust/lifecycle (plataforma) → release verificável`

`File grants → Files → Projects/Documents → Research/Brain`

`Network/webview isolado → Internet → Research`

`Intelligence + Action Gateway → Assistant → Flow → App Forge (Studio)`

`Pairing/Device policy → Connect`

`Scheduling/notifications → alarmes, gatilhos temporizados e calendário persistente`

## 8. Gates de implementação, segurança e distribuição

Para **cada app novo ou alteração significativa**, exigir evidências:

- [ ] Product brief: problema, persona, escopo MVP, não objetivos e acessibilidade.
- [ ] Decisão de ownership: first-party vs plataforma vs conector; uma fonte autoritativa.
- [ ] `app.json` canônico, versão, compatibilidade, localization e health behavior.
- [ ] `ai/manifest.json` declarativo e `actions/manifest.json` proposal-only quando aplicável.
- [ ] API pública/versionada pinada; ausência de imports privados ou host escape.
- [ ] Permissions/grants de menor privilégio; deny, expire, revoke e confirmação testados.
- [ ] Testes unitários, integração, boundary, falhas, offline quando aplicável, CI verde.
- [ ] Package determinístico, identidade/provenance/compatibilidade verificáveis e SBOM/licenças.
- [ ] Install → verify → stage → health → promote; rollback e reinstall offline comprovados quando exigidos.
- [ ] Uninstall não apaga App Data automaticamente; migrações e dados preservados.
- [ ] Threat model: prompt injection, XSS/web content, parsers, secrets, ACL, logs e retenção.
- [ ] Evidência de UX, localização pt-BR, teclado/leitor de tela, performance e observabilidade.
- [ ] **Ativação de produção aprovada separadamente** pelo owner autorizado; catalog/package não concedem authority.

**Regra de status:** `IDEIA → RESEARCH → SPEC → BLOCKED/READY → BUILD → VERIFIED → CANDIDATE → RELEASED`. Não saltar `BLOCKED` sem evidência do contrato/gate resolvido. `RELEASED` exige prova da ativação real, não apenas manifesto no Git.

## 9. Referências open source e diligência obrigatória

Os projetos abaixo são **referências/candidatos**, não dependências aprovadas. URLs apontam para repositórios/projetos de origem; versões, licenças, marcas, manutenção, CVEs e compatibilidade **devem ser revalidadas no commit exato antes de adotar código**. A pesquisa de comunidade iniciada em 2026-10-08 ainda não é um parecer final de licenciamento.

| Referência | Uso potencial no OrdaX | Decisão preliminar | Observação |
| --- | --- | --- | --- |
| [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) | Documents/Projects, blocos e colaboração | Referência de produto | Atenção a copyleft e serviços dependentes |
| [Syncthing](https://github.com/syncthing/syncthing) | Sincronização P2P | Avaliar integração por protocolo/serviço externo | Não duplicar sync authority da plataforma |
| [Ollama](https://github.com/ollama/ollama) | Inferência de modelos locais | Conector/provedor opcional | Não mover model registry/credentials para Assistant |
| [Stirling PDF](https://github.com/Stirling-Tools/Stirling-PDF) | Operações de PDF | Avaliar funcionalidades e licenciamento por componente | Modelo de licença/edições precisa de revisão atual |
| [LocalSend](https://github.com/localsend/localsend) | Transferência local | Referência/protocolo para Connect | Pairing e grants continuam no owner OrdaX |
| [Paperless-ngx](https://github.com/paperless-ngx/paperless-ngx) | OCR, documentos e pesquisa | Referência/integração opcional | OCR/índices devem respeitar ACL e consentimento |
| [Jellyfin](https://github.com/jellyfin/jellyfin) | Biblioteca e playback | Referência ou integração | Codecs, licenças e direitos de mídia |
| [Penpot](https://github.com/penpot/penpot) | Design/prototipagem | Referência para Studio | Não copiar branding ou UX de forma indevida |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | Canvas/diagramas | Avaliar biblioteca ou inspiração | Revisar licença e dependências no commit |
| [Immich](https://github.com/immich-app/immich) | Fotos e organização visual | Referência para Media | Privacidade, thumbnails e storage grants |
| [Logseq](https://github.com/logseq/logseq) | Conhecimento interligado | Referência para Notes/Brain | Validar licença e compatibilidade de dados |
| [n8n](https://github.com/n8n-io/n8n) | UX de automações | **Referência**, não presumir open source irrestrito | Revisar termos de licença antes de fork/embedding |

### Processo de avaliação de dependências

1. Identificar upstream, release/commit exato, licença SPDX **por componente** e dependências transitivas.
2. Verificar saúde do projeto: manutenção recente, CVEs, releases, issues, política de segurança.
3. Estimar custo total: upgrades, suporte, adaptação, distribuição offline, testes e portabilidade.
4. Fazer threat model de código, formatos e processos externos; testar em sandbox sem credenciais reais.
5. Registrar decisão **BUILD / INTEGRATE / FORK / REFERÊNCIA** e responsável por atualização.
6. Se houver fork, manter notices/atribuição, obrigações de distribuição e plano de merge upstream.
7. Nunca considerar "tem código no GitHub" como permissão de reutilização.

### Comunidades e tendências a acompanhar

- Reddit: [r/selfhosted](https://www.reddit.com/r/selfhosted/), [r/opensource](https://www.reddit.com/r/opensource/), [r/LocalLLaMA](https://www.reddit.com/r/LocalLLaMA/), [r/SideProject](https://www.reddit.com/r/SideProject/).
- [Hacker News](https://news.ycombinator.com/), [GitHub Trending](https://github.com/trending), [Codeberg](https://codeberg.org/), [Product Hunt](https://www.producthunt.com/), fóruns e issues dos upstreams.
- Padrões a validar com usuários: local-first, interoperabilidade, automação transparente, ferramentas pessoais criadas com IA, privacidade e apps pequenos bem integrados.
- **"GPT Astra" e "Fables 5.5":** nomes citados na pesquisa inicial; **não tratar como modelos oficiais ou como evidência de apps reais sem confirmar origem, repositório e demonstração**. O Studio/Assistant devem continuar neutros ao provider e ao modelo.

## 10. Épicos/PRs sugeridos — primeira fila de execução

| Sequência | Issue/PR sugerido | Entregável verificável |
| --- | --- | --- |
| 1 | `docs: audit first-party app readiness` | Matriz por app: source, contracts, package, CI, install/rollback, blockers |
| 2 | `contracts: file resource grants gap analysis` | Proposta de contrato ao owner da plataforma, sem implementação privada |
| 3 | `files: read-only authorized navigator MVP` | Listagem/abertura com grants e testes de revogação |
| 4 | `internet: secure webview boundary spike` | Threat model e testes de isolamento/download |
| 5 | `assistant: manifest discovery + proposal UX` | Intents reais, confirmação, sem direct execution |
| 6 | `studio-notes: conformance and release gates` | CI e trust blockers documentados, sem bypass |
| 7 | `projects: cross-app links prototype` | Links Notes/Files/Studio com ACL |
| 8 | `research: cited source capture prototype` | Fontes rastreáveis e exportação autorizada |
| 9 | `flow: typed actions dry-run editor` | Simulação e receipts sem executor paralelo |
| 10 | `network: local transfer protocol evaluation` | ADR BUILD/INTEGRATE/FORK e threat model |
| 11 | `activity: privacy-first event feed prototype` | Retenção, exclusão e controle por actor |
| 12 | `ecosystem: app template + release checklist` | Exemplo sem privilégio e validação CI |

**Não abrir todas as implementações simultaneamente.** Iniciar por 1–4, resolver blockers, e só então paralelizar de acordo com contratos disponíveis.

## 11. Métricas, riscos e revisão contínua

### Métricas por onda

- % de apps com inventário, owner, contracts e CI atualizados.
- % de fluxos E2E aprovados com grants negados/revogados.
- Taxa de sucesso de abertura/preview, pesquisa e proposals; latência p95 e crashes.
- % de packages determinísticos e com prova de rollback/offline reinstall.
- Bugs de permissão, privacidade, segurança e acessibilidade (zero bypass aceito).
- Usuários ativos por fluxo e taxa de conclusão da tarefa (não contar apenas installs).
- Dependências open source com licença e versão revisadas, SBOM e política de atualização.

### Riscos que mudam a ordem

| Risco | Sinal | Ação |
| --- | --- | --- |
| Trust/lifecycle pendente | Notes não ativável | Manter gate externo bloqueado; não fingir release |
| Falta de file grants | Files/Projects/PDF exigem paths brutos | Entregar leitura limitada ou parar; solicitar contrato |
| Webview inseguro | Web content alcança host privilegiado | Bloquear Internet MVP até sandbox demonstrado |
| IA com autoridade indevida | Modelo aciona ações sem grant/confirm | Rejeitar arquitetura; usar proposal + gateway |
| Duplicação de plataforma | App recria Memory/sync/Identity | Redesenhar como UX/adapters de contratos públicos |
| Copyleft/licença incompatível | Código externo sem aprovação | Usar referência funcional ou integração permitida |
| Escopo excessivo | Muitas frentes sem E2E | Limitar WIP e reduzir MVPs |
| Privacidade/retention | Timeline/Brain coletam dados em excesso | Opt-in, minimização, ACL e direito de exclusão |

### Ritual de manutenção

- **Antes de qualquer análise:** ler este roadmap e os documentos canônicos; conferir estado atual no Git e CI.
- **A cada issue/PR relevante:** indicar item do roadmap, status real, owner, evidências e blockers; atualizar a linha correspondente quando a decisão mudar.
- **Semanalmente:** revisar prioridades, WIP, métricas, dependências, contratos e riscos.
- **Ao final de cada onda:** registrar decisões arquiteturais (ADRs), aprendizados e replanejamento.
- **Não reescrever história:** preservar blockers e motivos de decisões; atualizar data, links e changelog.

## 12. Checklist para quem for analisar este projeto

1. Ler `URGENTE-ROADMAP-ORDAX-APPS.md`, `README.md`, `HANDOFF.md` e `apps/README.md`.
2. Identificar se a tarefa é **produto de app**, **plataforma**, **runtime** ou **control plane**.
3. Conferir `ordax-apps.workspace.json`, `apps/<id>/app.json`, manifests, locks, migrations e CI antes de alegar que algo existe/está pronto.
4. Consultar `docs/APP-INTELLIGENCE.md` e `docs/STUDIO-BOUNDARY.md` para ações e Studio.
5. Verificar dependências externas, permissões, distribuição e licenças antes de implementar.
6. Propor o menor incremento verificável; nunca substituir um gate por um atalho.
7. Atualizar este roadmap se o estado comprovado mudou; distinguir **fato, plano e hipótese**.

### Execução G0 — auditoria de prontidão (PR #127 integrada)

- Auditor: `tools/audit_app_readiness.py` (inventário de source, metadados e blockers; **não** prova release).
- Testes: `tests/test_audit_app_readiness.py`; CI Foundation **verde** na PR #127.
- Uso/limitações: [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).
- **Estado:** primeira etapa de G0 integrada; G0 completo ainda depende de evidências de runtime/package/lifecycle por app.

### Execução P0 Files — histórico do preflight e estado atual

> **A parte abaixo era o estado pré-Gate-A e foi superseded.** O estado corrente está em `migrations/files.externalization.json` e `docs/FILES-EXTERNALIZATION.md`.

- PRs #129/#130 prepararam o inventário e o verificador quando `source_cutover_allowed=false` e o OS ainda continha Files.
- O Gate A **já foi executado** em `ordax-os#2184`, commit exato `4bee05e1b2e707354217fe2a4dfa6d8540aecf0e`. O snapshot `cf8b07ba...` foi comparado até o pai imediato do Gate A sem alteração nos paths app-owned.
- Estado atual: `source_of_truth_state=ordax-apps-canonical`, `source_repository_current=ordaxsystems/ordax-apps`, `apps/files` materializado e `target_materialization_state=materialized`.
- Gate B conclui somente a autoridade de source. O package unsigned pode ser validado pelo workflow dedicado; signing/install/ativação permanecem bloqueados e `distribution_activation_allowed=false`.
- File Space/Recentes/Projects e demais serviços estruturais continuam no OS. A futura materialização não pode copiar esses owners para o app.

### Execução G0 — SSOT dos inventários de CI (PR #131 integrada)

- A Foundation deriva checks de JSON da árvore canônica, e a lista de providers exclusivamente de `actions/providers/manifest.json`, sem IDs de apps copiados para o YAML.
- Implementação: `tools/verify_app_actions.py --check-provider-syntax` e `tests/test_provider_syntax_ssot.py`; documentação em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).
- **Estado:** integrada à `main` com Foundation CI verde. Sintaxe validada **não** significa autorização de execução, assinatura, distribuição ou produção.

### Execução G0 — evidência de candidatos de pacote (PR #133)

- `tools/audit_app_readiness.py --prove-package-candidates` deriva a lista de apps do workspace e valida source e compatibility pelos contratos canônicos; não há inventário paralelo.
- Exige checkout Git limpo, origem canônica e commit exato; constrói e verifica **duas vezes** o ZIP e os sidecars de release/compatibility por app elegível, comparando SHA-256 dos bytes.
- Source sem compatibility (ex.: Studio) é marcado como **bloqueado para essa prova**, não como pacote validado. Alvos sem source continuam não avaliados.
- **Gate de aceite:** Foundation CI verde e hashes idênticos. Mesmo com esse gate aprovado, `production_releases_verified=0` e trust, runtime, lifecycle, instalação e rollback permanecem separados. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G1 — compatibilidade declarada com o SDK público pinado (PR #134)

- A verificação `tools/verify_platform_sdk.py` já valida a integridade do bundle pelo lock canônico; o novo módulo `tools/verify_app_sdk_compatibility.py` recebe **o mesmo bundle verificado**, sem segunda cópia, e deriva os alvos do auditor G0.
- Para cada app com descriptor canônico, resolve `requires` obrigatório pelo intervalo de majors publicados; incompatibilidade **falha a CI**. Contratos opcionais ausentes são relatados, sem alegar suporte.
- Studio e apps sem source continuam `not-assessed`. Nenhum teste de presença de schema substitui runtime, host, lifecycle, grants, signing ou trust.
- **Gate de aceite:** Foundation CI verde, testes negativos de major ausente/intervalo incompatível/ownership duplicado e matriz por app. A execução do gate verificou **13 apps com descriptor canônico**, sem lacunas opcionais no SDK 1.12.0 pinado; os demais alvos permanecem não avaliados. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2 — identidade e importação de runtimes a partir do pacote (PR #135)

- O probe G2 extrai somente arquivos de um ZIP recém-construído e validado pelo builder canônico e usa Node para importar o `entrypoint` real, conferir `componentId`, `schema`, `version` e rejeição de `mount({})` sem host.
- Correção de drift encontrada: 12 aplicativos possuíam `componentRuntime.version` anterior a `app.json`; suas versões exportadas foram alinhadas ao manifesto de produto. Testes negativos impedem regressão de identidade/versão e mount sem portas.
- Suite gera evidência efêmera da CI usando o workspace como SSOT; não inventa registro de release/distribuição ou novas permissões.
- **Limite:** ainda não valida mount de UI com host real, sandbox, instalação, remoção, offline reinstall, rollback ou trust. Studio permanece fora do package boundary e Notes mantém testes reais de lifecycle separados. Detalhes: [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.1 — Calculator: montagem em fixture de porta pública e teardown (PR #138)

- O source da Calculadora permanece em `apps/calculator` como **único owner**. O runtime real agora preserva expressão, resultado e estado durante mudança de locale, sem perder uma operação não finalizada.
- Cobertura adicionada ao teste do próprio app e CI Foundation: montagem por `ordax.surface-render-lifecycle/5` (fixture mínima, sem autoridade), teclado/cliques, preservação de estado e liberação idempotente de UI/listeners/stylesheet.
- `mount` agora faz unwind em erro de inscrição/renderização e o stylesheet não permanece órfão após falha de carregamento.
- **Limite de prova:** fixture não é um host de produção; continua pendente render em browser real, grants, lifecycle por app, assinatura e install/rollback de produção. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.2 — Clock: estado de cronômetro/temporizador separado da view (PR #139)

- Foi identificado um bug real: ao mudar o idioma, `mountView()` recriava estados locais de cronômetro e temporizador; ambos reiniciavam sem solicitação do usuário.
- Correção no **único source do app**: `apps/clock/src/clock-session.mjs` passa a ser o SSOT de tempo, estado pausado/rodando, duração configurada e conclusão. `apps/clock/src/runtime.mjs` recria somente a UI sobre a mesma sessão.
- Novos testes determinísticos de cronômetro, pausa/retomada, vencimento, troca de view, limites de duração e ausência de reset implícito; já descobertos por `apps/clock/tests/*.test.mjs` na Foundation.
- **Limite de prova:** uso apenas em primeiro plano; sem notifications/scheduling em background, host de produção ou lifecycle novo. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.3 — Text Viewer: concorrência de ativações e cleanup de File Space (PR #140)

- Problema encontrado no **source canônico**: `readTextFile()` é assíncrono, mas o runtime não distinguia respostas fora de ordem nem invalidava uma leitura depois do `destroy`; conteúdo antigo podia substituir o arquivo atual ou atualizar UI desmontada.
- Correção app-owned: contador de abertura por montagem; somente última ativação atualiza a view. Resposta precisa conferir `file.path` com o caminho lógico solicitado e `file.text` string; arquivo divergente falha fechado. Mensagens de carregamento/erro acompanham mudanças de locale.
- Testes de concorrência/rejeição obsoleta, mismatch de identidade, unmount com read pendente, input inválido e rollback de subscriptions são incorporados a `apps/text-viewer/tests/*.test.mjs`, já descobertos pela Foundation CI; não há duplicação de testes no YAML.
- **Limite:** não concede grants, não implementa um segundo File Space, não cria host/sandbox/install/updater. Escopo restrito à segurança da apresentação app-owned. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.4 — Image Viewer: File Space assíncrono e object URLs (PR #141)

- Defeito real: listagens `fileSpace.list()` antigas podiam sobrescrever os irmãos/navegação após a abertura de outra imagem ou após a desmontagem; uma falha de DOM após a criação da URL temporária não a revogava imediatamente.
- Correção no **source canônico** `apps/image-viewer/src/runtime.mjs`: sequência única para listagem e preview, bloqueio de commits obsoletos/fora do ciclo de vida, validação do caminho/MIME/bytes de preview e limpeza idempotente de subscriptions, listeners, DOM e URLs.
- Testes em `apps/image-viewer/tests/mount_contract.test.mjs` (descobertos pela CI existente) verificam concorrência de leituras, erros de retornos/DOM, unmount com leitura pendente, revogação de URLs e falha no subscribe; sem segunda lista de apps/portas.
- **Limite:** fixtures de host/DOM locais não provam integração no OS, grants, sandbox, instalação, assinatura nem rollback; File Space continua no owner da plataforma. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.5 — PDF Viewer e Media Player: previews e teardown (PR #142)

- PDF Viewer: revisão de estado de montagem/desmontagem, identidade e tipo do preview, concorrência de leituras e revogação de URL temporária mesmo quando a criação de `<embed>` falha.
- Media Player: uma única geração para `fileSpace.list()` e `readMediaPreview()`; resultados antigos não sobrescrevem navegação nem conteúdo atual. Entradas de diretório inseguras são ignoradas; vídeo/áudio são pausados e URLs revogadas em troca ou desmontagem.
- Testes adicionados aos diretórios canônicos dos apps e fixture comum em `tests/support/preview_mount_fixture.mjs`; a CI Foundation já descobre ambos sem duplicar lista ou pipeline.
- Sem novo owner para File Space, host, grants, Store, lifecycle ou signing. **Estabilidade de produto/produção ainda não comprovada**: faltam browser/host real, gestão de grants e lifecycle por app. Detalhes em [`docs/APP-READINESS-AUDIT.md`](docs/APP-READINESS-AUDIT.md).

### Execução G2.6 — Converter e Colors: estado preservado após locale (PR #143)

- Conversor: entrada numérica e par de unidades deixaram de reiniciar ao trocar idioma; estado em edição sobrevive à reconstrução da view sem duplicar store global.
- Cores: HEX selecionado ou inválido permanece no input após mudança de locale; mensagens/preview são recalculados na linguagem atual; listeners antigos são explicitamente liberados.
- Montagem/desmontagem: ambos validam as portas do contrato público, fazem cleanup de stylesheet, inscrições e DOM em erro e garantem `destroy()` idempotente.
- Testes de regressão via descoberta da Foundation CI já existente. Reuso da fixture mínima `tests/support/preview_mount_fixture.mjs` dos tests G2.5, sem nova implementação de host.
- **Bloqueios de estabilidade:** testes locais não provam navegador/host real, grants, lifecycle, rollback, signing ou distribuição; nenhum app é declarado release estável por estes testes.

### Execução G2.7 — Paint: recuperação de falha no Canvas 2D e lifecycle de recursos (PR #144)

- Bug: erro ao criar contexto Canvas 2D ou assinar localização podia deixar folha de estilos, listeners e DOM presos a uma montagem parcialmente concluída.
- Runtime app-owned utiliza cleanup idempotente até em erro de mount e não calcula coordenadas inválidas quando Canvas está temporariamente sem área.
- Testes de `componentRuntime.mount` sobre fixture compartilhada com Canvas 2D cobrem desenho, locale sem apagar pixels, destruição idempotente, recusa de Canvas e falha de subscribe; Foundation CI já descobre os testes por app.
- **Limite:** pintura testada em fixture, não navegador/GPU/host real. Salvar diretamente via File Space continua bloqueado até write grant público; não inserir caminho físico ou autoridade de instalação.

## 13. Registro de alterações

### Alinhamento local do checkout e host ChatGPT Web (2026-10-09)

- Origem local alinhada a `ordaxsystems/ordax-apps` e base atualizada por fast-forward para `f3815e031181cc6b30f986c2878f60aae651acf5`, por solicitação do usuário após a transferência da organização.
- O host desktop ChatGPT Web desenvolvido nesta conversa permanece trabalho local não publicado em `prototypes/chatgpt-web-assistant` e `tools/assistant-host`, fora do inventário canônico de apps. Owner do manifesto e metadata do host apontam ao projeto transferido; arquivos preservados com backup e hashes.
- Este registro não altera `migrations/assistant.externalization.json`, nem declara cutover do Assistant embutido no OS, compatibilidade de pacote, entrada na Store ou ativação. Evidências locais em `prototypes/chatgpt-web-assistant/VERIFICATION.md`.

- **2026-10-08 — v0.1:** roadmap inicial criado a partir do inventário canônico de `ordax-apps`, documentação do SDK/trust e levantamento preliminar de oportunidades open source e apps com IA. **Não constitui relatório final de pesquisa externa nem autorização de ativação em produção.**
## Atualização local — Studio como destino da conversa (2026-10-09)

Por instrução explícita do usuário, o incremento da experiência desktop passa ao **MVP-04 / Studio**, em vez de criar outro Assistant. Source consolidado em `apps/studio/conversation`, sob a identidade `studio` versão candidata `0.6.0`. Manifests Studio/AI/actions foram alinhados sem conceder execução. O antigo provider `assistant-native` e seu manifesto de protótipo foram aposentados com backup externo; não há novo `apps/assistant`.

A conversa sincronizada continua usando ChatGPT Web. O projeto passou de modal a espaço de trabalho com Arquivos, Git, Busca, Preview (estado) e Continuidade (briefing/get/update). As ações usam o mesmo Product API autorizado, lista fixa, limites, revisão para mutações e journal sem reenvio automático. Perfil, session partition e rascunhos mantêm os nomes internos anteriores para preservar dados/login. Plugin no owner Platform: display name `ORDAX Studio`, source `0.4.8`, ID estável `ordax-chatgpt`; seleção aceita também o nome legado.

O workspace avançado Studio foi preservado; sua adoção completa e o host Windows canônico exigem paridade no Runtime. Não portar informalmente pairing, grants ou execution authority. Fonte local e pacote portátil não representam publicação/ativação. Critérios de aceite, contratos, riscos e matriz de recursos em [STUDIO-CONVERSATION-REPLACEMENT.md](docs/STUDIO-CONVERSATION-REPLACEMENT.md).

### OrdaX Food — cronologia do histórico de pedidos (2026-10-26)

- O histórico de Pedidos ordena uma cópia dos registros por `createdAt` decrescente, sem depender da ordem de append do estado. Datas válidas ficam à frente de datas ausentes/inválidas; empates preservam a ordem estável. A fixture local agora alinha horários à sequência dos números de pedido.
- A regressão prova a ordenação quando o snapshot chega fora de ordem, preserva registros sem data interpretável e confere a cronologia da fixture. Suíte Food: 71/71; `node --check` e `git diff --check` aprovados.
- Host da PR em `http://127.0.0.1:4257/apps/food-pizzeria/` conferido sem criar pedido. Mudança somente de leitura/apresentação e dados fictícios locais; Food segue dono do pedido alimentar/produção no domínio vertical, Inventory do saldo/movimentações e os providers comerciais continuam pendentes.

### OrdaX Food — linha do tempo da prévia local (2026-10-26)

- Amostras de pedidos que ficavam abertas por dias no navegador agora mantêm uma linha do tempo coerente ao reabrir o host: após 12 horas, o adapter local ajusta somente timestamps de pedidos seed sem transições próprias e da comanda aberta associada.
- Estados, histórico editado pela pessoa, diário de idempotência e dados não pertencentes à amostra são preservados. Esse ajuste é local à prévia; não atualiza pedidos reais, Sales, Inventory ou Space.
- `node --test apps/food-pizzeria/tests/*.test.mjs`: 72/72; `node --check` e `git diff --check` aprovados.
- Smoke no host local da branch em `http://127.0.0.1:4258/apps/food-pizzeria/`: a interface montou e a amostra exibiu horários atuais. Nenhuma transição foi executada.
- Nenhuma autoridade comercial ou elegibilidade de distribuição foi alterada; a transformação só ocorre no adapter `browser-local-preview`.

