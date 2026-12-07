import type { LucideIcon } from 'lucide-react'
import { ICONE } from '@/components/icones'
import { pode, type Permissao } from '@/domain/permissoes'
import type { Usuario } from '@/domain/types'

export interface ItemNav {
  para: string
  rotulo: string
  icone: LucideIcon
  permissao?: Permissao
  fim?: boolean
}

export interface GrupoNav {
  titulo: string
  itens: ItemNav[]
}

/** Arquitetura de informação: agrupada pelas etapas do trabalho (proximidade). */
export const NAVEGACAO: GrupoNav[] = [
  {
    titulo: 'Atendimento',
    itens: [
      { para: '/', rotulo: 'Painel', icone: ICONE.painel, permissao: 'painel.ver', fim: true },
      { para: '/testagem/nova', rotulo: 'Nova testagem', icone: ICONE.novaTestagem, permissao: 'testagem.registrar' },
      { para: '/testagens', rotulo: 'Testagens', icone: ICONE.testagens, permissao: 'testagem.ver' },
      { para: '/pessoas', rotulo: 'Pessoas', icone: ICONE.pessoas, permissao: 'pessoa.ver' },
    ],
  },
  {
    titulo: 'Acompanhamento',
    itens: [
      { para: '/seguimento', rotulo: 'Seguimento de casos', icone: ICONE.seguimento, permissao: 'caso.ver' },
      { para: '/busca-ativa', rotulo: 'Busca ativa', icone: ICONE.buscaAtiva, permissao: 'busca.ver' },
      { para: '/notificacoes', rotulo: 'Notificações', icone: ICONE.notificacoes, permissao: 'notificacao.ver' },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      { para: '/estoque', rotulo: 'Estoque de testes', icone: ICONE.estoque, permissao: 'estoque.ver' },
      { para: '/indicadores', rotulo: 'Indicadores', icone: ICONE.indicadores, permissao: 'indicadores.ubs' },
    ],
  },
  {
    titulo: 'Sistema',
    itens: [
      { para: '/auditoria', rotulo: 'Auditoria', icone: ICONE.auditoria, permissao: 'auditoria.ver' },
      { para: '/configuracoes', rotulo: 'Configurações', icone: ICONE.configuracoes, permissao: 'config.gerir' },
      { para: '/ajuda', rotulo: 'Ajuda', icone: ICONE.ajuda },
    ],
  },
]

/**
 * Menu da gestão e vigilância: só o trabalho de gestão (notificações a enviar, estoque, indicadores) e a
 * auditoria. Testagens, pessoas, casos e busca ativa são da equipe; a gestão ainda pode consultá-los (abrir o
 * caso de uma notificação, por exemplo), mas pelos links das próprias telas, sem item no menu.
 */
const NAVEGACAO_GESTAO: GrupoNav[] = [
  {
    titulo: 'Gestão',
    itens: [
      { para: '/', rotulo: 'Painel', icone: ICONE.painel, permissao: 'painel.ver', fim: true },
      { para: '/notificacoes', rotulo: 'Notificações', icone: ICONE.notificacoes, permissao: 'notificacao.ver' },
      { para: '/estoque', rotulo: 'Estoque de testes', icone: ICONE.estoque, permissao: 'estoque.ver' },
      { para: '/indicadores', rotulo: 'Indicadores', icone: ICONE.indicadores, permissao: 'indicadores.ubs' },
    ],
  },
  {
    titulo: 'Sistema',
    itens: [
      { para: '/auditoria', rotulo: 'Auditoria', icone: ICONE.auditoria, permissao: 'auditoria.ver' },
      { para: '/ajuda', rotulo: 'Ajuda', icone: ICONE.ajuda },
    ],
  },
]

/** Grupos e itens do menu lateral da conta: o menu do perfil, sem os itens que ela não pode abrir. */
export function menuDe(usuario: Pick<Usuario, 'perfil' | 'microareaId'>): GrupoNav[] {
  const grupos = usuario.perfil === 'gestao' ? NAVEGACAO_GESTAO : NAVEGACAO
  return grupos
    .map((g) => ({ ...g, itens: g.itens.filter((i) => !i.permissao || pode(usuario, i.permissao)) }))
    .filter((g) => g.itens.length > 0)
}
