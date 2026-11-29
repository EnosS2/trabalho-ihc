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
  acs: {
    nome: 'Joana Martins',
    quem: 'Agente comunitária de saúde da UBS Glória, microárea 01. Usa o celular durante as visitas.',
    motivo:
      'Precisa saber quem da sua microárea perdeu um retorno e registrar a visita ou o telefonema na hora, sem depender de lista em papel.',
    tarefas: ['Lista de busca ativa da microárea', 'Ligar com um toque e ver o endereço', 'Registrar tentativas de contato e o resultado'],
    naoVe: 'Não vê diagnóstico, exame nem tratamento: só que a pessoa precisa voltar à UBS (sigilo).',
  },
  executor: {
    nome: 'Ana Paula Ribeiro',
    quem: 'Enfermeira da UBS Glória. Faz testes rápidos o dia todo, entre outros atendimentos.',
    motivo:
      'Precisa registrar o teste seguindo o fluxograma sem errar a sequência e não perder de vista quem aguarda confirmatório ou tratamento.',
    tarefas: ['Registrar testagem guiada pelo fluxograma', 'Cadastrar pessoas', 'Conduzir o seguimento e a evolução clínica dos casos', 'Consultar o estoque, sem gerenciar'],
    naoVe: 'Não vê pessoas de outras UBS nem gerencia estoque, notificação ou usuários.',
  },
  responsavel_tecnico: {
    nome: 'Beatriz Rocha',
    quem: 'Enfermeira responsável técnica da UBS Glória. Responde pela unidade perante a coordenadoria.',
    motivo:
      'Precisa evitar que kits vençam ou faltem, notificar dentro do prazo e mostrar à coordenação os resultados da unidade.',
    tarefas: ['Tudo do executor', 'Gerenciar o estoque: lotes, baixas e fechamento SISLOGLAB', 'Enviar notificações e ver indicadores da UBS', 'Consultar a auditoria da UBS'],
    naoVe: 'Não vê pessoas de outras UBS nem configura o sistema.',
  },
  gestor: {
    nome: 'Marcos Pereira',
    quem: 'Gestão da Atenção Primária e Vigilância (DVS). Acompanha as 10 UBS e as coordenadorias.',
    motivo:
      'Precisa comparar UBS e territórios para distribuir insumos e cobrar o seguimento onde ele atrasa, sem acessar dados de pacientes.',
    tarefas: ['Indicadores por UBS e território', 'Comparar coordenadorias', 'Exportar CSV'],
    naoVe: 'Não vê nomes, documentos nem evolução clínica: só números agregados.',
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
