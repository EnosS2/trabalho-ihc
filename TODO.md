# TODO — Sistema de Gestão da Testagem Rápida em UBS

> Arquivo vivo de planejamento e acompanhamento. **Toda alteração no projeto deve ser registrada aqui**
> (seção _Registro de alterações_) e os checkboxes devem refletir o estado real.
> Autores do projeto: Edgar Oliveira e Handriel Scheffer.

---

## 1. Visão do produto (derivada da pesquisa + BMC)

**Problema.** Em Porto Alegre a notificação de HIV, sífilis e hepatites já é digital (Sentinela), mas o
Sentinela registra **quem foi diagnosticado**, não **quem foi testado**. Na UBS ficam sem suporte:

1. Controle dos testes realizados e da taxa de positividade da unidade.
2. Seguimento de quem teve TR reagente e aguarda confirmatório.
3. Controle de estoque/lote/validade dos insumos (hoje só mensal e agregado no SISLOGLAB).
4. Verificação do início efetivo do tratamento (inexistente para sífilis e hepatites; SIMC só HIV).
5. Completude da notificação (ex.: 43,6% de escolaridade ignorada em sífilis adquirida 2024).

**Proposta.** Plataforma web que fica **a montante da notificação**: registra a testagem guiada pelo
fluxograma, acompanha casos até confirmação e tratamento, controla insumos por lote e entrega
notificações completas e indicadores por UBS e território.

**Não-objetivos.** Não substitui Sentinela, e-SUS APS, SISLOGLAB nem SIMC; não é prontuário.
Integra/exporta para eles.

## 2. Perfis de usuário (segmentos do BMC)

| Perfil | Quem | Principais tarefas |
|---|---|---|
| `equipe` | Equipe de saúde: agente comunitário (ACS) e enfermeiro(a)/técnico(a) que executa TR | Registrar testagem, ver pendências do dia, registrar conduta, busca ativa (ACS abre na própria microárea) |
| `gestao` | Gestão e vigilância: RT da UBS e Gestão APS / Vigilância (DVS) | Estoque, notificações, auditoria, indicadores da UBS e da rede (agregados); consulta testagens, pessoas, seguimento e busca ativa sem fazer o atendimento |
| `admin` | TI / suporte | Usuários, UBS, parâmetros (prazos, estoque mínimo), auditoria |

> Até 04/12/2026 eram 5 perfis (`acs`, `executor`, `responsavel_tecnico`, `gestor`, `admin`); ACS + executor e
> RT + gestor foram fundidos, cada um com a soma das permissões. Desde 07/12/2026 a gestão não faz o atendimento
> (testagem, cadastro, condutas, busca ativa): só consulta.

Beneficiários finais: pessoas testadas, com destaque para **gestantes e suas parcerias**.

## 3. Arquitetura

### 3.1 Decisão: front primeiro, backend depois
- **Fase atual: frontend completo com API mock** (dados em memória, persistidos em `localStorage`, latência
  simulada). A camada `src/data/api` expõe funções assíncronas com o mesmo contrato que o backend REST terá,
  consumidas via TanStack Query → trocar mock por HTTP não mexe nas telas.
- **Fase futura: backend** em repositório separado `trabalho-ihc-backend` (GitHub, conta EnosS2).
  Proposta: Node + NestJS (ou Fastify) + PostgreSQL + Prisma, JWT com perfis, trilha de auditoria,
  OpenAPI gerado a partir dos mesmos tipos do domínio.

### 3.2 Stack do frontend
- Vite + React 19 + TypeScript (strict)
- Tailwind CSS v4 (tokens de tema em CSS, modo claro/escuro)
- React Router (rotas protegidas por perfil)
- TanStack Query (cache/estado de servidor)
- React Hook Form + Zod (formulários e validação)
- Recharts (gráficos de indicadores)
- lucide-react (ícones), date-fns (datas pt-BR)
- Vitest + Testing Library (regras de domínio e componentes críticos)

### 3.3 Estrutura de pastas
```
src/
  app/            providers, router, layout (AppShell, Sidebar, Topbar)
  components/ui/  design system próprio (Button, Card, Badge, Field, Dialog, Table, Tabs, Toast...)
  domain/         tipos, constantes/rótulos e regras puras (testadas)
    rules/        fluxograma, seguimento, notificação, estoque, indicadores, CNS/CPF
  data/           seed determinístico, store mock, api (contrato do futuro backend)
  features/       uma pasta por módulo (auth, painel, testagem, pessoas, seguimento, busca-ativa,
                  estoque, notificacoes, indicadores, auditoria, config, ajuda)
  lib/            utilitários (formatadores, cn, datas)
```

### 3.4 Modelo de domínio
- **Territorio** (coordenadoria de saúde) → **UBS** → **Microárea** (ACS)
- **Usuario** (profissional): perfil, UBS, microárea (se ACS)
- **Pessoa** (usuário do SUS testado): nome, nome social, CNS, CPF, nascimento, sexo, gestante (DUM/IG),
  raça/cor, escolaridade, telefone, endereço, microárea, parcerias vinculadas
- **Testagem** (atendimento): pessoa, UBS, executor, data, motivo, gestante?, trimestre, lista de **Teste**
- **Teste**: agravo (HIV, sífilis, hepatite B, hepatite C), etapa (TR1/TR2/único), lote usado, resultado
  (reagente / não reagente / inválido), interpretação do fluxograma
- **LoteInsumo**: tipo de teste, fabricante, lote, validade, quantidade inicial/atual, UBS
- **MovimentacaoEstoque**: entrada, consumo (automático via testagem), perda, vencimento, ajuste, transferência
- **Caso** (seguimento): pessoa, agravo, origem (testagem), status, etapas com prazos, confirmatório,
  tratamento (doses), seguimento sorológico (VDRL por data/título), parcerias, desfecho
- **Notificacao**: caso, destino (Sentinela / e-mail DVS), completude, status, nº/data de envio
- **TarefaBuscaAtiva**: caso/pessoa, motivo, microárea, ACS, tentativas, status
- **EventoAuditoria**: quem, quando, ação, entidade

### 3.5 Regras de negócio (em `domain/rules`, cobertas por teste)
- **HIV** (fluxograma com dois TR): TR1 NR → não reagente (alertar janela se exposição < 30 dias);
  TR1 R → exige TR2 de outro fabricante; TR1 R + TR2 R → reagente (encaminhar/carga viral, notificar);
  TR1 R + TR2 NR → discordante → repetir; persistindo → coleta venosa para laboratório.
- **Sífilis**: TR treponêmico R → coletar não treponêmico (VDRL) para confirmar e titular.
  **Gestante com TR R → tratar no mesmo dia** (benzilpenicilina benzatina 2.400.000 UI/semana × 3 =
  7.200.000 UI, Nota Técnica CAIST/SMS) sem aguardar confirmação, tratar parceria, e já é **caso notificável**
  (sífilis em gestante: ≥1 teste reagente). Seguimento VDRL mensal na gestante; trimestral fora da gestação.
- **Hepatite B** (HBsAg R) e **Hepatite C** (anti-HCV R): coletar confirmatório (HBV/HCV carga viral),
  encaminhar; notificar.
- **Inválido** em qualquer TR → repetir com novo kit (consome estoque).
- **Prazos padrão (configuráveis)**: coleta confirmatório ≤ 7 dias; resultado confirmatório ≤ 30 dias;
  início tratamento ≤ 7 dias após confirmação (gestante sífilis: mesmo dia); notificação ≤ 7 dias; gera
  busca ativa quando a pessoa perde um prazo.
- **Completude da notificação**: campos essenciais (raça/cor, escolaridade, endereço, CNS, gestação...)
  com pontuação; bloqueia "pronto para notificar" se campos obrigatórios faltam; alerta para "ignorado".
- **Estoque**: FEFO (usar primeiro o lote que vence antes), alerta de validade ≤ 30 dias, estoque mínimo
  por tipo, consumo abatido automaticamente a cada teste registrado, fechamento mensal no formato do
  boletim SISLOGLAB (testes realizados, reagentes, perdas, vencidos).

## 3.6 Design de interação e interface (requisitos de IHC)

Documentação completa em `docs/design-ihc.md` e demonstração viva em **Ajuda → Guia de interface**.

**a) Perfis de usuários (níveis de acesso)** — 3 níveis hierárquicos de permissão (ver seção 2):
`equipe` (1: UBS, registro e busca ativa) < `gestao` (2: UBS com gestão + rede agregada, anonimizada)
· `admin` (3: sistema, sem dado clínico).
Matriz de permissões em `src/domain/permissoes.ts` controla menu, rotas e botões.

**b) Ações e interfaces por perfil**
| Perfil | Menu/telas | Ações |
|---|---|---|
| Equipe | Painel, Nova testagem, Testagens, Pessoas, Seguimento, Busca ativa (mobile-first) | Cadastrar pessoa, registrar TR guiado, registrar conduta/tratamento/VDRL, tentativa de contato/desfecho |
| Gestão | + Estoque, Notificações, Indicadores (UBS/território), Auditoria | Entrada/perda de lotes, fechamento SISLOGLAB, validar e marcar notificação, comparar territórios, exportar CSV |
| Admin | Configurações, Auditoria | Usuários, UBS, prazos, estoque mínimo, reset demo |

**c) Composição**
- Layout: *shell* com barra lateral (navegação global) + barra superior (contexto: UBS, perfil, busca,
  acessibilidade) + área de conteúdo com cabeçalho de página (título, descrição, ação primária à direita).
- Gestalt: **proximidade** (campos agrupados em `fieldset`), **região comum** (cartões por assunto, como no
  BMC), **similaridade** (mesma cor/forma = mesmo status ou agravo em todo o sistema), **continuidade**
  (stepper do assistente e linha do tempo do caso), **figura-fundo** (diálogos com fundo escurecido),
  **pregnância** (uma ação primária por tela), **fechamento** (barras de progresso de prazo/completude).
- Responsivo: mobile-first; `< lg` a barra lateral vira gaveta; tabelas viram cartões em telas pequenas;
  alvos de toque ≥ 44px; grid 1→2→3/4 colunas.

**d) Harmonia de cores e paleta** — esquema **complementar dividido**: azul-petróleo (confiança,
institucional, igual ao cabeçalho do BMC) como primária + âmbar como acento/atenção; neutros frios.
Cores semânticas (sucesso/atenção/perigo/info) sempre acompanhadas de ícone + texto. Agravos com paleta
categórica segura para daltonismo (Okabe-Ito): HIV vermelhão, Sífilis azul, Hep. B verde-azulado,
Hep. C púrpura. Tokens em `src/index.css`, modo claro/escuro e alto contraste, todos com contraste AA.

**e) Tipografia** — **Atkinson Hyperlegible** (Braille Institute, projetada para baixa visão, diferencia
I/l/1, O/0) para a interface; **JetBrains Mono** para códigos (CNS, lote). Escala 12/14/16/18/20/24/30,
base 16px, altura de linha 1,5, números tabulares em tabelas. Usuário pode aumentar a fonte (A+/A−).

**f) Semiótica: ícones** — biblioteca única (Lucide, traço uniforme 2px), sempre acompanhados de rótulo
textual. Mapa de ícones: testagem = frasco, pessoas = usuários, seguimento = rota, busca ativa = pegadas/pin,
estoque = pacote, notificação = envio, indicadores = gráfico, auditoria = escudo, gestante = bebê.
Agravos representados por **siglas** (HIV, SIF, HBV, HCV) em selos coloridos — doenças não têm pictograma
universal, a sigla é o signo já usado pelos profissionais. Status: ✓ círculo (ok), triângulo (atenção),
relógio (aguardando), X (vencido/erro).

**g) Recursos de acessibilidade** (WCAG 2.2 AA)
- `lang="pt-BR"`, landmarks semânticos, link "pular para o conteúdo", títulos hierárquicos por página
- Navegação completa por teclado, foco visível, ordem de foco lógica, diálogos com foco preso e `Esc`
- Rótulos em todos os campos, erros ligados via `aria-describedby`, `aria-live` para avisos (toasts)
- Informação nunca só por cor (ícone + texto), contraste AA, modo alto contraste e modo escuro
- Ajuste de tamanho de fonte, respeito a `prefers-reduced-motion`, alvos de toque ≥ 44px
- Linguagem simples, confirmação antes de ações destrutivas, desfazer quando possível

## 4. Módulos / telas e checklist

### Fase 0 — Planejamento e base
- [x] Ler pesquisa exploratória, pesquisa desk, cartões de insight e BMC
- [x] Criar este TODO.md com arquitetura e plano
- [x] CLAUDE.md com a regra de manter o TODO atualizado
- [x] Scaffold Vite + React + TS + Tailwind + dependências
- [x] Tema/tokens (claro/escuro), tipografia, design system base
- [x] Layout (AppShell, Sidebar por perfil, Topbar com UBS/perfil, skip link)

### Fase 1 — Domínio e dados mock
- [x] Tipos do domínio e rótulos pt-BR
- [x] Regras: fluxograma, seguimento/prazos, notificação/completude, estoque, indicadores, CNS/CPF
- [x] Testes unitários das regras (Vitest)
- [x] Seed determinístico (territórios, UBS, usuários, pessoas, testagens, casos, lotes)
- [x] Store mock persistido + API assíncrona + auditoria automática
- [x] Hooks TanStack Query

### Fase 2 — Telas
- [x] Sessão demo (login fictício com senha; perfil vem da conta, sem troca livre; explicação em `/perfis`) + rotas protegidas
- [x] Painel (pendências do dia, prazos vencendo, alertas de estoque, atalhos) por perfil
- [x] Nova testagem — assistente em etapas: pessoa → contexto → testes guiados pelo fluxograma → conduta/resumo
- [x] Testagens — lista com filtros
- [x] Pessoas — busca (nome/CNS/CPF), cadastro/edição, detalhe com linha do tempo
- [x] Seguimento — lista/quadro de casos por etapa com prazos (SLA) + detalhe do caso
      (confirmatório, tratamento/doses, VDRL, parcerias, desfecho)
- [x] Busca ativa — lista da microárea (mobile-first), registrar tentativa/resultado
- [x] Estoque — lotes (FEFO), entrada de lote, perdas/ajustes, movimentações, alertas, fechamento SISLOGLAB (CSV)
- [x] Notificações — fila com completude, corrigir campos, marcar como notificado (Sentinela / e-mail DVS)
- [x] Indicadores — por UBS e território: testes, positividade, tempo até confirmação, tratamento iniciado,
      completude, evitabilidade; gráficos e exportação
- [x] Indicadores em 4 blocos: pré-natal (C3 federal, com lista nominal de gestantes a testar), sífilis na
      gestação (PIAPS estadual), vigilância municipal (RDQA: produção, vinculação em 30 dias, equidade) e cascata
- [ ] Indicadores por equipe (INE), identidade de gênero e outros testes rápidos (gravidez, dengue, COVID):
      o modelo de dados ainda não tem esses campos
- [x] Auditoria — trilha filtrável
- [x] Configurações — UBS, usuários, parâmetros de prazos e estoque mínimo, reset dos dados demo
- [x] Ajuda — central de ajuda com fluxogramas e FAQ

### Fase 3 — Qualidade (IHC)
- [x] Acessibilidade: navegação por teclado, foco visível, ARIA, contraste AA, textos alternativos
- [x] Responsivo (ACS no celular), estados vazios/carregando/erro, confirmações em ações destrutivas
- [x] Mensagens de erro claras e prevenção de erros (heurísticas de Nielsen)
- [x] Privacidade (LGPD): mascarar CPF/CNS em listas, dado sensível só no detalhe
- [x] Build de produção sem erros + lint + testes passando
- [x] README com como rodar, perfis demo e decisões
- [x] `docs/design-ihc.md`: perfis/níveis, ações por perfil, composição/Gestalt/responsivo, paleta,
      tipografia, semiótica/ícones, acessibilidade
- [x] Página "Guia de interface" (Ajuda) demonstrando paleta, tipografia, ícones e acessibilidade
- [x] Verificação no navegador real (Playwright + Chrome): todos os perfis, assistente de ponta a ponta, celular,
      modo escuro, alto contraste — sem erros de console
- [ ] Teste com leitor de tela (NVDA) e avaliação com usuários reais (teste de usabilidade / SUS)
- [ ] Silenciar/ajustar avisos de lint `only-export-components` (apenas fast refresh; não afetam produção)
- [x] Barra de acessibilidade: A+/A−, alto contraste, tema claro/escuro (preferência salva)
- [x] Avaliação heurística (Nielsen/Krug) e correção de todos os achados: bloqueio de saída do assistente,
      nome social em todas as telas, desfazer registros do caso, diálogos protegidos, filtros na URL,
      busca global, avisos de lista cortada, erros junto dos campos, uma ação primária por tela

### Aula de 09/11 — deixar o que é urgente fácil de achar (formulário da turma)
- [x] Sino de alertas na barra superior (1)
- [x] Botão "Dar baixa" no alerta de lote vencido (3)
- [x] Próxima ação e prazo em destaque nos cartões do Seguimento e na página da pessoa (2)
- [x] Data de referência fixa nos dados de demonstração (8)

### Trabalho 1.2, Etapa 3 — feedback da professora (itens 6 a 10)
- [x] "Nenhum perfil exibe Nome e motivo": persona por perfil (`domain/personas.ts`) em `/perfis`, menu do usuário e Guia de interface
- [x] "Como garantir que o papel escolhido é o de quem acessa?": troca livre de perfil removida; perfil vem da conta;
      bloqueio da tela por inatividade (10 min) ou a pedido, que só volta com a senha da mesma conta; auditoria
- [x] "Manter o usuário logado visível em todas as telas": nome, perfil e UBS na barra superior em qualquer largura
- [x] "Como a evolução clínica é exibida para quem tem acesso?": "Evolução clínica" com curva do VDRL e quadro "Quem vê esta evolução" (acessos da auditoria)
- [x] Relatório de melhorias (`docs/relatorio-melhorias.md` e `.pdf`) para o fórum, entrega até 29/11
- [x] Verificação no navegador (Edge headless): login, bloqueio, troca de conta, evolução, perfis, celular; sem erros de console
- [x] Testes passando no CI (Node 22, deploy do commit 2404b29). Localmente, com Node 26, o Vitest 5.0.1 falha ao carregar qualquer teste; usar Node 22

### Revisão de design do Impeccable (04/12/2026) — "ficou demais para uma UBS?"
- [x] Os 6 achados graves (ordem de urgência, ação principal do caso, botão na linha, fita no celular, lista como padrão, busca ativa no celular)
- [x] Achados médios e de acabamento, exceto as cores dos agravos (mantidas por decisão da dupla)
- [x] Subtítulos explicativos retirados das páginas
- [x] Sino com "Limpar" (alertas já vistos somem e voltam se mudarem)
- [x] Linha inteira clicável nas listas (Seguimento, Testagens, Pessoas, Notificações)
- [x] Pessoa em situação de rua no cadastro (endereço dispensado, ponto de referência)
- [x] Fluxogramas e relatório de melhorias com 3 perfis
- [x] `docs/guia-de-estilo.pdf` removido (descrevia 5 perfis e o HTML de origem se perdeu; o guia vivo é Ajuda → Guia de interface)

### Fase 4 — Backend (repositório `trabalho-ihc-backend`, depois do front)
- [ ] Criar repositório no GitHub (requer `gh` CLI autenticado ou criação manual)
- [ ] API REST espelhando `src/data/api` (OpenAPI)
- [ ] PostgreSQL + migrações, seed equivalente
- [ ] Autenticação JWT + perfis + auditoria
- [ ] Trocar a implementação mock do front por cliente HTTP (flag `VITE_API_URL`)

### Ideias futuras (backlog)
- Integração com e-SUS APS (CDS/PEC) e exportação para Sentinela
- PWA/offline para ACS
- ~~Deploy do front (GitHub Pages / Vercel)~~ — feito: GitHub Pages via Actions (`.github/workflows/deploy.yml`)

## 5. Registro de alterações

| Data | Alteração |
|---|---|
| 2026-09-24 | Planejamento inicial: TODO.md, CLAUDE.md, arquitetura e escopo do frontend. |
| 2026-09-24 | Incluídos requisitos de IHC (seção 3.6): perfis/níveis, ações por perfil, composição/Gestalt/responsivo, paleta, tipografia, semiótica, acessibilidade. |
| 2026-09-24 | Scaffold (Vite 8, React 19, TS 6, Tailwind 4, React Router 8, TanStack Query, Zod, Recharts, Vitest). |
| 2026-09-24 | Domínio + regras puras com testes; seed determinístico (10 UBS, 5 coordenadorias, ~800 testagens) testado; API mock com permissões por perfil e auditoria; persistência comprimida (lz-string) com gravação agrupada. |
| 2026-09-24 | Design system (tokens claro/escuro/alto contraste, Atkinson Hyperlegible), AppShell, login por perfil, painéis por perfil, busca ativa, assistente de nova testagem. Paleta de agravos validada (validador de daltonismo): tons do modo escuro ajustados para #D9691A/#3D8FD6/#16A07A/#C470B8. |
| 2026-09-24 | Correção: baixa de estoque valida uso do mesmo lote várias vezes na mesma testagem. |
| 2026-09-24 | Telas restantes: testagens (lista/detalhe), pessoas (lista/detalhe/formulário), seguimento (quadro/lista/detalhe do caso com ações contextuais e completude), notificações, estoque (visão geral, lotes, movimentações, fechamento SISLOGLAB CSV), indicadores (cascata do cuidado, comparação por UBS), auditoria, configurações, ajuda e guia de interface. |
| 2026-09-24 | Correções: anotação usa autor/data da sessão; diálogo devolve o foco ao desmontar; valor grande do KPI sem tabular-nums; barra lateral ocupa a altura toda; assistente em 1 coluna até 2xl; rótulo da linha de referência não corta. |
| 2026-09-24 | Seed com estoque realista (lotes de 25 un., TR2 de 10) e mínimos ≈ 30 dias de consumo (TR1/sífilis 20, hepatites 15, TR2 5); seed reserva unidades por testagem; VERSAO_BANCO = 2 (regenera dados antigos). 37 testes passando. |
| 2026-09-24 | Documentação: README e docs/design-ihc.md. |
| 2026-09-24 | Login: removido o parágrafo de subtítulo abaixo do título (pedido do usuário). |
| 2026-09-24 | Tema claro passa a ser o padrão (removida a opção "sistema"; preferência antiga "sistema" vira claro). Troca claro/escuro saiu do menu Acessibilidade e virou botão lua/sol no canto inferior da barra lateral (desktop e gaveta mobile); desabilitado com alto contraste. "Restaurar padrão" da acessibilidade não mexe mais no tema. |
| 2026-09-24 | Troca de tema animada: ícone lua↔sol gira e cresce com efeito de mola; o novo tema se revela num círculo a partir do botão (View Transitions API, 550ms), com fallback de fade de cores (`tema-em-transicao`) e troca instantânea com "reduzir animações". Componente em `src/app/layout/AlternarTema.tsx`. |
| 2026-09-24 | Barra superior: removido o ícone de casa antes do contexto da UBS (casa sugeria link para o início). Novo ícone da marca e da aba: cassete de teste rápido com faixas C/T em azul (`public/favicon.svg` e `Logo.tsx`), no lugar da gota com "+" em âmbar. |
| 2026-09-24 | Removida a tela de login/seleção de perfil: sem sessão, o sistema entra com o primeiro perfil demo ativo (Executor(a) Ana Paula; `entrarComPerfilPadrao` na API mock). Menu do usuário troca de perfil (lista dos 6 perfis, marca o atual) e perdeu o "Sair". Rota oculta `/perfis` (fora do menu lateral, link "O que muda em cada perfil?" no menu do usuário) explica níveis/tarefas e permite trocar. `/entrar` redireciona para o painel. |
| 2026-09-24 | Menu Acessibilidade saiu da barra superior e foi para o rodapé da barra lateral, ao lado do botão lua/sol (desktop e gaveta mobile); o painel abre para cima com posição fixa (`src/app/layout/Acessibilidade.tsx`), Esc fecha só o painel. Guia de interface e docs/design-ihc.md atualizados. |
| 2026-09-24 | Botão Acessibilidade: ícone do cadeirante (Lucide) trocado pelo símbolo universal de acesso (pessoa de braços abertos em círculo duplo, SVG próprio), em branco. |
| 2026-09-24 | Título da aba padronizado como "<nome da tela> · Testagem UBS": `PageHeader` ganhou `tituloAba` para quando o h1 é pessoal. Painel → "Painel" (antes a saudação "Boa noite, Ana"); telas com nome de paciente usam nome genérico ("Cadastro da pessoa", "Editar cadastro", "Caso de HIV" etc.), por sigilo. |
| 2026-09-24 | Redesenho visual guiado pelo SKILL.md (frontend-design). Elemento de identidade: **fita do caso** (`src/components/ui/FitaDoCaso.tsx`), a trilha do cuidado desenhada como a janela do cassete de teste rápido, com uma faixa por etapa, nas pendências do painel, nos cartões e na lista do seguimento e no detalhe do caso (substitui o stepper ali). Regra pura `etapasDoCaso` com teste; `PendenciaPainel` ganhou `status`. Painel da UBS: sem a fileira de 4 cartões de número; a fila de pendências é o conteúdo principal e os números viram linhas em "Na UBS agora"; alertas em linhas com ícone em vez de caixas coloridas. Estoque: alertas e saldo por teste em listas com fios (antes, 5 cartões iguais). `Stat` agora é célula de `Resumo` (faixa única dividida por fios), sem ícone. Superfícies sem sombra (sombra só em menus/diálogos/avisos) e raio por hierarquia (painel 8px, controle 6px, selo 2px). Escala tipográfica 1,25 (31/25/20/16/14/12px). Removidos os tiques de template: CAIXA ALTA nos grupos da barra lateral, fonte monoespaçada (JetBrains Mono desinstalada; algarismos tabulares da Atkinson no lugar), "·" entre metadados (componente `Meta`), rótulos "HIV — TR1" (agora "HIV (TR1)"), setas "→" em links, plurais "caso(s)" (`plural()` em `src/lib/texto.ts`, com teste; corrige "1 dias"). Colunas do quadro: "Aguarda coleta/resultado/tratamento". VERSAO_BANCO = 3 (textos de esquema/exame sem travessão). Guia de interface e docs/design-ihc.md atualizados. |
| 2026-09-24 | Formulários: campos lado a lado agora alinham rótulo com rótulo e caixa com caixa mesmo quando só um tem dica (`Field` usa subgrid dentro do novo `GrupoCampos`; espaçamento por margem para não abrir vão entre rótulo e caixa). Blocos do cadastro de pessoa e das configurações viraram `GrupoCampos`: título de seção com fio acima, sem a legenda cortando a borda arredondada. Barra superior: removido o contexto "UBS Glória, CS Oeste" (fica no menu do usuário e na descrição do painel). "Na UBS agora": número colado ao texto, sem coluna de largura fixa (o 8 e o 2 ficavam longe do texto). Notificações: toda célula da faixa de números tem detalhe, para não sobrar vão em branco. |
| 2026-09-25 | Revisão de quebras nos números: células de `Resumo` alinham número/rótulo/detalhe por subgrid (rótulo em duas linhas não desalinha mais o detalhe, ex.: painel da gestão); número ímpar de células no celular estica a última (sem quadrado vazio, ex.: painel do admin); botão "Ver tabela" dos gráficos não quebra mais em duas linhas; Indicadores: sem caso encerrado ou sem confirmatório, a frase diz isso em vez de mostrar "—". Rodapé sem travessão. |
| 2026-09-25 | Menu lateral: item ativo virou uma aba da cor da página encaixada no conteúdo (cantos côncavos), no lugar do fundo azul + barra âmbar; na gaveta mobile, pílula da mesma cor. Modo escuro: `--sidebar` #172a38 (um pouco mais clara que a página) para a aba aparecer; token `--sidebar-active` removido. Âmbar fora de seleção e contagem: contadores do menu neutros (vencidas em vermelho; no item ativo, azul claro); foco do teclado em azul da marca (`--focus` #1d5b7c; `--focus-sobre-escuro` #8cc6e6 na barra lateral; laranja mantido no alto contraste). |
| 2026-09-25 | Menu lateral: a aba do item ativo agora é um elemento só que desliza até o item novo e ajusta a altura (300ms, `useAbaDeslizante` em `Sidebar.tsx`, mede o link com `aria-current` e remede com ResizeObserver); a cor do texto troca junto. Nasce no lugar ao abrir o app (sem deslizar do topo). "Reduzir animações" (app ou sistema) deixa a troca instantânea pela regra global do CSS. Gaveta mobile mantém a pílula estática. |
| 2026-09-25 | Barras de rolagem do app estilizadas (`src/index.css`): finas, em pílula, sem setas, na cor `--border-strong` do tema (mais fraca em repouso, forte no hover); Firefox via `scrollbar-width`/`scrollbar-color`. Vale para o quadro de seguimento, tabelas e barra lateral, nos três temas. |
| 2026-09-25 | Correções: rótulos de campo fora de `GrupoCampos` voltaram a alinhar à esquerda (sobrara um `self-end` da mudança do subgrid; aparecia nos filtros do Seguimento). Página inteira rolava na horizontal em telas médias: textos `sr-only` (posição absoluta) dentro de colunas fora da tela escapavam do contêiner com rolagem; todos os contêineres `overflow-x-auto` agora são `relative`. |
| 2026-09-25 | Logo (ícone + nome) virou link para o Painel na barra lateral, na gaveta mobile (fecha a gaveta) e no topo do celular; rótulo acessível "Testagem UBS, ir para o painel". `Logo` ganhou `semSubtitulo` no lugar do seletor `[&_p:last-child]:hidden`. |
| 2026-09-25 | Central de ajuda: botão "Guia de interface (IHC)" virou "Guia de interface" (sem o nome da disciplina no rótulo). |
| 2026-09-25 | Botão secundário com fundo transparente (só borda; fundo no hover). Na página cinza deixava de parecer um painel (ex.: "Guia de interface" na Central de ajuda); dentro de painéis brancos nada muda. |
| 2026-09-25 | Deploy no GitHub Pages: `base: '/trabalho-ihc/'` no build (vite.config), `basename` do router a partir de `BASE_URL`, workflow `.github/workflows/deploy.yml` (testes + build + `404.html` como fallback de SPA). |
| 2026-09-25 | Guia de estilo da entrega de IHC (perfis, ações por perfil, composição/Gestalt, cores, tipografia, ícones, acessibilidade, responsabilidades) em `docs/guia-de-estilo.pdf` (A4). Tema claro, fita do caso como sumário; contrastes medidos a partir dos tokens de `src/index.css`. |
| 2026-09-28 | Avaliação heurística (Nielsen/Krug, nota inicial 6/10) e correções. **Assistente**: `useBlocker` pede confirmação ao sair pelo menu, logo, trilha ou "Cancelar" (agora em todos os passos) com dados preenchidos; aviso quando a busca de pessoa mostra só 8 resultados. **Nome social**: regra `nomeDeExibicao`/`nomesPesquisaveis` (`domain/rules/pessoa.ts`, com teste) usada na API (`pessoaNome`, buscas por nome civil ou social) e em todas as telas; ficha copiada leva nome civil e social; seed dá nome social a ~1 em 25 pessoas por UBS, sem sortear (ex.: Graziela Vargas Silva, "Rafael Silva"), `VERSAO_BANCO` = 4. **Desfazer registros do caso**: ação `desfazer` no reducer (`RegistroDesfazivel`, `motivoParaNaoDesfazer`, `registroDaAcao`, com testes), do mais recente para o mais antigo; notificação pendente sai da fila se o caso deixa de ser notificável (bloqueia se já enviada); "Desfazer" no aviso após salvar (Toast com ação), no histórico do caso e "Reabrir caso". **Diálogos**: `alteracoesPendentes` no `Dialog` pergunta antes de descartar (clique fora, Esc, X); usado no cadastro de pessoa, ações do caso, envio de notificação, estoque, usuário e busca ativa; cadastro de pessoa em página inteira também bloqueia a saída. **Filtros na URL**: hook `useEstadoNaUrl`/`useBooleanoNaUrl` (`lib/estadoNaUrl.ts`, lê a URL atual para duas mudanças seguidas não se apagarem) em Testagens, Seguimento, Pessoas, Estoque, Notificações, Configurações, Busca ativa, Painel, Indicadores e Auditoria. **Busca global** (`app/layout/BuscaGlobal.tsx`): combobox ARIA na barra superior, atalho `/`, lupa no celular, "ver todos" leva a Pessoas com a busca. Erros de validação junto do campo (ações do caso, baixa de estoque com checagem de saldo, usuário, parâmetros sem virar 0 em silêncio). Uma ação primária por vez no caso. Pessoas avisa quando a lista foi cortada em 50. Resultados por extenso em Testagens (discordante em âmbar, não vermelho). "Ver comprovante" virou "Ver testagem". Motivo do "Registrar envio" desabilitado visível (não só no hover). Parcerias confirmam o salvamento. Removidos "→", "·", "—" e "(o)" que sobraram nos textos. Ajuda: atalho `/` e pergunta "Registrei algo errado no caso. Como corrijo?". docs/design-ihc.md atualizado. 52 testes passando; verificado no navegador (Playwright) sem erros de console. |
| 2026-09-28 | Rodapé mostra "Última atualização do site: <data> às <hora> (versão <hash>)", para quem testa saber se está vendo a versão mais recente. Data e hash do último commit gravados no build (`define: __VERSAO__` no vite.config; sem git, usa a hora do build); formatação em `src/app/versao.ts`. No GitHub Pages, corresponde ao commit publicado. |
| 2026-09-28 | Datas sempre em dd/mm/aaaa: o `<input type="date">` nativo segue o idioma do navegador (mm/dd/yyyy num Chrome em inglês), então os 6 campos de data (nascimento, DUM, filtros De/Até, validade do lote, data das ações do caso) usam o novo `InputData` (`components/ui/Form.tsx`): texto com máscara, botão de calendário que abre o seletor nativo, mensagem de data incompleta/inexistente/fora do intervalo ao sair do campo. Funções `mascararData`, `dataBrParaIso`, `isoParaDataBr` em `lib/datas.ts`, com teste. Sexo: opção "I" da ficha (SINAN) aparece como "Não informado" em vez de "Ignorado". Cadastro de pessoa: retiradas as dicas que justificavam campos ("Exigido na notificação", "Essencial para a busca ativa" etc.) e a frase do cabeçalho; ficam só as que explicam o preenchimento. 56 testes passando. |
| 2026-09-28 | CLAUDE.md ganhou a seção "Mapa do código" (onde fica cada regra, hook, componente e tela), para localizar arquivos sem varrer o projeto; comando de lint corrigido para oxlint. |
| 2026-10-05 | Merge de `origin/main` (avaliação heurística, campo de data com máscara) com o guia de estilo local; conflito só no Registro de alterações, mantidas as entradas dos dois lados. |
| 2026-10-05 | **Login fictício de volta** (`features/auth/LoginPage.tsx`, rota `/entrar`): e-mail + senha validados na API mock (`entrarComCredenciais`, senhas em `SENHAS_DEMO`, mesma mensagem para e-mail ou senha errados), botão mostrar/ocultar senha, painel "Acessos de demonstração" com e-mail e senha de cada perfil e botão "Usar este acesso" (preenche o formulário). Sem sessão, `Protegida` leva a `/entrar` e volta à página pedida; removido `entrarComPerfilPadrao`. Menu do usuário ganhou "Sair" (a troca de perfil continua). Acessos: ana.ribeiro@demo.poa e carlos.lima@demo.poa / executor123, beatriz.rocha@demo.poa / rt123, joana.martins@demo.poa / acs123, marcos.pereira@demo.poa / gestor123, paula.schmitt@demo.poa / admin123. Teste `data/api.test.ts`; 59 testes passando. |
| 2026-10-05 | Login: abaixo de "Entrar", separador "ou" e botão contornado "Entrar com gov.br" (marca em texto nas cores do gov.br; no protótipo mostra um aviso de que o gov.br fica para a versão final), no lugar da frase "Na versão final: login gov.br". Acessos de demonstração ordenados do menor ao maior nível (ACS, executores, RT, gestão, admin) em `listarAcessosDemo`; e-mail e senha em linhas separadas, sem quebrar a senha no meio. README na mesma ordem. |
| 2026-10-05 | Login: botão "Acessibilidade" (tamanho do texto, alto contraste, reduzir animações) no topo, ao lado do modo escuro. `Acessibilidade` ganhou `abrirPara="baixo"` (painel abre abaixo do botão, alinhado à direita) e fecha ao rolar a página. |
| 2026-10-05 | `docs/fluxograma-perfis.md`: fluxogramas em Mermaid do sistema por perfil (entrada e direcionamento, ACS, executor com nova testagem e seguimento do caso, RT, gestão, admin e o caminho de um caso entre os perfis), com tabela de telas por perfil e os logins de demonstração. Imagens SVG e PNG de cada diagrama em `docs/fluxogramas/` (geradas com mermaid-cli). |
| 2026-10-05 | Fluxogramas refeitos a pedido: um só por perfil (ACS, executor, RT, gestão, admin), cada um do login às tarefas principais, descrevendo o uso real (login por e-mail institucional ou gov.br, sem acessos de demonstração, troca de perfil nem restauração de dados). Removidos o diagrama de entrada separado, o do caminho do caso e as versões SVG; ficam só os 5 PNG em `docs/fluxogramas/`. Tabela do documento sem senhas (perfil, quem usa, escopo). |
| 2026-10-05 | Fluxogramas: versões horizontais (paisagem) dos 5 perfis em `docs/fluxogramas/*-horizontal.png`, mantendo as verticais. Cada etapa é uma faixa da esquerda para a direita (Entrada, depois as tarefas do perfil), com as faixas de cima para baixo; código Mermaid de cada uma em seções recolhíveis no fim de `docs/fluxograma-perfis.md`. |
| 2026-10-05 | Um acesso de demonstração por perfil: Carlos Eduardo Lima (segundo executor) saiu de `USUARIOS_DEMO` e de `SENHAS_DEMO`, então não aparece mais na tela de login, na troca de perfil nem em `/perfis`, e não entra mais com senha. Ele continua no seed como profissional da UBS (autor de testagens). README sem a linha dele. |
| 2026-10-05 | Perfis: textos deixam claro que o executor consulta o estoque mas não gerencia (`/perfis` ganhou "Consultar o estoque, sem gerenciar" e a descrição do nível 2 em `NIVEL_ACESSO` também); a responsável técnica "Gerencia o estoque: lotes, baixas e fechamento SISLOGLAB". Permissões sem mudança. |
| 2026-11-09 | **Aula de 09/11: o que é urgente fácil de achar.** (1) **Sino de alertas** na barra superior (`app/layout/SinoAlertas.tsx`): pendências vencidas e do dia, notificações a enviar (vermelho se fora do prazo), alertas de estoque e busca ativa, conforme as permissões do perfil; número vermelho se há alerta grave; gestão e admin não veem o sino. Lista montada pela regra pura `montarAlertas` (`domain/rules/alertas.ts`, com teste). `Suspenso` saiu do Topbar para `app/layout/Suspenso.tsx` (ganhou `classeGatilho`/`classePainel`; no celular o painel do sino ocupa a largura da tela). Ícone `alertas` (sino) no mapa de ícones. (3) **"Dar baixa"** no alerta de lote vencido do sino e do Painel (só com `estoque.gerir`): leva a `/estoque?baixa=<lote>`, que abre o diálogo de baixa preenchido; mensagem do alerta sem o "Dê baixa no estoque.". (2) **Próxima ação em destaque**: componente `ProximaAcao` (`seguimento/componentes.tsx`) com o que fazer em negrito, prazo e data limite, fundo vermelho/âmbar pela urgência e "e mais N pendências"; usado nos cartões do quadro do Seguimento (a coluna da lista ficou em negrito) e numa seção "Próxima ação" no topo da página da pessoa (casos em andamento, pelo prazo). (8) **Data de referência fixa**: `hojeISO()` devolve `DATA_REFERENCIA_DEMO` = 09/11/2026 e `agoraISO()`/`tempoRelativo` usam esse dia com a hora do relógio; rodapé e Configurações informam a data; `VERSAO_BANCO` = 5 (regenera dados antigos). docs/design-ihc.md e mapa do CLAUDE.md atualizados. 65 testes passando; verificado no navegador (RT, executor, ACS, gestão; desktop e celular) sem erros de console. |
| 2026-11-28 | **Trabalho 1.2, Etapa 3: feedback da professora.** (1) **Nome e motivo por perfil**: `PERSONA` (`domain/personas.ts`: nome da conta demo, quem é, motivo de uso, tarefas, o que não vê) exibida em `/perfis` (cartões com "Nome" e "Motivo de uso"), no menu do usuário (motivo do perfil em uso) e no Guia de interface. (2) **Perfil garantido pela conta**: removidos "Trocar perfil" do menu do usuário, "Usar este perfil" de `/perfis` e o `entrar(usuarioId)` exportado da API (a única entrada é `entrarComCredenciais`); "Sair e entrar como..." em `/perfis` leva ao login com o e-mail preenchido e o login encerra a sessão anterior (uma vez só). Sessão no localStorage virou `{ usuarioId, desde, bloqueada }`. **Bloqueio da tela**: após `MINUTOS_PARA_BLOQUEIO` = 10 sem uso (`useBloqueioPorInatividade` no AppShell) ou por "Bloquear tela" no menu; `TelaBloqueada` (`<dialog>` modal, foco na senha, Esc não fecha) só desbloqueia com a senha da mesma conta (`desbloquearSessao`); bloqueada, a API recusa tudo e recarregar não pula o bloqueio; o que estava aberto fica montado por baixo (inerte); sincroniza entre abas. Auditoria de entrada (com perfil), bloqueio, senha incorreta e desbloqueio. (3) **Usuário visível em todas as telas**: nome e "perfil, UBS" no botão do menu a partir de 640px e numa faixa abaixo da barra superior no celular (`Identidade.tsx`: `Avatar`, `perfilELotacao`); painel do sino no celular desce para não cobrir a faixa; menu do usuário rola em telas baixas. (4) **Evolução clínica**: "Histórico do caso" virou "Evolução clínica"; curva do VDRL em diluições com linha de meta e frase de leitura (regra pura `curvaSorologica`, com teste; gráfico com tabela); quadro "Quem vê esta evolução" (com qual conta você vê, como cada perfil vê, acessos e registros recentes da auditoria); `obterCaso` registra `caso.visualizar` (um a cada 10 min por pessoa) e devolve `acessos`. `InputSenha` foi para o design system (login e desbloqueio) e o olho nativo do Edge (`::-ms-reveal`) foi escondido, porque aparecia duplicado. Relatório `docs/relatorio-melhorias.md` (+ PDF); design-ihc.md, README, fluxograma-perfis.md e CLAUDE.md atualizados. Build e lint ok; verificado no Edge headless (desktop e celular, 14 checagens, sem erros de console). `npm test` não roda localmente com Node 26 (falha igual no código anterior); testes novos em `api.test.ts` e `seguimento.test.ts` precisam rodar com Node 22. |
| 2026-11-28 | Relatório de melhorias reescrito em texto corrido, na voz da dupla, com menos negrito e menos listas, a pedido do usuário. Conteúdo mantido; PDF gerado de novo. |
| 2026-11-28 | PDF do relatório com visual de relatório acadêmico: Times New Roman 12, texto justificado com recuo de parágrafo, margens 3/2 cm, títulos em preto, tabelas só com fios pretos (sem azul). |
| 2026-11-28 | Commit 2404b29 publicado: no GitHub Actions (Node 22) `npm test` passou, incluindo os testes novos, e o deploy no GitHub Pages terminou com sucesso. |
| 2026-12-04 | **Perfis fundidos: de 5 para 3.** `Perfil` agora é `equipe` (agente comunitário + executor, nível 1), `gestao` (responsável técnico + Gestão APS / Vigilância, nível 2) e `admin` (nível 3); cada perfil novo tem a soma das permissões dos dois antigos (`domain/permissoes.ts`, teste novo `permissoes.test.ts`). Rótulos "Equipe de saúde" e "Gestão e vigilância"; personas de Ana Paula Ribeiro (equipe) e Beatriz Rocha (gestão) cobrem os dois papéis. **Contas demo**: uma por perfil, `ana.ribeiro@demo.poa` / `equipe123`, `beatriz.rocha@demo.poa` / `gestao123`, `paula.schmitt@demo.poa` / `admin123`; Marcos Pereira saiu do seed e Joana Martins continua como agente comunitária (equipe, microárea 01) sem login demo. **Telas**: removidos o painel do ACS e o painel da rede (equipe e gestão usam o painel da UBS; a rede fica em Indicadores); busca ativa mostra motivo e agravo para todos e abre na microárea do usuário quando ele tem uma (filtro "Todas" disponível); cadastro de usuário: UBS obrigatória para equipe e gestão, microárea opcional (só agente comunitário); "Quem vê esta evolução", Ajuda e Guia de interface atualizados. `VERSAO_BANCO` = 6. README e docs/design-ihc.md atualizados. Typecheck e lint ok; `npm test` não roda localmente (Node 26). **Pendente**: refazer `docs/fluxograma-perfis.md` e as imagens de `docs/fluxogramas/` para 3 perfis (precisa do mermaid-cli); `docs/relatorio-melhorias.md` e `docs/guia-de-estilo.pdf` ainda descrevem 5 perfis. |
| 2026-12-04 | Plugin Impeccable (design) instalado no Claude Code e `/impeccable init` rodado: `PRODUCT.md` na raiz com usuários, propósito, posicionamento (a montante da notificação), contexto de uso, compromissos fixos (acessibilidade AA + Atkinson Hyperlegible; LGPD e sigilo) e princípios. Critério de sucesso registrado: uso real numa UBS. Decisão em aberto registrada: com a fusão dos perfis, o ACS passou a ver diagnóstico, o que conflita com o compromisso de sigilo. |
| 2026-12-04 | `/impeccable critique` das páginas e ícones (pergunta: "ficou demais para uma UBS?"): nota 27/40 (aceitável), 35 achados (6 P1, 16 P2, 13 P3). Principais: pendências ordenadas só por data (gestante sem tratamento aparece por último), ação principal do caso não é a mais urgente, rótulos da fita sobrepostos no celular, kanban como padrão, telefone da busca ativa pequeno, excesso de vermelho, contadores e ícones repetindo o mesmo fato. Relatório em `.impeccable/critique/`. Nenhuma tela alterada ainda. |
| 2026-12-04 | **Correções da revisão do Impeccable (os 6 achados graves) e sigilo do ACS.** (1) **Sigilo**: agente comunitário (equipe lotada numa microárea, `ehAgenteComunitario`) volta a ter só painel, busca ativa e registro de contato (`permissoesDe` em `domain/permissoes.ts`, com teste); na busca ativa vê "retorno pendente", sem agravo; o painel dele é a busca ativa da microárea com o aviso de sigilo; "Quem vê esta evolução" e Ajuda atualizados; `PRODUCT.md` registra a decisão. Joana Martins entra com `joana.martins@demo.poa` / `acs123` (fora da lista da tela de login, no README). (2) **Ordem de urgência** (`compararUrgencia` em `domain/rules/seguimento.ts`, com teste): vencidas primeiro, depois tratamento/dose antes de exame, parceria e notificação, gestante antes, prazo mais antigo antes; usada nas pendências de cada caso, no painel e na lista do seguimento (a gestante sem penicilina saiu do 9º lugar para o 2º). Linha do painel diz "Na busca ativa" quando a pessoa já perdeu o retorno. (3) **Página do caso**: cada pendência tem o próprio botão; o principal é o da pendência mais urgente (antes era a coleta mesmo com a 1ª dose vencida); Anotar e Encerrar foram para "Outras ações"; botões sem ícone. (4) **Celular**: fita do caso mostra "Etapa 3 de 5: Tratamento" abaixo de 640px (rótulos não se sobrepõem mais); Seguimento abre em lista por urgência (quadro continua como opção); busca ativa com botão "Ligar" de 44px, endereço em destaque e "Abrir no mapa". Build, lint e detector do Impeccable limpos; verificado no Edge headless (equipe e ACS, 1440px e 390px, sem erros de console). |
| 2026-12-04 | **Revisão do Impeccable: achados médios e de acabamento, mais pedidos da dupla.** Painel da equipe só com as pendências (números da UBS e gráfico ficam para a gestão, `indicadores.ubs`); cartão "Alertas" do painel e contadores do menu lateral removidos: o **sino** é a fonte única, e ganhou **"Limpar"** (`separarVistos`/`assinaturaAlerta` em `domain/rules/alertas.ts`, com teste; alerta volta se o conteúdo mudar; "Mostrar os já vistos"). Pendências e alertas de notificação só para quem pode enviar (API e sino). Vermelho uma vez só: prazo vencido dito pelo selo com a data ("vencido há 9 dias (31/10)", `PrazoBadge comData`), sem borda/fundo/ícone vermelho nos cartões do quadro, na `ProximaAcao` e nas linhas do painel; fita pequena saiu das linhas e cartões. Selo Gestante sem ícone; "SIF" virou "Sífilis"; títulos de cartão sem ícone; subtítulos explicativos das páginas retirados (pedido da dupla). Testagens: selo só para reagente/discordante/inválido, não reagentes numa linha. Testagem: reagentes primeiro, orientações dos não reagentes uma vez. Nova testagem: "Todos não reagentes" registra os primeiros testes de uma vez com o lote que vence primeiro; lote como texto com "Trocar lote" (só se há outro lote); sem selo "Em andamento" nem caixa verde repetida. Caso: "Quem vê" e a lista de campos da ficha recolhidos (ficha mostra % e o que falta), busca ativa dentro de "Próximas ações", erro com "Voltar ao seguimento"/"Buscar pessoa" (`EstadoErro saidas`). Notificações sem coluna Destino (só a exceção na linha) e sem barra: "92%. Falta: Nome da mãe". Busca ativa "aberta há N dias". Pessoas sem "Gestante —". Aba "7 dias". Ajuda: Guia de interface virou link no fim. Rodapé numa linha. Busca global escondida nas listas com busca própria. Ícone do tema sem efeito de mola; placeholder com contraste maior; listas do estoque sem caixa dentro do cartão ("Cobertura" virou "Estoque dura"). **Linha inteira clicável** nas tabelas (`DataTable destino`). **Pessoa em situação de rua**: caixa no cadastro dispensa o endereço (Portaria GM/MS nº 940/2011) e pede "Onde costuma ficar"; busca ativa, página da pessoa e ficha mostram o ponto de referência (`enderecoDeExibicao`/`enderecoParaMapa` em `domain/rules/pessoa.ts`, com teste); seed com ~1 em 30 por UBS, `VERSAO_BANCO` = 7. **Documentos**: `docs/fluxograma-perfis.md` e imagens refeitos para 3 perfis (`1-equipe`, `2-gestao`, `3-administracao`, vertical e horizontal; renderizados com a biblioteca mermaid no Edge headless); `docs/relatorio-melhorias.md` e PDF atualizados (acessos, personas, item 6, roteiro); design-ihc.md, PRODUCT.md e CLAUDE.md atualizados. Build, typecheck e lint ok; verificado no Edge headless (equipe e gestão, 1440px e 390px, sem erros de console). `npm test` não roda localmente (Node 26). `docs/guia-de-estilo.pdf` removido a pedido da dupla (estava desatualizado; o Guia de interface do app cobre o conteúdo). |
| 2026-12-04 | **Menos texto explicativo dentro do sistema** (pedido da dupla). Menu do usuário só com nome, cargo, e-mail e perfil (saíram escopo, motivo de uso, "Conectado desde…" e as dicas de bloquear/sair). Saíram as dicas de campo (Nova testagem, cadastro de pessoa, ações do caso, busca ativa), as descrições das caixas de gestante/exposição, o aviso "O que acontece ao finalizar", os avisos informativos de Perfis, Auditoria, Login, Estoque (SISLOGLAB) e do painel do agente comunitário, as linhas de ajuda de Acessibilidade e o aviso "Protótipo" da tela bloqueada. **Rodapé removido**: versão e data da demonstração foram para o fim da Central de ajuda. CLAUDE.md, design-ihc.md e relatório (md e PDF) atualizados. Typecheck e lint ok. |
| 2026-12-04 | **Validação de tamanho e tipo dos campos** (pedido da dupla). Regras em `domain/rules/campos.ts` (com teste): `LIMITE` por campo de texto (nome 100, logradouro 100, bairro 60, anotação 600…) usado no `maxLength` e na validação; nome só com letras; número do endereço só número (com letra) ou "s/n"; e-mail, lote e protocolo com formato; quantidades e prazos inteiros com máximo (`inteiroEntre`, `MAXIMO`). CPF, CNS e telefone com máscara enquanto se digita (letras são descartadas). `Input` ganhou `mascara`; `Textarea` com limite mostra "N de 600 caracteres". Aplicado em cadastro de pessoa, usuários e parâmetros, entrada e baixa de lote, ações do caso, protocolo da notificação, observações, buscas e login; a API mock confere nome, telefone, e-mail, lote e quantidade (mesmo contrato do backend). **"Ignorado"** (código 9 do SINAN) aparece como "Não quis declarar" (raça/cor) e "Não sabe informar" (escolaridade). Verificado no Edge headless, sem erros de console; typecheck e lint ok. |
| 2026-12-04 | **Nova revisão do Impeccable: 27/40** (igual, por outros motivos; 37 achados: 2 P1, 13 P2, 22 P3; relatório em `.impeccable/critique/`). **Corrigidos os 5 prioritários.** (1) **Dose atrasada**: com mais de 14 dias sem a dose seguinte (PCDT IST), a pendência e a ação principal viram "Reiniciar esquema" (`esquemaInterrompido`, ação `reiniciar_esquema` em `domain/rules/seguimento.ts`, com teste); o esquema antigo fica em `tratamento.interrompidos` e na evolução clínica, com "Desfazer"; o diálogo da dose avisa o intervalo antes de enviar; a busca ativa da dose continua (mesma chave). (2) **Erro em diálogo**: os avisos (toasts) vão para dentro do diálogo modal aberto, por cima do fundo e clicáveis (`ui/Toast.tsx`). (3) **Orientações no momento certo**: busca com menos de 3 letras/4 dígitos pede mais em vez de "Ninguém encontrado… cadastre"; quem não envia a notificação vê "aguarda envio pela gestão" em cinza, fora das ações; anotação e parceria com a nota de LGPD como texto de exemplo. (4) **Gestante primeiro**: busca ativa ordenada por prioridade (`compararBuscaAtiva`, com teste), selo "Prioridade" para o agente comunitário (sem gestação nem agravo; teste de API) e "Gestante" para a equipe; parceria de gestante sobe ao peso do diagnóstico em `compararUrgencia`. (5) **Sino e Notificações**: alertas de estoque só para quem gere o estoque; pendências vencidas dizem quantas são de gestante; ficha "Pronta" ou "Falta: X" (sem %); os 4 números viraram uma linha "N fora do prazo"; o aviso de destino virou nota abaixo da tabela. Testes: 100/100 (rodados no Node 26 empacotando com o rolldown do projeto e um shim do Vitest, já que `npm test` não roda nesta máquina); build e lint ok; verificado no Edge headless (gestão, equipe e ACS; 1440 e 390), sem erros de console. |
| 2026-12-04 | **Nova testagem, passo 3: menos texto nos resultados** (pedido da dupla). Os cartões Não reagente / Reagente / Inválido ficaram só com o rótulo; a explicação de como ler o dispositivo abre num botão "?" ao lado de "Resultado da leitura", com o desenho da janela do teste (linhas C e T) para cada resultado. `RadioCards` ganhou a opção `ajuda` (botão com `aria-expanded`). O painel desce com animação (altura e opacidade, 250 ms; some com "reduzir animações"), e o círculo do "?" ficou menor (28 px) para não encostar no texto, mantendo a área de toque de 44 px. Verificado no Edge headless (1440 e 390), sem erros de console; build e lint ok. |
| 2026-12-04 | **Dose de penicilina no mesmo dia** (achado da dupla). Dava para registrar a 2ª dose no mesmo dia da 1ª: a regra só barrava data anterior. Agora a dose seguinte exige 7 dias da anterior (`INTERVALO_MINIMO_DOSES_DIAS`, esquema semanal), na regra (`aplicarAcao`, com teste) e no diálogo: a data mínima é a da dose anterior + 7, e, se o prazo ainda não chegou, o diálogo só informa "a partir de dd/mm/aaaa", sem botão de registrar. Testes 102/102 (rolldown + shim), verificado no Edge headless; build e lint ok. |
| 2026-12-04 | **Indicadores do financiamento e da vigilância** (falas da dupla). A tela de Indicadores ganhou abas por bloco. **Pré-natal (C3, cofinanciamento federal)**: gestantes em pré-natal hoje, testes de sífilis, HIV e hepatites B e C até a 13ª semana e repetição de sífilis e HIV a partir da 28ª (`domain/rules/prenatal.ts`, com teste), e a lista nominal "Gestantes a testar" da própria UBS (quem fecha a janela antes vem primeiro, botão "Testar"); a visão da rede continua agregada. **Sífilis na gestação (PIAPS, Indicador 4)**: positividade em gestantes, penicilina iniciada com notificação enviada, parceria testada, tratada no dia do teste e 3 doses. **Vigilância (RDQA)**: testes aplicados por agravo (cada kit, inclusive repetição) e por UBS, vinculação ao cuidado em até 30 dias (HIV e hepatites fora da gestação) e equidade (raça/cor, faixa etária, sexo, situação de rua). **Cascata do cuidado** como antes. A comparação entre UBS e a tabela por coordenadoria mostram os indicadores da aba aberta; o CSV leva todos. Fora por falta de dado no modelo: equipe (INE), identidade de gênero, testes de gravidez/dengue/COVID. Testes das regras com construtores em `src/test/fixtures.ts`. Verificado no Edge headless (1440 e 390), sem erros de console. |
| 2026-12-04 | **Seed com no máximo 30 gestantes** (commit da dupla): `pre_natal` sorteado menos e limitado a 27 vagas + 3 cenários-vitrine, com teste em `seed.test.ts`. Depois, `VERSAO_BANCO` = 8 para quem já tinha o banco antigo no navegador receber o seed novo. |
| 2026-12-07 | **Gestão e vigilância sem o atendimento** (pedido da dupla). O perfil `gestao` deixou de ter `testagem.registrar`, `pessoa.editar`, `caso.editar` e `busca.registrar`: some "Nova testagem" do menu e do painel, cadastro de pessoa, condutas do caso, "Completar cadastro" da notificação e registro de contato da busca ativa (a API mock também recusa). Continua consultando testagens, pessoas, seguimento e busca ativa. **Painel próprio da gestão** (`PainelGestao`): notificações a enviar, alertas do estoque, "Na UBS agora" com pendências vencidas da equipe (e de gestante) em número, e gráfico semanal; botão principal "Indicadores". O painel da equipe ficou só com as pendências. O sino da gestão traz só notificações e estoque (pendências e busca ativa ficam com quem atende). Seed: só a equipe executa testagens; entradas de lote e envios de notificação ficam com a gestão (`VERSAO_BANCO` 9). Persona, nível de acesso, Guia de interface, `PRODUCT.md`, `docs/design-ihc.md` e `docs/fluxograma-perfis.md` atualizados. Testes 115/115, build e lint ok. |
| 2026-12-07 | **Imagens dos fluxogramas da gestão refeitas** (`docs/fluxogramas/2-gestao.png` e `2-gestao-horizontal.png`) a partir do Mermaid de `docs/fluxograma-perfis.md`: painel da gestão, acompanhamento só para consulta e "Pedir à equipe que complete" a ficha. Geradas com mermaid-cli 12 (tema clássico, `wrappingWidth` 400, escala 2). |
| 2026-12-07 | **Imagens dos fluxogramas da equipe e da administração refeitas** (`docs/fluxogramas/1-equipe*.png` e `3-administracao*.png`) do mesmo jeito que as da gestão: as seis agora têm o mesmo tema e a mesma resolução (1568 px de largura), com os rótulos sem quebra extra de linha. Retirada a linha `Co-Authored-By` dos commits. |
| 2026-12-07 | **Abas: botão na linha das abas e sem barra de rolagem falsa** (pedido da dupla). `Tabs` ganhou `acoes`: o "Novo usuário" das Configurações foi para a linha das abas, à direita, em vez de ocupar uma linha sozinho (no celular fica numa linha própria acima das abas, para não espremê-las). A barra de abas mostrava uma barra de rolagem vertical no Safari: o sublinhado da aba ativa (`-mb-px`) passava 1px da caixa com `overflow-x-auto`; a linha de baixo virou sombra interna e a barra ganhou `overflow-y-hidden` (vale para Configurações, Estoque, Notificações e Indicadores). Conferido no Chromium headless (1440 e 390 px); build, testes e lint ok. |
| 2026-12-07 | **Correção: "Acesso restrito" logo depois do login.** O login voltava à última página aberta antes de a sessão cair (estado `de`), sem conferir se a conta que entrou pode abri-la: com a sessão da equipe encerrada em outra aba na nova testagem, quem entrava como gestão caía em "Acesso restrito". Novo `app/rotas.ts`: `PERMISSAO_DA_ROTA` (fonte única da permissão de cada rota, usada pelo router) e `destinoAposEntrar` (volta à página pedida só se a conta pode abri-la; senão, painel; ignora endereço externo), com teste `rotas.test.ts`. "Acesso restrito" agora dá título à aba (antes ficava "Entrar"). `useTrocaDeSessao` devolve o tipo do resultado. Build e lint ok; verificado no Chromium headless (antes: `/testagem/nova` com "Acesso restrito"; depois: Painel). |
| 2026-12-07 | **Nova testagem, passo 3: testes em 2 colunas a partir de 1280 px** (pedido da dupla). Os cartões de cada agravo ficavam um embaixo do outro até 1536 px (`2xl`), então no notebook só cabia um teste por vez; agora a grade 2×2 (2 em cima, 2 embaixo) começa em 1280 px (`xl`). Cartões sem outra mudança. |
| 2026-12-07 | **Nova testagem: botões da tela "Testagem registrada" organizados** (pedido da dupla). Os botões ficavam soltos numa fileira que quebrava sem ordem (casos, "Ver testagem" e "Nova testagem" misturados). Agora os casos abertos ficam numa grade de 2 colunas com botões do mesmo tamanho (com número ímpar, o último ocupa a linha toda; no celular, um por linha) e, abaixo de uma linha divisória, "Ver testagem" e "Nova testagem" lado a lado. Build e lint ok; verificado no Chromium headless (4 e 3 casos a 1435 px, 4 casos a 390 px). |
| 2026-12-07 | **Correção: painel de Acessibilidade cortado com zoom alto** (achado da dupla, no Safari). Com zoom, a barra lateral passava a rolar e o Safari cortava o painel (mesmo com posição fixa) na borda da barra, com a barra de rolagem por cima. Agora só o menu rola: o rodapé da barra lateral (tema e Acessibilidade) fica fora da área de rolagem, sempre visível embaixo, no desktop e na gaveta do celular. A barra lateral ganhou `z-30`: por ser `sticky`, ela prendia o `z-index` do painel e campos da página (busca do Seguimento) passavam por cima dele. Build, lint e testes ok; verificado no WebKit e no Chromium headless com o menu rolando (texto em 137%) e na gaveta. |
| 2026-12-07 | **Correção: aba do item ativo cortada com zoom alto** (achado da dupla, no Safari). Com o menu lateral rolando, a barra de rolagem (12 px) ficava entre a aba do item ativo e a página e quebrava a aba encaixada. O menu do desktop rola sem barra visível (classe `rolagem-sem-barra` em `index.css`); continua rolando com trackpad, roda do mouse, toque e Tab, e o rodapé (tema e Acessibilidade) segue sempre visível. Build, lint e testes ok; verificado no WebKit e no Chromium headless (Painel e Seguimento, texto em 137%, menu rolado). |
| 2026-12-07 | **Menu lateral da gestão só com a parte de gestão** (pedido da dupla). A gestão e vigilância via no menu Testagens, Pessoas, Seguimento de casos e Busca ativa (atendimento da equipe, que ela só consulta). Agora tem menu próprio: grupo "Gestão" com Painel, Notificações, Estoque de testes e Indicadores, e "Sistema" com Auditoria e Ajuda. `menuDe(usuario)` em `app/navegacao.ts` monta o menu da conta (com teste `navegacao.test.ts`); permissões sem mudança, então a gestão continua abrindo o caso de uma notificação e as outras consultas pelos links das telas. design-ihc.md, fluxograma-perfis.md e CLAUDE.md atualizados. |
