# CLAUDE.md

Sistema web de gestão da testagem rápida (HIV, sífilis, hepatites B/C) em UBS de Porto Alegre.
Trabalho de IHC de Edgar Oliveira e Handriel Scheffer.

## Regra obrigatória
- `TODO.md` é o plano vivo do projeto. **Antes de trabalhar, leia-o. Depois de qualquer alteração,
  atualize os checkboxes e adicione uma linha no "Registro de alterações"** (data + o que mudou).

## Convenções
- Interface, rótulos e textos em português do Brasil; código (identificadores) em português quando
  for termo do domínio (testagem, caso, lote) e inglês para termos técnicos genéricos.
- Regras clínicas/negócio ficam em `src/domain/rules` como funções puras, sempre com teste.
- Telas nunca acessam o store diretamente: usam os hooks de `src/data/hooks` → `src/data/api`.
  A API mock tem o mesmo contrato do futuro backend (`trabalho-ihc-backend`).

## Comandos
- `npm run dev` — servidor de desenvolvimento
- `npm run build` — typecheck + build de produção
- `npm test` — testes (Vitest)
- `npm run lint` — oxlint (os avisos `only-export-components` são conhecidos e não afetam produção)

## Mapa do código (consulte antes de buscar no projeto)
Caminhos relativos a `src/`. Atualize esta seção ao criar, mover ou renomear arquivos.

**Domínio (regras puras, com teste ao lado: `*.test.ts`)**
- `domain/types.ts` — todos os tipos (Pessoa, Testagem, Caso, Notificacao, LoteInsumo, Usuario...).
- `domain/rotulos.ts` — rótulos pt-BR de enums (agravo, sexo, raça/cor, status, motivo...). Texto de opção de select mora aqui.
- `domain/permissoes.ts` — perfis (`equipe` = ACS + executor, `gestao` = RT + Gestão APS, sem permissões de atendimento, `admin`), matriz de permissões, `pode()`/`permissoesDe()` (agente comunitário = equipe com microárea: só busca ativa, sem dado clínico, `ehAgenteComunitario`), níveis de acesso.
- `domain/personas.ts` — `PERSONA` de cada perfil: nome, quem é, motivo de uso, tarefas, o que não vê.
- `domain/parametros.ts` — prazos e estoque mínimo padrão; `MINUTOS_PARA_BLOQUEIO` (tela bloqueia sem uso).
- `domain/rules/fluxograma.ts` — interpretação dos testes rápidos (HIV TR1/TR2, sífilis, hepatites) e condutas.
- `domain/rules/seguimento.ts` — caso: criação, status derivado, pendências/prazos e ordem de urgência (`compararUrgencia`; parceria de gestante sobe), ações (`aplicarAcao`), intervalo mínimo de 7 dias entre doses (`INTERVALO_MINIMO_DOSES_DIAS`), esquema interrompido (> 14 dias entre doses: `esquemaInterrompido`, ação `reiniciar_esquema`, doses antigas em `tratamento.interrompidos`), desfazer registros, etapas da fita, ordem da busca ativa (`compararBuscaAtiva`: gestante primeiro).
- `domain/rules/notificacao.ts` — quando o caso é notificável, destino, prazo e completude da ficha.
- `domain/rules/estoque.ts` — FEFO, alertas de validade/mínimo, resumo por tipo, fechamento SISLOGLAB (CSV).
- `domain/rules/alertas.ts` — `montarAlertas`: lista do sino (pendências, notificações, estoque, busca ativa), graves primeiro; `separarVistos`/`assinaturaAlerta` ("Limpar" do sino).
- `domain/rules/indicadores.ts` — indicadores por UBS/território, em 4 blocos: pré-natal (C3), sífilis na gestação (PIAPS), vigilância (produção por agravo, vinculação em 30 dias `PRAZO_VINCULACAO_DIAS`, equidade por raça/cor, faixa etária, sexo e situação de rua) e cascata do cuidado; `gestantesEmPreNatal`.
- `domain/rules/prenatal.ts` — `situacaoPreNatal`: testes do 1º trimestre (sífilis, HIV, hepatites B e C até a 13ª semana) e repetição no 3º (sífilis e HIV a partir da 28ª), janela pendente; DUM estimada pela idade gestacional quando falta.
- `domain/rules/documentos.ts` — CNS/CPF (validar, formatar, mascarar), telefone.
- `domain/rules/campos.ts` — `LIMITE` (tamanho máximo de cada campo de texto) e `MAXIMO` (numéricos); formato de nome, número do endereço, e-mail, lote, protocolo; `inteiroEntre`; máscaras de CPF, CNS e telefone enquanto se digita.
- `domain/rules/pessoa.ts` — `nomeDeExibicao` (nome social), texto de busca, `enderecoDeExibicao`/`enderecoParaMapa` (pessoa em situação de rua: ponto de referência no lugar do endereço).

**Dados (API mock com o contrato do futuro backend)**
- `data/api.ts` — um export por endpoint; aplica permissões e auditoria. `data/hooks.ts` — hooks TanStack Query que as telas usam. Senhas fictícias do login: `SENHAS_DEMO` em `api.ts`.
- `data/operacoes.ts` — escritas compartilhadas por API e seed (registrar testagem, ações do caso, notificação, busca ativa).
- `data/seed.ts` — dados fictícios determinísticos; `data/banco.ts` — estrutura e `VERSAO_BANCO` (subir ao mudar o seed); `data/store.ts` — localStorage.

**App e layout**
- `app/router.tsx` — rotas. `app/rotas.ts` — `PERMISSAO_DA_ROTA` (permissão de cada rota) e `destinoAposEntrar` (para onde ir depois do login: a página pedida só se a conta pode abri-la). `app/navegacao.ts` — itens e grupos do menu lateral; `menuDe(usuario)` monta o menu da conta (a gestão tem menu próprio, só com a parte de gestão).
- `app/sessao.tsx` — sessão demo (sem sessão → `/entrar`; bloqueada → `TelaBloqueada` por cima), `useBloqueioPorInatividade`, `usePode`, bloqueio por permissão. `app/preferencias.tsx` — fonte, alto contraste, tema, animações.
- `app/versao.ts` — versão mostrada no fim da Central de ajuda (data do último commit, injetada pelo `vite.config.ts`).
- `app/layout/` — `AppShell` (estrutura, sem rodapé), `Sidebar`, `Topbar` (identidade do usuário em todas as telas, menu do usuário, bloquear tela, sair), `TelaBloqueada` (desbloqueio com a senha da mesma conta), `Identidade` (`Avatar`, `perfilELotacao`), `SinoAlertas` (sino da barra superior, fonte única de alertas, com "Limpar"), `Suspenso` (painel suspenso do sino e do menu do usuário), `BuscaGlobal` (busca de pessoas, atalho `/`; escondida nas listas que têm busca própria), `Acessibilidade`, `AlternarTema`, `Logo`.

**Design system (`components/`)**
- `ui/Form.tsx` — `Field` (rótulo/dica/erro), `GrupoCampos`, `Input` (com `mascara`), `InputData` (dd/mm/aaaa), `InputSenha`, `Select`, `Textarea` (contador quando tem `maxLength`), `Checkbox`, `RadioCards` (com `ajuda`: botão "?" que abre a explicação das opções), `Segmented`.
- `ui/Layout.tsx` — `PageHeader` (título, trilha, título da aba), `Resumo`/`Stat`, `Medidor`, `Stepper`, `LinhaDoTempo`, `DescricaoLista`, `Meta`.
- `ui/Dialog.tsx` — `Dialog` (com `alteracoesPendentes`) e `ConfirmDialog`. `ui/Toast.tsx` — avisos, com ação opcional ("Desfazer"); com diálogo modal aberto, os avisos vão para dentro dele (senão ficariam atrás do fundo).
- `ui/Badge.tsx` — `Badge`, `AgravoBadge`, `GestanteBadge`, `PrazoBadge`, `StatusCasoBadge`. `ui/FitaDoCaso.tsx` — trilha do caso.
- `ui/Button.tsx`, `ui/Card.tsx`, `ui/Tabs.tsx`, `ui/DataTable.tsx` (tabela que vira cartões no celular; `destino` torna a linha inteira clicável), `ui/Feedback.tsx` (Carregando, EstadoVazio, EstadoErro, Aviso).
- `icones.ts` — mapa único de ícones (`ICONE`). `graficos/GraficoBarras.tsx` — gráfico com alternativa em tabela.
- `index.css` — tokens de cor (claro, escuro, alto contraste), fontes, barras de rolagem.

**Utilitários (`lib/`)**
- `datas.ts` — `hojeISO`/`agoraISO` usam a data fixa `DATA_REFERENCIA_DEMO` (09/11/2026); formatar datas, somar dias, idade, máscara dd/mm/aaaa. `texto.ts` — `plural()`. `cn.ts` — classes.
- `estadoNaUrl.ts` — `useEstadoNaUrl`/`useBooleanoNaUrl`: filtros e abas guardados na URL.

**Testes**: `test/setup.ts` (Vitest) e `test/fixtures.ts` (construtores de pessoa gestante e testagem para os testes das regras).

**Telas (`features/`)**
- `auth/LoginPage.tsx` — login fictício (`/entrar`): e-mail + senha da API mock e lista de acessos de demonstração.
- `painel/` — painel por perfil (equipe = pendências de seguimento; gestão = notificações a enviar, alertas do estoque e números da UBS, sem atendimento; agente comunitário = busca ativa; admin).
- `testagem/` — `NovaTestagemPage` (assistente em 4 passos), `TestagensPage` (lista), `TestagemDetalhePage`.
- `pessoas/` — lista, detalhe, `PessoaFormulario` (cadastro, zod) usado na página e no diálogo do assistente.
- `seguimento/` — `SeguimentoPage` (quadro/lista), `CasoDetalhePage` (ações, evolução clínica com curva do VDRL, quem vê o caso, notificação), `componentes.tsx` (lista de pendências, `ProximaAcao` em destaque, usada também na página da pessoa).
- `busca-ativa/`, `notificacoes/`, `estoque/`, `indicadores/`, `auditoria/`, `config/` — uma página cada. `IndicadoresPage`: abas Pré-natal (C3, com a lista nominal "Gestantes a testar" da própria UBS), Sífilis na gestação (PIAPS), Vigilância (RDQA) e Cascata do cuidado; comparação entre UBS e tabela por coordenadoria seguem a aba aberta.
- `ajuda/` — Central de ajuda (FAQ, fluxogramas, teclado), `GuiaInterfacePage` (paleta, tipografia, ícones), `PerfisPage`.

**Documentação**: `TODO.md` (plano e registro de alterações), `PRODUCT.md` (contexto do produto para o Impeccable: usuários, propósito, compromissos fixos), `docs/design-ihc.md` (decisões de IHC), `docs/fluxograma-perfis.md` (fluxogramas dos 3 perfis, imagens em `docs/fluxogramas/`; atualizar ao mudar telas ou permissões), `docs/relatorio-melhorias.md` (Trabalho 1.2, Etapa 3: correções dos itens 6 a 10), `README.md`.
