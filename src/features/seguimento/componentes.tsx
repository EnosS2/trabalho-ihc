import { Link } from 'react-router'
import { AgravoBadge, GestanteBadge, PrazoBadge } from '@/components/ui/Badge'
import type { PendenciaPainel } from '@/data/api'
import type { Pendencia } from '@/domain/rules/seguimento'
import { cn } from '@/lib/cn'

/**
 * Lista de pendências com prazo. Cada linha: quem e o que fazer (à esquerda) e até quando (à direita).
 * A urgência aparece uma vez só, no selo do prazo; a ordem já vem da API (`compararUrgencia`).
 */
export function ListaPendencias({ itens, vazio }: { itens: PendenciaPainel[]; vazio?: string }) {
  if (itens.length === 0) {
    return <p className="px-1 py-4 text-sm text-muted">{vazio ?? 'Nenhuma pendência.'}</p>
  }
  return (
    <ul className="flex flex-col divide-y divide-border">
      {itens.map((p) => (
        <li key={`${p.casoId}-${p.chave}`}>
          <Link
            to={`/seguimento/${p.casoId}`}
            className="flex flex-col gap-2 rounded-md px-2 py-3 hover:bg-surface-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{p.pessoaNome}</span>
                <AgravoBadge agravo={p.agravo} />
                {p.gestante && <GestanteBadge />}
              </span>
              <span className="block text-sm text-muted">
                {p.descricao}
                {p.emBuscaAtiva && '. Na busca ativa'}
              </span>
            </span>
            <span className="flex shrink-0">
              <PrazoBadge prazo={p.prazo} diasRestantes={p.diasRestantes} comData />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * Próxima ação do caso em destaque: o que fazer, em negrito, e até quando. A urgência fica só no
 * selo do prazo (o fundo não muda de cor), para o vermelho não se repetir em borda, fundo e ícone.
 * Não é link: quem usa decide o destino.
 */
export function ProximaAcao({
  pendencia: p,
  outras = 0,
  semRotulo,
  className,
}: {
  pendencia: Pendencia
  outras?: number
  /** Sem o rótulo "Próxima ação" quando a seção em volta já tem esse título. */
  semRotulo?: boolean
  className?: string
}) {
  return (
    <span className={cn('flex flex-col gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 py-2', className)}>
      {!semRotulo && <span className="text-xs font-bold text-muted">Próxima ação</span>}
      <span className="font-bold leading-snug text-fg">{p.descricao}</span>
      <span className="flex">
        <PrazoBadge prazo={p.prazo} diasRestantes={p.diasRestantes} comData />
      </span>
      {outras > 0 && <span className="text-xs text-muted">e mais {outras === 1 ? '1 pendência' : `${outras} pendências`}</span>}
    </span>
  )
}
