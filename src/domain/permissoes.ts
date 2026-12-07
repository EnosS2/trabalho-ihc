import type { Perfil, Usuario } from './types'

/**
 * Matriz de permissões (níveis de acesso). Controla menu, rotas e botões.
 * O backend deve aplicar a mesma matriz; o front apenas reflete para a interface.
 */
export type Permissao =
  | 'painel.ver'
  | 'testagem.registrar'
  | 'testagem.ver'
  | 'pessoa.ver'
  | 'pessoa.editar'
  | 'caso.ver'
  | 'caso.editar'
  | 'busca.ver'
  | 'busca.registrar'
  | 'estoque.ver'
  | 'estoque.gerir'
  | 'notificacao.ver'
  | 'notificacao.enviar'
  | 'indicadores.ubs'
  | 'indicadores.rede'
  | 'auditoria.ver'
  | 'config.gerir'

/** Equipe de saúde da UBS: quem testa (executor) e quem busca na comunidade (ACS), num perfil só. */
const EQUIPE: Permissao[] = [
  'painel.ver',
  'testagem.registrar',
  'testagem.ver',
  'pessoa.ver',
  'pessoa.editar',
  'caso.ver',
  'caso.editar',
  'busca.ver',
  'busca.registrar',
  'estoque.ver',
  'notificacao.ver',
]

/**
 * Gestão e vigilância: responsável técnico(a) da UBS e Gestão APS / Vigilância, num perfil só.
 * Não faz o atendimento (testar, cadastrar, conduzir o caso, registrar contato da busca ativa): isso é da
 * equipe. Consulta o que a equipe registra para acompanhar, e cuida do estoque, da notificação e dos indicadores.
 */
const GESTAO: Permissao[] = [
  'painel.ver',
  'testagem.ver',
  'pessoa.ver',
  'caso.ver',
  'busca.ver',
  'estoque.ver',
  'estoque.gerir',
  'notificacao.ver',
  'notificacao.enviar',
  'indicadores.ubs',
  'indicadores.rede',
  'auditoria.ver',
]

export const PERMISSOES: Record<Perfil, readonly Permissao[]> = {
  equipe: EQUIPE,
  gestao: GESTAO,
  admin: ['painel.ver', 'auditoria.ver', 'config.gerir'],
}

/** Nível hierárquico exibido na interface (1 = mais restrito). */
export const NIVEL_ACESSO: Record<Perfil, { nivel: number; escopo: string; descricao: string }> = {
  equipe: {
    nivel: 1,
    escopo: 'Própria UBS',
    descricao:
      'Agentes comunitários e executores de teste rápido: registram testagens, cadastram pessoas, conduzem o seguimento dos casos e a busca ativa da UBS. Consultam o estoque, sem gerenciar. O agente comunitário (lotado numa microárea) vê só a busca ativa, sem diagnóstico.',
  },
  gestao: {
    nivel: 2,
    escopo: 'Própria UBS (gestão) e rede (agregado)',
    descricao:
      'Responsável técnico(a) e Gestão APS / Vigilância: não faz o atendimento (testagem, cadastro, condutas, busca ativa), só acompanha o que a equipe registra. Gerencia o estoque, envia as notificações, consulta a auditoria da UBS e os indicadores da UBS e de toda a rede (agregados, sem identificação).',
  },
  admin: {
    nivel: 3,
    escopo: 'Sistema',
    descricao: 'Gerencia usuários, unidades e parâmetros; consulta auditoria. Não acessa dados clínicos.',
  },
}

/**
 * Agente comunitário de saúde: usuário da equipe lotado numa microárea. Está no mesmo perfil da equipe,
 * mas por sigilo (LGPD) não vê dado clínico: só quem precisa voltar à UBS, com endereço e telefone.
 */
export function ehAgenteComunitario(usuario: Pick<Usuario, 'perfil' | 'microareaId'>): boolean {
  return usuario.perfil === 'equipe' && Boolean(usuario.microareaId)
}

/** Permissões do agente comunitário: painel, busca ativa e registro de contato. Sem caso, testagem nem cadastro. */
export const PERMISSOES_AGENTE_COMUNITARIO: readonly Permissao[] = ['painel.ver', 'busca.ver', 'busca.registrar']

/** Permissões efetivas da conta: as do perfil, restritas para o agente comunitário. */
export function permissoesDe(usuario: Pick<Usuario, 'perfil' | 'microareaId'>): readonly Permissao[] {
  return ehAgenteComunitario(usuario) ? PERMISSOES_AGENTE_COMUNITARIO : PERMISSOES[usuario.perfil]
}

export function pode(usuario: Pick<Usuario, 'perfil' | 'microareaId'> | null | undefined, permissao: Permissao): boolean {
  if (!usuario) return false
  return permissoesDe(usuario).includes(permissao)
}
