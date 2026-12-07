import { matchPath } from 'react-router'
import { pode, type Permissao } from '@/domain/permissoes'
import type { Usuario } from '@/domain/types'

/**
 * Permissão exigida por rota: fonte única para o router e para o destino depois do login.
 * Rotas fora da tabela (ajuda, perfis, página não encontrada) são abertas a qualquer conta.
 */
export const PERMISSAO_DA_ROTA = {
  '/': 'painel.ver',
  '/testagem/nova': 'testagem.registrar',
  '/testagens': 'testagem.ver',
  '/testagens/:id': 'testagem.ver',
  '/pessoas': 'pessoa.ver',
  '/pessoas/nova': 'pessoa.editar',
  '/pessoas/:id': 'pessoa.ver',
  '/pessoas/:id/editar': 'pessoa.editar',
  '/seguimento': 'caso.ver',
  '/seguimento/:id': 'caso.ver',
  '/busca-ativa': 'busca.ver',
  '/notificacoes': 'notificacao.ver',
  '/estoque': 'estoque.ver',
  '/indicadores': 'indicadores.ubs',
  '/auditoria': 'auditoria.ver',
  '/configuracoes': 'config.gerir',
} as const satisfies Record<string, Permissao>

export type RotaProtegida = keyof typeof PERMISSAO_DA_ROTA

/**
 * Para onde ir depois de entrar. A página pedida antes do login pode ser de outra conta (a sessão caiu em
 * outra aba, ou alguém saiu e outra pessoa entrou): se a conta nova não tem permissão, vai para o painel
 * em vez de cair em "Acesso restrito".
 */
export function destinoAposEntrar(caminho: string | undefined, usuario: Pick<Usuario, 'perfil' | 'microareaId'>): string {
  if (!caminho || !caminho.startsWith('/') || caminho.startsWith('//') || caminho.startsWith('/entrar')) return '/'
  const semBusca = caminho.split(/[?#]/)[0]
  const rota = (Object.keys(PERMISSAO_DA_ROTA) as RotaProtegida[]).find((padrao) =>
    matchPath({ path: padrao, end: true }, semBusca),
  )
  if (rota && !pode(usuario, PERMISSAO_DA_ROTA[rota])) return '/'
  return caminho
}
