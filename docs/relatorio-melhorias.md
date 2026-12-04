# Relatório de melhorias do protótipo

Trabalho 1.2, Etapa 3 – Edgar Oliveira e Handriel Scheffer – 28/11/2026 (atualizado em 04/12/2026)

Protótipo: https://enoss2.github.io/trabalho-ihc/

Para entrar, use um dos acessos abaixo (também aparecem na tela de login, e um clique preenche o formulário). Todos os dados são inventados e ficam guardados só no navegador. A data da demonstração é fixa em 09/11/2026, para que os prazos e alertas sejam os mesmos para qualquer pessoa que abrir.

| Perfil | E-mail | Senha |
|---|---|---|
| Equipe de saúde (enfermagem) | `ana.ribeiro@demo.poa` | `equipe123` |
| Equipe de saúde (agente comunitária, microárea 01) | `joana.martins@demo.poa` | `acs123` |
| Gestão e vigilância | `beatriz.rocha@demo.poa` | `gestao123` |
| Administração | `paula.schmitt@demo.poa` | `admin123` |

A conta da agente comunitária não aparece na lista da tela de login, mas entra normalmente com o e-mail e a senha acima.

### Atualização de 04/12/2026: de cinco para três perfis

Depois desta etapa, juntamos perfis que, na rotina da UBS, são feitos pelas mesmas pessoas ou pela mesma equipe. O agente comunitário e o executor de teste rápido viraram a **equipe de saúde**, e o responsável técnico e a Gestão APS / Vigilância viraram a **gestão e vigilância**. Cada perfil novo tem a soma das permissões dos dois antigos. A administração continua igual.

Uma exceção ficou de propósito. O agente comunitário está no perfil da equipe, mas, por estar lotado numa microárea, continua vendo só a busca ativa: quem precisa voltar à UBS, com endereço e telefone, sem o diagnóstico. Sem isso, a fusão teria dado ao agente acesso a dados clínicos que ele não precisa ter. Por isso as seções abaixo falam em três perfis e tratam o agente comunitário como parte da equipe.

## 1. Correções a partir do feedback

### Nome e motivo dos perfis

A professora apontou que nenhum perfil mostrava nome e motivo. Até então, a página de perfis só dizia o nível de acesso, o escopo e as tarefas de cada um. Criamos uma pessoa para cada perfil, com nome, uma descrição curta de quem ela é, o motivo de usar o sistema e o que ela não pode ver. Usamos os mesmos nomes das contas de demonstração, para que quem testa reconheça a pessoa quando entra.

| Perfil | Nome | Por que usa o sistema |
|---|---|---|
| Equipe de saúde | Ana Paula Ribeiro | Fazer o teste seguindo o fluxograma sem errar a ordem, não perder de vista quem espera confirmatório ou tratamento e achar quem perdeu um retorno |
| Gestão e vigilância | Beatriz Rocha | Não deixar kit vencer nem faltar, notificar no prazo, prestar contas da unidade e comparar UBS e territórios só com números agregados |
| Administração | Paula Schmitt | Liberar e bloquear acessos, ajustar prazos e conferir na auditoria quem fez o quê |

Essas informações aparecem na página "Perfis de acesso" (menu do usuário, "O que muda em cada perfil?"), no próprio menu do usuário, que mostra o motivo do perfil em uso, e no Guia de interface. O motivo também ajuda a explicar as restrições. A agente comunitária, por exemplo, precisa do endereço da pessoa para ir até ela, mas não precisa saber o diagnóstico.

### Como garantir que o perfil é de quem está acessando

Essa pergunta mostrou um problema real. O menu do usuário tinha uma lista "Trocar perfil" que deixava qualquer pessoa virar outro perfil com um clique, sem senha. Tínhamos colocado isso para facilitar a demonstração, mas na prática era uma brecha.

Tiramos a troca de perfil. Agora o perfil vem da conta que entrou com e-mail e senha (na versão final seria o gov.br), e a API confere esse perfil em toda chamada. Esconder o botão não basta, porque é a API que recusa o que o perfil não pode fazer. Quem quiser ver o sistema como outro perfil precisa sair e entrar com a senha da outra conta. Na página de perfis existe um botão "Sair e entrar como..." que já abre o login com o e-mail preenchido, mas a senha continua sendo pedida.

Também pensamos no caso mais comum numa UBS: o computador é compartilhado, e alguém pode sentar e continuar trabalhando na conta de um colega que saiu sem fechar a sessão. Por isso a tela agora bloqueia sozinha depois de 10 minutos sem uso. Ela também pode ser bloqueada pelo menu do usuário, em "Bloquear tela". Bloqueada, a tela mostra de quem é a sessão e só volta com a senha dessa mesma pessoa. Se outra pessoa digitar a própria senha, o sistema recusa e oferece "Sair e entrar com outra conta". Enquanto a tela está bloqueada, a API não devolve nenhum dado, e recarregar a página não tira o bloqueio. O que estava aberto continua lá por baixo, então ninguém perde o que estava digitando. Entradas, saídas, bloqueios e senhas erradas ficam registrados na auditoria.

### Usuário logado visível em todas as telas

O nome de quem estava conectado só aparecia em telas a partir de 768px. No celular, que é justamente o aparelho da agente comunitária, apareciam só as iniciais. Agora nome, perfil e UBS ficam no alto de todas as telas. No computador, eles aparecem no botão do menu do usuário. No celular, ficam numa faixa fina logo abaixo da barra superior. Para quem usa leitor de tela, o botão do menu é lido como "Conectado como Ana Paula Ribeiro, Equipe de saúde, UBS Glória". Assim a pessoa sempre sabe em qual conta está, o que também ajuda a perceber se ficou logada na conta de outro colega.

### Como a evolução clínica é exibida para quem tem acesso

Na tela do caso havia um "Histórico do caso", mas não ficava claro quem podia ver aquilo, e a resposta ao tratamento da sífilis aparecia só em texto. Mudamos o nome da seção para "Evolução clínica". Ela continua sendo uma linha do tempo, do registro mais recente para o mais antigo. Mostra o teste rápido, a coleta e o resultado do confirmatório, o início do tratamento e cada dose, os exames de seguimento, as tentativas de busca ativa, as anotações da equipe com o nome de quem escreveu, a notificação e o encerramento.

Nos casos de sífilis colocamos um gráfico com a titulação do VDRL ao longo do tempo. O gráfico tem uma linha marcando a meta de queda de duas diluições, que é o critério do PCDT de IST. Abaixo dele há uma frase curta dizendo se a resposta está adequada, se é preciso investigar falha ou reinfecção ou se ainda faltam exames. Quem preferir números pode trocar o gráfico por uma tabela.

Ao lado da evolução há um quadro "Quem vê esta evolução". Ele informa com qual conta você está vendo o caso e o que cada perfil enxerga:

- a enfermagem e a gestão da UBS veem tudo e podem registrar;
- a agente comunitária vê só que a pessoa precisa voltar à UBS, com endereço e telefone;
- a equipe e a gestão de outras UBS não veem o caso, só números agregados nos indicadores da rede;
- a administração não vê nada do caso.

O quadro também lista quem abriu ou alterou o caso recentemente, com base na auditoria. Cada vez que alguém abre o caso fica um registro, com no máximo um a cada 10 minutos por pessoa, para não encher a auditoria.

## 2. Itens 6 a 10

**6) Perfis de usuários.** Além do que está na seção 1, o sistema tem hoje três níveis de acesso (equipe de saúde, gestão e vigilância, administração), depois da fusão descrita no início. Uma única tabela de permissões controla o menu, as rotas, os botões e a API. Cada perfil entra num painel com as próprias tarefas, e os dados mostrados são só os necessários para cada um: a agente comunitária não vê o diagnóstico, a gestão vê as outras UBS só em números agregados e CPF e CNS aparecem mascarados nas listas.

**7) Responsividade.** A interface foi feita primeiro para o celular, com quebras em 640, 768, 1024 e 1280px. Abaixo de 1024px a barra lateral vira uma gaveta, e as tabelas viram cartões no celular para não precisar rolar para o lado. Os alvos de toque têm pelo menos 44px. Nesta etapa entraram a faixa com o usuário no celular e alguns ajustes por causa dela: o painel do sino desceu para não cobrir a faixa e o menu do usuário passou a rolar em telas baixas. Testamos as telas novas com 390px de largura, sem rolagem horizontal.

**8) Interação.** Procuramos usar o controle que combina com cada tarefa. A nova testagem é um assistente em quatro passos que segue o fluxograma e só deixa avançar quando ele termina. Os resultados de teste são escolhidos em cartões grandes de opção. As datas usam o formato dd/mm/aaaa, com máscara e calendário. A busca de pessoas fica no topo, com sugestões e atalho pela tecla `/`. No caso, só aparecem as ações que fazem sentido naquele momento, com uma ação principal por vez. Ações irreversíveis pedem confirmação, e quase todo registro pode ser desfeito. Nesta etapa acrescentamos o campo de senha com botão de mostrar e ocultar e a tela de desbloqueio, que já abre com o cursor no campo de senha.

**9) Composição, tipografia e cores.** O layout tem a barra lateral com a navegação, a barra superior com busca, alertas e o usuário, e o conteúdo com largura limitada para facilitar a leitura. Na tela do caso, ações e evolução ficam à esquerda, e notificação e acesso ficam à direita, como apoio. A fonte é a Atkinson Hyperlegible, criada para pessoas com baixa visão. Ela diferencia bem "I", "l" e "1" e "O" e "0", o que importa quando se lê um resultado com pressa.

As cores partem do tema do trabalho. O azul-petróleo é a cor principal, por ser institucional e ligada à saúde pública (é a mesma do nosso Business Model Canvas). O âmbar fica só para chamar atenção, como em gestante e prazo perto de vencer. O logotipo é um cassete de teste rápido, e a "fita do caso", que mostra em que etapa o cuidado está, foi desenhada como a janela desse cassete. Os quatro agravos usam uma paleta que funciona para daltônicos, sempre junto com a sigla. Existem tema claro, escuro e de alto contraste.

**10) Acessibilidade.** O sistema pode ser usado inteiro pelo teclado, com foco bem visível. A página tem um link para pular direto ao conteúdo, todo campo tem rótulo e as mensagens de erro ficam ligadas ao campo. Nenhuma informação depende só da cor. Também há ajuste do tamanho da letra, alto contraste e opção de reduzir animações, e o nome social é usado em todas as telas. Nesta etapa a tela de bloqueio foi feita como um diálogo nativo: ela prende o foco, fica por cima de qualquer outra janela aberta e não fecha com Esc. O gráfico do VDRL tem uma descrição em texto para leitores de tela e a opção de tabela.

## 3. Ações previstas na Etapa 1

As ações que levantamos com a turma na aula de 09/11 já estão no protótipo:

| Ação | Onde ver |
|---|---|
| Sino de alertas na barra superior, conforme o perfil | Ao lado do nome do usuário (equipe ou gestão); "Limpar" esconde o que já foi visto |
| Próxima ação e prazo em destaque | Cartões do Seguimento e página da pessoa |
| Botão "Dar baixa" no próprio alerta de lote vencido | Sino, entrando como gestão |
| Data fixa nos dados de demonstração | Rodapé |

## 4. Sugestão de roteiro para conferir

1. Entre como Ana Paula (`ana.ribeiro@demo.poa` / `equipe123`) e repare no nome e no perfil no alto da tela. No celular, eles ficam na faixa abaixo da barra.
2. Abra o menu do usuário. Ele mostra o motivo de uso, não tem mais troca de perfil e tem a opção "Bloquear tela".
3. Bloqueie a tela e tente a senha `gestao123`, que é de outra conta. Ela será recusada. Com `equipe123`, a tela volta onde estava.
4. Em "O que muda em cada perfil?", veja os cartões com nome e motivo. O botão "Sair e entrar como Beatriz" pede a senha dela.
5. No Seguimento, abra um caso de sífilis em tratamento para ver a evolução clínica, o gráfico do VDRL e o quadro de quem vê o caso.
6. Entre como Joana (`joana.martins@demo.poa` / `acs123`). O painel dela já é a busca ativa da microárea: aparecem a pessoa, o endereço e o telefone, sem o diagnóstico.
