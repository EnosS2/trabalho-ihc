# Design de interação e interface — Testagem UBS

Documento de IHC do sistema de gestão da testagem rápida em UBS (Edgar Oliveira e Handriel Scheffer).
A mesma informação aparece, com os componentes reais, em **Ajuda → Guia de interface** (`/ajuda/guia-de-interface`).

---

## 1. Perfis de usuários (níveis de acesso)

O sistema tem três perfis em níveis hierárquicos. Eram cinco; agente comunitário e executor viraram um perfil só
(equipe de saúde), e responsável técnico e Gestão APS / Vigilância viraram outro (gestão e vigilância). A gestão
não faz o atendimento (testar, cadastrar, registrar conduta ou contato da busca ativa): só consulta o que a equipe
registra e cuida do estoque, das notificações, dos indicadores e da auditoria. Por isso o menu lateral da gestão tem só
Painel, Notificações, Estoque, Indicadores, Auditoria e Ajuda; testagens, pessoas e casos ela abre pelos links das
próprias telas (o caso de uma notificação, por exemplo). O menu, as rotas, os botões e a API aplicam a mesma matriz
de permissões (`src/domain/permissoes.ts`). A API não depende do menu escondido: ela recusa o que o perfil não pode fazer.

| Nível | Perfil | Quem é | Escopo dos dados |
|---|---|---|---|
| 1 | Equipe de saúde | Agente comunitário (ACS) e executor(a) de teste rápido: enfermeiro(a) ou técnico(a) | A própria UBS |
| 2 | Gestão e vigilância | Responsável técnico(a) (RT) da UBS e Gestão APS / Vigilância (DVS) | A própria UBS, com funções de gestão; das outras UBS, **só agregado** |
| 3 | Administração do sistema | Suporte de TI | Configuração, **sem dado clínico** |

### Pessoa típica de cada perfil (nome e motivo de uso)

Cada perfil tem uma persona, com o nome da conta de demonstração, para quem testa reconhecer a pessoa ao entrar.
A mesma informação aparece em `/perfis`, no menu do usuário (motivo do perfil em uso) e no Guia de interface.
Fonte única: `src/domain/personas.ts`.

| Perfil | Nome | Quem é | Motivo de uso | O que não vê |
|---|---|---|---|---|
| Equipe de saúde | Ana Paula Ribeiro | Enfermeira da UBS Glória; faz testes rápidos o dia todo. O perfil vale também para técnicos e agentes comunitários, que usam o celular nas visitas | Registrar o teste seguindo o fluxograma sem errar a sequência, não perder quem aguarda confirmatório ou tratamento e localizar quem perdeu um retorno | Outras UBS; gestão de estoque, notificação e usuários |
| Gestão e vigilância | Beatriz Rocha | Enfermeira RT da UBS Glória; responde pela unidade. O perfil vale também para a Gestão da APS e a DVS | Evitar que kits vençam ou faltem, notificar no prazo e comparar a unidade com as outras UBS e territórios | Pessoas de outras UBS (só números agregados); configuração do sistema |
| Administração | Paula Schmitt | Suporte de TI da Secretaria | Liberar e bloquear acessos, ajustar prazos e investigar na auditoria quem fez o quê | Dados clínicos e cadastros de pessoas |

### Como o sistema garante que o perfil é de quem está usando

- **O perfil vem da conta, não da tela.** A sessão guarda só a conta autenticada (e-mail e senha; na versão final,
  gov.br). A cada chamada, a API lê o perfil da conta e aplica a matriz de permissões. Não existe troca de perfil
  dentro da sessão: o antigo seletor "Trocar perfil" foi removido. Para usar outra conta, é preciso sair e digitar
  a senha dela.
- **Bloqueio da tela.** O computador da UBS é compartilhado. Depois de 10 minutos sem uso (`MINUTOS_PARA_BLOQUEIO`),
  ou pelo "Bloquear tela" no menu do usuário, a tela bloqueia. Enquanto bloqueada, a API não responde nada. Só a
  senha **da mesma conta** desbloqueia; a de outra conta é recusada. Quem não é a pessoa usa "Sair e entrar com
  outra conta". O que estava aberto continua por baixo, então ninguém perde o que digitou. Recarregar a página
  não pula o bloqueio.
- **Rastro.** Entrada, saída, bloqueio, senha errada, desbloqueio e cada abertura de caso ficam na auditoria.
- **Identidade sempre à vista.** Nome, perfil e UBS de quem está conectado aparecem no alto de todas as telas
  (ver seção 3).

**Minimização de dados (LGPD).** Cada perfil vê só o necessário. Equipe e gestão veem dados identificados só da
própria UBS; das outras UBS, a gestão vê apenas números agregados. O agente comunitário está no perfil da equipe,
mas, lotado numa microárea, vê só a busca ativa (nome, endereço e telefone de quem precisa voltar, sem o motivo
clínico) e não abre caso, testagem nem cadastro. O administrador vê usuários e auditoria.
CNS e CPF aparecem mascarados nas listas (`•••• 1234`) e só se revelam no cadastro, por ação explícita. Toda
visualização de cadastro é registrada na auditoria.

## 2. Ações e interfaces para cada perfil

| Perfil | Telas | Principais ações |
|---|---|---|
| Equipe de saúde | Painel do dia, Nova testagem, Testagens, Pessoas, Seguimento, Busca ativa | Registrar a testagem guiada pelo fluxograma; cadastrar pessoa; registrar coleta, resultado, doses, VDRL, parcerias e desfecho; ligar com um toque e registrar visita, telefonema ou mensagem (o agente comunitário abre a busca ativa na própria microárea) |
| Gestão e vigilância | Painel da gestão, Estoque, Notificações, Indicadores (UBS e rede), Auditoria; Testagens, Pessoas, Seguimento e Busca ativa só para consulta | Entrada, baixa e ajuste de lotes; fechamento SISLOGLAB (CSV); conferir completude e registrar envio da notificação; comparar coordenadorias e UBS; exportar CSV |
| Admin | Painel administrativo, Configurações, Auditoria | Usuários e lotação; prazos e estoque mínimo; restaurar demonstração |

Cada perfil entra num **painel próprio** com as tarefas do dia, sem telas que não usa.

**Fluxos-chave**
- **Nova testagem (assistente em 4 etapas).** Pessoa → Contexto → Testes → Conduta. Na etapa de testes, o sistema lê o
  fluxograma do Ministério da Saúde e indica o próximo teste (ex.: TR1 reagente pede TR2 de outro fabricante). Também
  sugere o lote que vence primeiro (FEFO). O botão de avançar só libera quando o fluxograma termina (prevenção de erro).
  Se for gestante com sífilis reagente, o sistema pergunta se a 1ª dose foi aplicada, conforme a Nota Técnica CAIST/SMS.
- **Seguimento do caso.** Uma trilha mostra Teste → Confirmação → Tratamento → Seguimento → Desfecho. As ações são
  contextuais: só aparece o botão que faz sentido no momento (reconhecer em vez de lembrar).
- **Evolução clínica (detalhe do caso).** Para quem tem acesso (equipe de saúde e gestão da UBS), a evolução é uma linha do
  tempo única, do registro mais recente ao mais antigo: teste rápido, coleta e resultado do confirmatório, início
  do tratamento e cada dose, exames de seguimento, tentativas de busca ativa, anotações da equipe (com autor),
  notificação e desfecho. Na sífilis, acima da linha do tempo, um gráfico mostra a **titulação do VDRL ao longo do
  tempo** em diluições, com a linha de meta (2 diluições abaixo do título inicial) e uma frase de leitura
  ("resposta adequada", "investigar falha ou reinfecção"); o gráfico tem alternativa em tabela. Ao lado, o quadro
  **"Quem vê esta evolução"** diz com qual conta você está vendo, como cada perfil vê (ou não vê) o caso e lista os
  últimos acessos e registros, tirados da auditoria. Abrir o caso gera um registro de acesso (um a cada 10
  minutos por pessoa). Quem não tem acesso não vê a evolução: equipe e gestão de outras UBS não veem o caso (a
  gestão vê só números agregados); a administração, só a auditoria.
- **Busca ativa.** É criada automaticamente quando alguém perde um prazo presencial e resolvida automaticamente quando a pendência é registrada.

## 3. Composição

### Layout adotado
- **Casca da aplicação:** barra lateral escura (navegação global agrupada por etapa do trabalho: Atendimento,
  Acompanhamento, Gestão, Sistema) + barra superior (busca, alertas e **identidade de quem está conectado**: nome, perfil e UBS); preferências de
  visualização (tema e acessibilidade) no rodapé da barra lateral
  + área de conteúdo com largura máxima de 80rem.
- **Página:** trilha de navegação → título (h1) e descrição → **uma** ação primária à direita → conteúdo principal à
  esquerda e apoio à direita (leitura em "F"). No painel, o conteúdo principal é a fila de pendências; os números
  da UBS ficam na coluna de apoio, como linhas (número + o que ele conta), não como uma fileira de cartões.
- **Superfícies:** painéis ficam no plano da página (borda fina, sem sombra); sombra só no que flutua sobre ela
  (menus, diálogos, avisos). O raio também informa: painel 8px, controle 6px, selo de agravo 2px, selo de status
  em pílula. Dentro de um painel, itens são linhas separadas por fios, não cartões dentro de cartões.
- **Fita do caso (elemento de identidade):** a trilha do cuidado (teste rápido → confirmação → tratamento →
  seguimento sorológico → desfecho) é desenhada como a janela do cassete de teste rápido, com uma faixa por etapa,
  como as linhas C e T. Faixa azul = concluída; âmbar = em andamento; vermelha = em andamento com prazo vencido;
  apagada = futura. A versão compacta aparece em cada pendência do painel, em cada cartão do quadro de seguimento
  e na lista de casos; a completa abre o detalhe do caso. A regra que calcula a etapa é `etapasDoCaso`
  (`src/domain/rules/seguimento.ts`, com teste). É o único elemento "ousado" da interface; o resto fica quieto.
- **Formulários longos:** barra de ações fixa no rodapé (Voltar / Continuar / Finalizar).
- **O que é urgente, fácil de achar (aula de 09/11):**
  - **Sino de alertas** na barra superior, ao lado do menu do usuário, visível em qualquer tela. Junta as
    pendências vencidas e as do dia, as notificações a enviar, os alertas de estoque e a busca ativa, conforme
    o perfil (admin não tem alertas, então não vê o sino; notificações só para quem pode enviá-las). O número
    conta os alertas novos e fica vermelho se algum é grave. Cada linha leva à tela que resolve o alerta.
    "Limpar" esconde os alertas já vistos (guardados por conta neste navegador); um alerta volta se mudar, por
    exemplo de 6 para 7 pendências vencidas, e "Mostrar os já vistos" traz a lista de volta. É a fonte única de
    alertas: o menu lateral não tem contadores e o painel não repete os alertas. A regra que monta a lista é
    `montarAlertas`, e a que separa os já vistos é `separarVistos` (`src/domain/rules/alertas.ts`, com teste).
  - **"Dar baixa" no próprio alerta** de lote vencido (sino e estoque), para quem gerencia o estoque. Alertas de estoque
    só aparecem no sino de quem gere o estoque; para a equipe, o sino diz quantas pendências vencidas são de gestante.
    Leva ao Estoque com o diálogo de baixa já aberto e preenchido (vencimento, saldo do lote).
  - **Próxima ação em destaque:** nos cartões do Seguimento e no topo da página da pessoa, a próxima ação do
    caso fica numa caixa própria (o que fazer em negrito, prazo e data limite), com fundo vermelho se vencida
    e âmbar se faltam até 2 dias.
  - **Data de referência fixa:** o "hoje" da demonstração é 09/11/2026 (`DATA_REFERENCIA_DEMO` em
    `src/lib/datas.ts`). Quem abre o protótipo em qualquer dia vê os mesmos dados, prazos e alertas; a data e a
    versão aparecem no fim da Central de ajuda (não há rodapé).

### Princípios de Gestalt aplicados
| Princípio | Onde |
|---|---|
| Proximidade | Campos agrupados em blocos (Identificação, Dados para a vigilância, Contato e endereço, Gestação); itens de menu agrupados por etapa |
| Região comum | Painéis delimitam um assunto cada, como os blocos do Business Model Canvas; números-resumo numa faixa única dividida por fios |
| Similaridade | O mesmo agravo tem sempre a mesma sigla e cor; o mesmo status tem sempre o mesmo selo e ícone |
| Continuidade | Stepper do assistente, fita do caso e linha do tempo |
| Figura-fundo | Diálogos sobre fundo escurecido; barra lateral escura contra conteúdo claro |
| Fechamento | Barras de completude da ficha e de estoque lidas como "quanto falta" |
| Pregnância | Uma única ação primária por tela; hierarquia tipográfica simples |

### Recursos responsivos
- Abordagem mobile-first; pontos de quebra em 640, 768, 1024 e 1280px.
- **Item ativo do menu:** uma aba da cor da página, encaixada no conteúdo (cantos côncavos), em vez de fundo
  destacado com barra lateral. Diz "você está aqui" pela continuidade com a página. Ao navegar, a aba desliza
  até o item novo e acompanha a altura dele (300ms); com "reduzir animações" a troca é instantânea. Na gaveta
  mobile vira uma pílula da mesma cor. No modo escuro a barra lateral é um pouco mais clara que a página, para a aba aparecer.
- **Âmbar não marca seleção nem contagem.** O âmbar fica para atenção: gestante, medidor abaixo do mínimo,
  etapa em andamento na fita.
- **Pessoa em situação de rua:** no cadastro, a caixa "Pessoa em situação de rua" dispensa logradouro, número e
  bairro (a Portaria GM/MS nº 940/2011 não exige endereço dessa população para o Cartão SUS) e pede, sem
  obrigar, "Onde costuma ficar" (praça, marquise, abrigo). A busca ativa, a página da pessoa e a ficha copiada
  mostram esse ponto de referência no lugar do endereço (`enderecoDeExibicao` em `src/domain/rules/pessoa.ts`).
- **Revisão de excesso (04/12/2026):** cada fato aparece uma vez. Prazo vencido é dito só pelo selo do prazo, com
  a data junto ("vencido há 9 dias (31/10)"), sem borda, fundo ou ícone vermelho repetindo; títulos de cartão sem
  ícone decorativo; selo Gestante sem o ícone de bebê (a 14px parecia um rosto); em Testagens só reagente,
  discordante e inválido ganham selo, e os não reagentes vão numa linha de texto; páginas sem subtítulo
  explicativo; rodapé numa linha. Nas listas, a linha inteira abre o item (o link do nome segue para teclado e
  leitor de tela). Equipe de saúde vê no painel só as pendências; números da UBS e gráfico ficam para a gestão.
- Em telas ≥ 1024px a barra lateral fica fixa; abaixo disso vira gaveta modal (foco preso, Esc fecha).
- Tabelas viram cartões com pares rótulo/valor em telas pequenas, sem rolagem horizontal.
- Grades de indicadores passam de 1 para 2 e 4 colunas; o quadro de casos rola na horizontal.
- Alvos de toque têm no mínimo 44px.
- **Quem está conectado, em qualquer largura:** de 640px para cima, nome e "perfil, UBS" ficam no botão do menu do
  usuário; no celular, onde não cabem ali, ficam numa faixa fina logo abaixo da barra superior, sempre visível.
- A busca ativa foi desenhada para o celular do agente comunitário: telefone clicável (`tel:`) e endereço em destaque.

## 4. Harmonia de cores e paleta

**Esquema complementar dividido.** A base é o **azul-petróleo**, uma cor institucional e calma, associada à saúde,
no mesmo tom do cabeçalho do BMC. O acento é o **âmbar**, próximo do complementar, usado para atenção e identidade
sem competir com o vermelho de perigo. Os neutros são frios, para manter a unidade.

| Papel | Token | Claro | Escuro |
|---|---|---|---|
| Primária | `--primary` | `#1D5B7C` | `#6CB4DC` |
| Primária forte (barra lateral) | `--primary-strong` / `--sidebar` | `#173447` | `#0A1319` |
| Acento | `--accent-fill` | `#E9A23B` | `#F2B35C` |
| Foco | `--focus` | `#1D5B7C` (sobre a barra lateral: `#8CC6E6`) | `#8CC6E6` |
| Fundo / superfície | `--bg` / `--surface` | `#F2F5F7` / `#FFFFFF` | `#0D161D` / `#131F28` |
| Texto / secundário | `--fg` / `--muted` | `#13212B` / `#4B5D6A` | `#E5ECF1` / `#A5B4C0` |
| Sucesso / atenção / perigo / info | `--success` … | `#1C6B3E` / `#8A5100` / `#B42318` / `#1F5FA6` | `#6FCF97` / `#F2C063` / `#F28B82` / `#8AB8F0` |

**Cores dos agravos (paleta categórica Okabe-Ito, segura para daltonismo)**

| Agravo | Claro | Escuro |
|---|---|---|
| HIV | `#D55E00` | `#D9691A` |
| Sífilis | `#0072B2` | `#3D8FD6` |
| Hepatite B | `#009E73` | `#16A07A` |
| Hepatite C | `#CC79A7` | `#C470B8` |

A paleta foi **verificada com um validador de daltonismo** (deuteranopia, protanopia, tritanopia), com faixa de
luminosidade, croma e contraste. No modo escuro, a versão original reprovou e os tons foram ajustados até
passar. Como alguns pares ficam perto do limite, **a cor nunca aparece sozinha**: ela sempre acompanha a sigla.

**Regras**
- Contraste de 4,5:1 para textos e 3:1 para bordas de controle (WCAG 2.2 AA).
- Cores semânticas sempre acompanham ícone e texto.
- Há três temas: claro (**padrão**), escuro e **alto contraste** (preto sobre branco, bordas pretas). A troca
  claro/escuro fica num botão de lua/sol no canto inferior da barra lateral (sempre à mão, sem abrir menu); o alto
  contraste fica no menu Acessibilidade, logo ao lado. A troca é animada: o ícone gira de lua para sol e o novo tema se revela
  num círculo a partir do botão, dando continuidade visual (sem "piscar"). Com "reduzir animações" a troca é imediata.
- Os tokens ficam em `src/index.css`.

## 5. Tipografia

- **Atkinson Hyperlegible** na interface. Foi criada pelo Braille Institute para leitores com baixa visão e distingue
  bem `I l 1` e `O 0`. Isso importa num resultado lido com pressa, numa tela pequena.
- **Uma família só.** CNS, CPF, lotes e contagens usam a própria Atkinson com **algarismos tabulares** (largura
  fixa, alinham em coluna). Como a fonte já distingue `0/O` e `1/l`, uma monoespaçada seria redundante.
- A escala tem base de 16px e razão 1,25 (terça maior): 12, 14, 16, 20, 25 e 31px. O título de página usa 31px
  (25px no celular); títulos de painel, 20px.
- São usados dois pesos (400 e 700), com altura de linha 1,5.
- Rótulos em caixa normal (sem CAIXA ALTA espaçada), metadados separados por espaço (sem "·") e plurais
  escritos por extenso ("1 caso", "3 casos"; nunca "caso(s)"), com `plural()` em `src/lib/texto.ts`.
- O usuário pode ampliar o texto até 137,5% (A+). O layout acompanha porque tudo é medido em `rem`.
- As fontes são servidas pelo próprio app (`@fontsource`), sem depender de CDN.

## 6. Semiótica: ícones adotados

A biblioteca é única (**Lucide**, traço de 2px, cantos arredondados). Cada conceito tem **um** signo, sempre
acompanhado de rótulo em texto. O mapa fica em `src/components/icones.ts`.

| Conceito | Ícone | Motivo |
|---|---|---|
| Painel | casa | ponto de partida |
| Nova testagem | frasco de laboratório | ato de testar |
| Testagens | prancheta | registro/histórico |
| Pessoas | usuários | cadastro de pessoas |
| Seguimento | rota | caminho do caso até o desfecho |
| Busca ativa | pegadas | ir até a pessoa |
| Estoque | pacote | kits e lotes |
| Notificações | avião de papel (envio) | enviar à vigilância |
| Indicadores | gráfico de barras | medir e comparar |
| Auditoria | escudo | segurança e rastreabilidade |
| Tratamento / dose | seringa | aplicação |
| Confirmatório | tubos de ensaio | exame laboratorial |
| Status | ✓ círculo, △ triângulo, relógio, ✕ círculo | concluído, atenção, aguardando, vencido |
| Alertas | sino | o que é urgente (barra superior); sem texto visível por falta de espaço, mas com rótulo acessível ("Alertas: 7 novos, 3 urgentes") e o número ao lado |

**Agravos são representados por siglas** (HIV, HBV, HCV; sífilis por extenso, "Sífilis", porque "SIF" não é sigla corrente) em selos coloridos. Doenças não têm pictograma
universal, e a sigla é o signo que a equipe já usa no dia a dia.

## 7. Recursos de acessibilidade (meta: WCAG 2.2 AA)

- `lang="pt-BR"`, landmarks semânticos, um `h1` por página e títulos de aba (`document.title`) por página.
- Link **"Pular para o conteúdo"**. Ao trocar de página, o foco vai para o conteúdo, e o leitor de tela anuncia.
- Navegação completa por teclado, com **foco visível** de 3px (azul da marca; azul claro sobre a barra lateral escura; laranja no alto contraste) e ordem lógica.
- Diálogos usam o `<dialog>` nativo: foco preso, `Esc` fecha e o foco volta à origem. A gaveta do menu mobile também prende o foco.
- Abas seguem o padrão ARIA (setas, Home/End). Os grupos de opção usam rádios nativos, que funcionam com as setas.
- Todo campo tem rótulo visível. Erros ficam ligados ao campo por `aria-describedby`, com ícone e texto, e há um resumo de erros no topo do formulário.
- Avisos temporários usam `aria-live`: `polite` para sucesso e `assertive` para erro.
- Todo gráfico tem **alternativa em tabela** e resumo textual para leitores de tela.
- A informação **nunca depende só de cor**. Há modos escuro e **alto contraste**.
- O texto pode ser ampliado (A−/A+). O sistema respeita `prefers-reduced-motion` e tem a opção "Reduzir animações".
- Alvos de toque têm no mínimo 44px.
- **Prevenção de erros (Nielsen):**
  - validação de CNS e CPF por dígito verificador;
  - bloqueio de datas futuras;
  - aviso ao sair do assistente com dados preenchidos, tanto ao fechar a aba quanto ao navegar pelo menu, pelo logo ou por "Cancelar" (`useBlocker`); o mesmo vale para o cadastro de pessoa;
  - diálogos com formulário não descartam o que foi digitado ao clicar fora, apertar `Esc` ou fechar no X: perguntam antes ("Descartar o que foi preenchido?");
  - confirmação antes de ações irreversíveis;
  - botão "Desfazer último teste";
  - detecção de cadastro duplicado, e aviso quando a lista de resultados foi cortada (para não cadastrar de novo quem já existe).
- **Controle e liberdade (Nielsen):** todo registro do caso (coleta, resultado, início de tratamento, dose, VDRL, encerramento) pode ser desfeito: pelo botão "Desfazer" no aviso logo após salvar, ou pelo "Desfazer" no item do histórico do caso, do mais recente para o mais antigo. Caso encerrado pode ser reaberto. Toda correção fica na auditoria.
- **Filtros, abas e visões ficam na URL** (Testagens, Seguimento, Pessoas, Estoque, Notificações, Indicadores, Auditoria, Configurações, Busca ativa, Painel): ao abrir um detalhe e voltar, a tela reaparece como estava, e o endereço pode ser compartilhado.
- **Busca global de pessoas** na barra superior (Trunk Test de Krug: "onde está a busca?"), com atalho `/`, padrão ARIA de combobox (setas, Enter, Esc) e, no celular, lupa que abre o campo.
- **Nome social** (Portaria nº 1.820/2009): a regra `nomeDeExibicao` (`src/domain/rules/pessoa.ts`) é usada em todas as telas, listas e buscas; o nome civil aparece só no cadastro e na ficha de notificação.
- **Tela bloqueada** acessível: `<dialog>` modal nativo (fica por cima de qualquer outro diálogo e torna o resto
  inerte), foco no campo de senha, `Esc` não fecha, erro de senha ligado ao campo, mostrar/ocultar senha.
- Linguagem simples, sem jargão técnico de sistema.
- **Regra clínica que bloqueia diz o que fazer** (prevenção e recuperação de erros): com mais de 14 dias sem a
  dose seguinte de benzilpenicilina, o sistema não oferece mais "Aplicar 2ª dose" para depois recusá-la; a ação
  vira "Reiniciar esquema", com a explicação do PCDT IST, e o esquema antigo fica na evolução clínica (com
  "Desfazer"). Erros de ações feitas em diálogo aparecem dentro do diálogo, nunca atrás do fundo escurecido.
- **Gestante primeiro também na busca ativa**; o agente comunitário vê só "Prioridade", sem gestação nem agravo.
- **Orientação só no momento do erro**: busca curta pede mais letras em vez de sugerir cadastro (evita duplicata);
  quem não envia a notificação vê "aguarda envio pela gestão"; anotação e parceria lembram a LGPD no próprio campo.
