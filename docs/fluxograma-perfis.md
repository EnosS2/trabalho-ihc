# Fluxogramas do sistema por perfil de usuário

Um fluxograma para cada perfil de acesso do sistema de gestão da testagem rápida, do login às tarefas
principais. Os diagramas estão em [Mermaid](https://mermaid.js.org/) (o GitHub desenha direto nesta página);
as imagens em PNG ficam em [`docs/fluxogramas/`](fluxogramas/), em versão vertical e horizontal
(`*-horizontal.png`, em formato paisagem, boa para slides).

Desde 04/12/2026 o sistema tem três perfis (antes eram cinco): o agente comunitário e o executor de teste rápido
formam a **equipe de saúde**, e o responsável técnico e a Gestão APS / Vigilância formam a **gestão e vigilância**.

| Nível | Perfil | Quem usa | Escopo |
|---|---|---|---|
| 1 | Equipe de saúde | Enfermeiro(a) ou técnico(a) que faz o teste; agente comunitário de saúde (ACS) | Própria UBS; o ACS vê só a busca ativa da microárea |
| 2 | Gestão e vigilância | Responsável técnico(a) da UBS; Gestão da APS e DVS | Própria UBS (gestão) e rede (dados agregados) |
| 3 | Administração do sistema | Suporte de TI | Sistema, sem dados clínicos |

Todos entram pelo mesmo login, com e-mail institucional e senha ou com a conta gov.br. O painel e o menu
que aparecem depois dependem do perfil, que vem da conta (não se escolhe nem se troca dentro da sessão).
Em qualquer etapa, depois de 10 minutos sem uso a tela bloqueia e só volta com a senha da mesma pessoa;
quem não é ela sai e entra com a própria conta. Nome, perfil e UBS de quem está conectado ficam no alto de todas as telas.

---

## 1. Equipe de saúde

Enfermagem e técnicos registram a testagem guiada pelo fluxograma clínico e levam cada caso reagente até a
confirmação, o tratamento e o encerramento, resolvendo primeiro a pendência mais urgente. O agente comunitário
também é da equipe, mas, por estar lotado numa microárea, vê só a busca ativa: quem precisa voltar à UBS, com
endereço e telefone, sem o diagnóstico.

```mermaid
flowchart TD
  inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
  login --> ok{"Autenticado?"}
  ok -- "Não" --> erro["Mensagem de erro"] --> login
  ok -- "Sim" --> acs{"Lotado numa<br/>microárea (ACS)?"}

  acs -- "Sim" --> lista["Painel = busca ativa da microárea<br/>quem precisa voltar, endereço e telefone<br/>sem diagnóstico (sigilo)"]
  lista --> contato["Visitar ou ligar<br/>e registrar a tentativa"]
  contato --> achou{"Falou com<br/>a pessoa?"}
  achou -- "Não" --> contato
  achou -- "Sim" --> volta(["Pessoa orientada<br/>a voltar à UBS"])

  acs -- "Não: enfermagem<br/>ou técnico(a)" --> painel["Painel da UBS<br/>pendências, da mais urgente à menos"]
  painel --> tarefa{"O que fazer?"}
  tarefa -- "Atender uma pessoa" --> p1["1. Pessoa<br/>buscar por nome, CNS ou CPF<br/>ou cadastrar (situação de rua<br/>dispensa endereço)"]
  p1 --> p2["2. Contexto<br/>motivo, gestação, exposição recente"]
  p2 --> p3["3. Testes guiados pelo fluxograma<br/>todos não reagentes num clique<br/>HIV: TR1 reagente pede TR2"]
  p3 --> p4["4. Conduta<br/>interpretação e orientação"]
  p4 --> reagente{"Algum<br/>reagente?"}
  reagente -- "Não" --> fimNeg(["Testagem registrada"])
  reagente -- "Sim" --> caso["Caso aberto no seguimento"]
  tarefa -- "Resolver uma pendência" --> caso
  caso --> acao["Botão da pendência mais urgente<br/>coleta, resultado, dose, VDRL"]
  acao --> encerrado(["Caso encerrado"])

  caso -. "perdeu o retorno" .-> busca["Busca ativa pelo ACS"]
  caso -. "caso notificável" .-> notif["Notificação enviada<br/>pela gestão"]

  classDef perfil fill:#e6f0f8,stroke:#1d5b7c,color:#102a3a
  classDef outro fill:#fff,stroke:#9aa5ab,stroke-dasharray:4 3,color:#333
  class inicio,painel,lista,volta,fimNeg,encerrado perfil
  class busca,notif outro
```

---

## 2. Gestão e vigilância

Não faz o atendimento: testagem, cadastro, condutas e busca ativa são da equipe, e a gestão só os consulta.
Gerencia o estoque, confere e envia as notificações, acompanha os indicadores da UBS e da rede (só números agregados
das outras UBS) e consulta a auditoria. O menu lateral dela tem só a parte de gestão (Painel, Notificações,
Estoque, Indicadores, Auditoria e Ajuda); o que a equipe registra ela consulta pelos links das próprias telas.

```mermaid
flowchart TD
  inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
  login --> ok{"Autenticado?"}
  ok -- "Não" --> erro["Mensagem de erro"] --> login
  ok -- "Sim" --> painel["Painel da gestão<br/>notificações a enviar, alertas<br/>do estoque e números da UBS"]
  painel --> tarefa{"O que fazer?"}

  tarefa -- "Acompanhar" --> atend(["Seguimento e busca ativa<br/>da equipe, só consulta"])

  tarefa -- "Estoque" --> alerta{"Lote vencendo ou<br/>abaixo do mínimo?"}
  alerta -- "Sim" --> repor["Usar primeiro o que vence antes<br/>e pedir reposição"]
  alerta -- "Não" --> lotes
  repor --> lotes["Entrada de lotes e baixas<br/>perda, vencimento, ajuste"]
  lotes --> sislog(["Fechamento mensal<br/>exportar para o SISLOGLAB"])

  tarefa -- "Notificações" --> fila["Fila de notificações<br/>com prazo de cada uma"]
  fila --> ficha{"Ficha completa?"}
  ficha -- "Não" --> completar["Pedir à equipe que complete<br/>escolaridade, raça/cor..."] --> ficha
  ficha -- "Sim" --> envio(["Enviar ao Sentinela<br/>ou à DVS"])

  tarefa -- "Indicadores" --> filtro["UBS ou rede<br/>período, coordenadoria e UBS"]
  filtro --> abaixo{"Alguma UBS abaixo<br/>da meta de 80%?"}
  abaixo -- "Sim" --> apoio(["Planejar apoio à UBS"])
  abaixo -- "Não" --> acompanhar(["Seguir acompanhando"])

  tarefa -- "Auditoria" --> aud(["Quem fez o quê e quando"])

  classDef perfil fill:#ede7f6,stroke:#6a4c9c,color:#2a1d40
  class inicio,painel,atend,sislog,envio,apoio,acompanhar,aud perfil
```

---

## 3. Administração do sistema

Gerencia usuários, unidades e parâmetros, e consulta a auditoria. Não acessa dados clínicos.

```mermaid
flowchart TD
  inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
  login --> ok{"Autenticado?"}
  ok -- "Não" --> erro["Mensagem de erro"] --> login
  ok -- "Sim" --> painel["Painel da administração<br/>atividade recente"]
  painel --> tarefa{"O que fazer?"}

  tarefa -- "Usuários" --> usuario{"Usuário novo?"}
  usuario -- "Sim" --> criar["Cadastrar<br/>perfil, UBS e microárea<br/>(microárea só para ACS)"]
  usuario -- "Não" --> editar["Editar ou desativar<br/>desativado não entra mais"]
  tarefa -- "Parâmetros" --> param["Prazos do seguimento,<br/>tolerância da busca ativa<br/>e estoque mínimo"]
  param --> efeito(["Valem para as pendências e<br/>os alertas de todas as UBS"])
  tarefa -- "Unidades" --> unidades(["UBS e coordenadorias"])
  tarefa -- "Auditoria" --> aud(["Acessos e alterações<br/>de todos os usuários"])

  classDef perfil fill:#eceff1,stroke:#546e7a,color:#1f2b31
  class inicio,painel,efeito,unidades,aud perfil
```

---

## Versões horizontais

Os mesmos fluxos em formato paisagem: cada etapa vira uma faixa lida da esquerda para a direita, e as faixas
seguem de cima para baixo. As imagens são os arquivos `*-horizontal.png` em [`docs/fluxogramas/`](fluxogramas/);
o código de cada uma está abaixo, para editar.

<details>
<summary>Equipe de saúde (horizontal): <code>fluxogramas/1-equipe-horizontal.png</code></summary>

```mermaid
flowchart TB
  subgraph entrada["Entrada"]
    direction LR
    inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
    login --> ok{"Autenticado?"}
    ok -- "Não" --> erro["Mensagem de erro"] --> login
    ok -- "Sim" --> acs{"Lotado numa<br/>microárea (ACS)?"}
  end
  subgraph ags["Agente comunitário: busca ativa da microárea (sem diagnóstico)"]
    direction LR
    lista["Quem precisa voltar<br/>endereço e telefone"] --> contato["Visitar ou ligar<br/>e registrar a tentativa"]
    contato --> achou{"Falou com<br/>a pessoa?"}
    achou -- "Não" --> contato
    achou -- "Sim" --> volta(["Pessoa orientada<br/>a voltar à UBS"])
  end
  subgraph testagem["Enfermagem e técnico(a): nova testagem"]
    direction LR
    p1["1. Pessoa<br/>buscar ou cadastrar<br/>(situação de rua<br/>dispensa endereço)"] --> p2["2. Contexto<br/>motivo, gestação,<br/>exposição recente"]
    p2 --> p3["3. Testes guiados<br/>pelo fluxograma<br/>todos não reagentes<br/>num clique"]
    p3 --> p4["4. Conduta"]
    p4 --> reagente{"Algum<br/>reagente?"}
    reagente -- "Não" --> fimNeg(["Testagem registrada"])
  end
  subgraph seguimento["Enfermagem e técnico(a): seguimento do caso"]
    direction LR
    caso["Caso aberto"] --> acao["Botão da pendência<br/>mais urgente<br/>coleta, resultado, dose, VDRL"]
    acao --> encerrado(["Caso encerrado"])
  end
  acs -- "Sim" --> ags
  acs -- "Não" --> testagem
  reagente -- "Sim" --> caso

  classDef perfil fill:#e6f0f8,stroke:#1d5b7c,color:#102a3a
  class inicio,volta,fimNeg,encerrado perfil
  style entrada fill:#f7f9fa,stroke:#1d5b7c
  style ags fill:#f7f9fa,stroke:#1d5b7c
  style testagem fill:#f7f9fa,stroke:#1d5b7c
  style seguimento fill:#f7f9fa,stroke:#1d5b7c
```

</details>

<details>
<summary>Gestão e vigilância (horizontal): <code>fluxogramas/2-gestao-horizontal.png</code></summary>

```mermaid
flowchart TB
  subgraph entrada["Entrada"]
    direction LR
    inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
    login --> ok{"Autenticado?"}
    ok -- "Não" --> erro["Mensagem de erro"] --> login
    ok -- "Sim" --> painel["Painel da gestão<br/>notificações, estoque<br/>e números da UBS"]
    painel --> atend(["Seguimento da equipe<br/>só consulta"])
  end
  subgraph estoque["Estoque"]
    direction LR
    alerta{"Lote vencendo ou<br/>abaixo do mínimo?"} -- "Sim" --> repor["Usar primeiro o que<br/>vence antes e pedir<br/>reposição"]
    alerta -- "Não" --> lotes
    repor --> lotes["Entrada de lotes<br/>e baixas"]
    lotes --> sislog(["Fechamento mensal<br/>SISLOGLAB"])
  end
  subgraph notificacoes["Notificações"]
    direction LR
    fila["Fila com prazo<br/>de cada uma"] --> ficha{"Ficha completa?"}
    ficha -- "Não" --> completar["Pedir à equipe<br/>que complete"] --> ficha
    ficha -- "Sim" --> envio(["Enviar ao Sentinela<br/>ou à DVS"])
  end
  subgraph indicadores["Indicadores e auditoria"]
    direction LR
    filtro["UBS ou rede<br/>período e coordenadoria"] --> abaixo{"Alguma UBS abaixo<br/>da meta de 80%?"}
    abaixo -- "Sim" --> apoio(["Planejar apoio"])
    abaixo -- "Não" --> acompanhar(["Seguir acompanhando"])
    aud(["Auditoria: quem fez<br/>o quê e quando"])
  end
  entrada --> estoque
  estoque --> notificacoes
  notificacoes --> indicadores

  classDef perfil fill:#ede7f6,stroke:#6a4c9c,color:#2a1d40
  class inicio,painel,atend,sislog,envio,apoio,acompanhar,aud perfil
  style entrada fill:#f7f9fa,stroke:#6a4c9c
  style estoque fill:#f7f9fa,stroke:#6a4c9c
  style notificacoes fill:#f7f9fa,stroke:#6a4c9c
  style indicadores fill:#f7f9fa,stroke:#6a4c9c
```

</details>

<details>
<summary>Administração do sistema (horizontal): <code>fluxogramas/3-administracao-horizontal.png</code></summary>

```mermaid
flowchart TB
  subgraph entrada["Entrada"]
    direction LR
    inicio(["Acessar o sistema"]) --> login["Login<br/>e-mail institucional e senha<br/>ou conta gov.br"]
    login --> ok{"Autenticado?"}
    ok -- "Não" --> erro["Mensagem de erro"] --> login
    ok -- "Sim" --> painel["Painel da administração<br/>atividade recente"]
  end
  subgraph usuarios["Usuários"]
    direction LR
    usuario{"Usuário novo?"} -- "Sim" --> criar["Cadastrar<br/>perfil, UBS e microárea<br/>(microárea só para ACS)"]
    usuario -- "Não" --> editar["Editar ou desativar<br/>desativado não entra mais"]
  end
  subgraph sistema["Parâmetros, unidades e auditoria"]
    direction LR
    param["Prazos do seguimento,<br/>tolerância da busca ativa<br/>e estoque mínimo"] --> efeito(["Valem para todas as UBS"])
    unidades(["UBS e coordenadorias"])
    aud(["Acessos e alterações<br/>de todos os usuários"])
  end
  entrada --> usuarios
  usuarios --> sistema

  classDef perfil fill:#eceff1,stroke:#546e7a,color:#1f2b31
  class inicio,painel,efeito,unidades,aud perfil
  style entrada fill:#f7f9fa,stroke:#546e7a
  style usuarios fill:#f7f9fa,stroke:#546e7a
  style sistema fill:#f7f9fa,stroke:#546e7a
```

</details>
