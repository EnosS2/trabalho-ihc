import type { LucideIcon } from 'lucide-react'
import { ICONE } from '@/components/icones'
import type { Permissao } from '@/domain/permissoes'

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
