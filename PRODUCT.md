# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Profissionais das UBS (Unidades Básicas de Saúde) de Porto Alegre que fazem e acompanham a testagem rápida de
HIV, sífilis e hepatites B e C. O critério de sucesso é o **uso real numa UBS**: as decisões priorizam a rotina da
unidade, mesmo quando fogem do que uma entrega acadêmica pediria.

Três perfis de acesso (desde 04/12/2026; antes eram cinco):

- **Equipe de saúde** (nível 1): enfermeiros(as) e técnicos(as) que executam o teste rápido, no computador
  compartilhado da sala de atendimento e entre outros atendimentos; e agentes comunitários de saúde (ACS), no
  celular, durante as visitas na microárea. Registram a testagem seguindo o fluxograma do Ministério da Saúde,
  cadastram pessoas, conduzem o seguimento do caso e fazem a busca ativa de quem perdeu um retorno.
- **Gestão e vigilância** (nível 2): responsável técnico(a) da UBS e Gestão da APS / Vigilância (DVS). Não faz o
  atendimento (testagem, cadastro, condutas, busca ativa): acompanha o que a equipe registra, só para consulta.
  Gerencia o estoque de testes por lote, envia as notificações, consulta a auditoria da UBS e os indicadores da UBS e
  da rede (agregados).
- **Administração** (nível 3): suporte de TI da Secretaria. Usuários, lotação, prazos e estoque mínimo, auditoria;
  sem acesso a dado clínico.

Beneficiários finais: as pessoas testadas, com destaque para gestantes e suas parcerias (sífilis congênita).

## Product Purpose

Em Porto Alegre a notificação de HIV, sífilis e hepatites já é digital (Sentinela), mas registra quem foi
**diagnosticado**, não quem foi **testado**. Na UBS ficam sem suporte: o controle dos testes feitos e da
positividade; o seguimento de quem teve teste reagente e aguarda confirmatório; o estoque por lote e validade (hoje
só mensal e agregado no SISLOGLAB); a verificação do início do tratamento (inexistente para sífilis e hepatites); e a
completude da notificação.

O sistema registra a testagem guiada pelo fluxograma, acompanha cada caso até confirmação, tratamento e desfecho,
controla os insumos por lote e entrega notificações completas e indicadores por UBS e território. Sucesso é nenhum
caso reagente se perder entre o teste e o tratamento, notificações no prazo e completas, e kits que não vencem nem
faltam.

## Positioning

Fica **a montante da notificação**: é o único registro de quem foi testado na UBS e do caminho de cada caso do teste
rápido até o tratamento, com o estoque por lote amarrado a cada teste. Complementa e exporta para Sentinela, e-SUS
APS, SISLOGLAB e SIMC; não substitui nenhum deles e não é prontuário.

## Operating Context

- Computador da UBS compartilhado entre profissionais: sessão bloqueia após 10 minutos sem uso e só volta com a
  senha da mesma conta; identidade de quem está conectado visível em todas as telas.
- ACS usa o celular na rua: telefone clicável, endereço em destaque.
- A UBS atende pessoas em situação de rua: o cadastro dispensa o endereço (Portaria GM/MS nº 940/2011) e guarda
  onde a pessoa costuma ficar, que a busca ativa mostra no lugar do endereço.
- Protocolos que o sistema segue: fluxogramas de testagem rápida do Ministério da Saúde (HIV com TR1/TR2 de
  fabricantes diferentes, sífilis treponêmico + VDRL, hepatites B/C); Nota Técnica CAIST/SMS (gestante com sífilis
  reagente trata no mesmo dia, benzilpenicilina benzatina 3 doses semanais); ficha de notificação do SINAN;
  boletim mensal do SISLOGLAB (fechamento em CSV).
- Prazos configuráveis: coleta do confirmatório, resultado, início do tratamento, notificação e tolerância antes da
  busca ativa.

## Capabilities and Constraints

- Hoje: frontend completo (React, TypeScript, Vite) com API mock no navegador (localStorage), com o mesmo contrato
  do futuro backend (`trabalho-ihc-backend`, ainda não iniciado). Publicado no GitHub Pages.
- Dados de demonstração fictícios e determinísticos, com data de referência fixa em 09/11/2026.
- Login fictício por e-mail e senha; na versão final, gov.br ou e-mail institucional.
- Interface, rótulos e textos em português do Brasil. Termos do domínio: testagem, caso, lote, agravo, TR1/TR2,
  VDRL, busca ativa, microárea, FEFO.
- **Sigilo do agente comunitário (decidido em 04/12/2026):** o ACS está no perfil da equipe, mas, por estar lotado
  numa microárea, vê só a busca ativa (quem precisa voltar, endereço e telefone, sem diagnóstico) e registra
  contatos. Não abre caso, testagem nem cadastro (`ehAgenteComunitario` em `src/domain/permissoes.ts`).

## Brand Commitments

Compromissos fixos, que melhorias futuras não podem mudar:

- **Acessibilidade:** WCAG 2.1 AA, fonte Atkinson Hyperlegible (projetada para baixa visão), alto contraste,
  aumento de fonte, ícone sempre acompanhado de texto.
- **LGPD e sigilo:** cada perfil vê só o necessário; CNS e CPF mascarados nas listas e revelados só por ação
  explícita; toda abertura de cadastro ou caso fica na auditoria; administração não vê dado clínico; gestão vê
  outras UBS só em números agregados.

Paleta, fita do caso e demais escolhas visuais atuais existem no código, mas não foram declaradas fixas.

## Evidence on Hand

- Pesquisa do problema e Business Model Canvas resumidos em `TODO.md` (seções 1 e 2).
- Boletim Epidemiológico nº 99 da DVS: 43,6% de escolaridade ignorada em sífilis adquirida (2024).
- Decisões de IHC, personas e avaliação heurística: `docs/design-ihc.md`, `docs/relatorio-melhorias.md`.
- Personas fictícias com nome (Ana Paula Ribeiro, Beatriz Rocha, Paula Schmitt) em `src/domain/personas.ts`.
- **Não existem:** testes de usabilidade com profissionais reais de UBS, depoimentos, dados reais de pacientes ou
  números de adoção. Não inventar nenhum deles.

## Product Principles

1. Nenhum caso se perde: o que é urgente (prazo vencido, gestante, notificação atrasada) aparece primeiro e é
   fácil de achar.
2. O sistema segue o protocolo pela pessoa: indica o próximo teste, o lote a usar e a conduta, e impede avançar
   com o fluxograma incompleto.
3. Mínimo de dado para cada um: o acesso é definido pela conta, não pela tela, e todo acesso deixa rastro.
4. Complementa os sistemas oficiais em vez de duplicá-los: exporta no formato deles.
5. Funciona no ambiente real da UBS: computador compartilhado, interrupções, celular na rua.

## Accessibility & Inclusion

WCAG 2.1 AA como mínimo. Usuários com baixa visão (fonte e contraste ajustáveis), daltonismo (cor nunca sozinha:
sempre ícone e texto), uso só por teclado (atalhos, foco visível) e preferência por menos movimento ("reduzir
animações" do app ou do sistema). Alvos de toque de no mínimo 44px no celular.
