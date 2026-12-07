import type { Perfil } from './types'

/**
 * Persona de cada perfil de usuário: quem é (nome), por que usa o sistema (motivo) e o que precisa.
 * Os nomes são os das contas de demonstração, para quem testa o protótipo reconhecer a pessoa ao entrar.
 * Exibida em /perfis, no menu do usuário e no guia de estilo (docs/design-ihc.md, seção 1).
 */
export interface Persona {
  nome: string
  /** Quem é: cargo, onde trabalha e contexto de uso. */
  quem: string
  /** Motivo de uso: o problema que o sistema resolve para essa pessoa. */
  motivo: string
  /** O que faz no sistema. */
  tarefas: string[]
  /** O que não vê, e por quê (minimização de dados, LGPD). */
  naoVe: string
}

export const PERSONA: Record<Perfil, Persona> = {
  equipe: {
    nome: 'Ana Paula Ribeiro',
    quem:
      'Enfermeira da UBS Glória. Faz testes rápidos o dia todo, entre outros atendimentos. O mesmo perfil vale para técnicos de enfermagem e agentes comunitários de saúde, que usam o celular nas visitas.',
    motivo:
      'Precisa registrar o teste seguindo o fluxograma sem errar a sequência, não perder de vista quem aguarda confirmatório ou tratamento e localizar na comunidade quem perdeu um retorno.',
    tarefas: [
      'Registrar testagem guiada pelo fluxograma',
      'Cadastrar pessoas',
      'Conduzir o seguimento e a evolução clínica dos casos',
      'Busca ativa: ligar com um toque, ver o endereço e registrar tentativas de contato',
      'Consultar o estoque, sem gerenciar',
    ],
    naoVe:
      'Não vê pessoas de outras UBS nem gerencia estoque, notificação ou usuários. O agente comunitário vê só a busca ativa, sem diagnóstico, exame nem tratamento (sigilo).',
  },
  gestao: {
    nome: 'Beatriz Rocha',
    quem:
      'Enfermeira responsável técnica da UBS Glória. Responde pela unidade perante a coordenadoria. O mesmo perfil vale para a Gestão da Atenção Primária e a Vigilância (DVS).',
    motivo:
      'Precisa evitar que kits vençam ou faltem, notificar dentro do prazo e comparar a unidade com as outras UBS e territórios para cobrar o seguimento onde ele atrasa.',
    tarefas: [
      'Acompanhar o seguimento e a busca ativa da equipe, só para consulta',
      'Gerenciar o estoque: lotes, baixas e fechamento SISLOGLAB',
      'Enviar notificações',
      'Indicadores da UBS e da rede: comparar UBS e coordenadorias, exportar CSV',
      'Consultar a auditoria da UBS',
    ],
    naoVe:
      'Não faz o atendimento: não registra testagem, não cadastra pessoa, não registra conduta nem contato da busca ativa (isso é da equipe). Não vê pessoas de outras UBS (delas, só números agregados) nem configura o sistema.',
  },
  admin: {
    nome: 'Paula Schmitt',
    quem: 'Suporte de TI da Secretaria. Cuida das contas e da configuração do sistema.',
    motivo:
      'Precisa liberar e bloquear acessos, ajustar prazos e investigar na auditoria quem fez o quê, sem tocar em dado clínico.',
    tarefas: ['Usuários, perfis e lotação', 'Prazos e estoque mínimo', 'Auditoria de acessos'],
    naoVe: 'Não vê dados clínicos nem cadastros de pessoas atendidas.',
  },
}
