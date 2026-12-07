import { useId, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface Aba<T extends string> {
  id: T
  rotulo: ReactNode
  contagem?: number
}

/**
 * Abas com padrão ARIA (setas, Home/End); o conteúdo é renderizado pelo chamador em <TabPanel>.
 * `acoes`: botão da aba ativa (ex.: "Novo usuário") na mesma linha, à direita, em vez de uma linha só para ele.
 */
export function Tabs<T extends string>({
  abas,
  ativa,
  onChange,
  rotulo,
  idBase,
  acoes,
}: {
  abas: Aba<T>[]
  ativa: T
  onChange: (id: T) => void
  rotulo: string
  idBase?: string
  acoes?: ReactNode
}) {
  const gerado = useId()
  const base = idBase ?? gerado
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const mover = (i: number) => {
    const n = (i + abas.length) % abas.length
    onChange(abas[n].id)
    refs.current[n]?.focus()
  }
  // A linha de baixo é uma sombra interna, não borda: o sublinhado da aba ativa pinta por cima dela sem
  // sair da caixa. Com borda e -mb-px, o 1px que sobrava virava uma barra de rolagem vertical no Safari.
  // No celular, `acoes` sobe para uma linha própria, acima das abas, para não espremê-las.
  return (
    <div className="flex flex-col-reverse gap-2 shadow-[inset_0_-1px_0_var(--color-border)] sm:flex-row sm:items-end sm:gap-3">
      <div role="tablist" aria-label={rotulo} className="flex min-w-0 flex-1 gap-1 overflow-x-auto overflow-y-hidden">
        {abas.map((a, i) => {
          const sel = a.id === ativa
          return (
            <button
              key={a.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              role="tab"
              type="button"
              id={`${base}-tab-${a.id}`}
              aria-selected={sel}
              aria-controls={`${base}-painel-${a.id}`}
              tabIndex={sel ? 0 : -1}
              onClick={() => onChange(a.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') mover(i + 1)
                else if (e.key === 'ArrowLeft') mover(i - 1)
                else if (e.key === 'Home') mover(0)
                else if (e.key === 'End') mover(abas.length - 1)
                else return
                e.preventDefault()
              }}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-2 border-b-3 px-4 text-sm font-bold whitespace-nowrap',
                sel ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-fg',
              )}
            >
              {a.rotulo}
              {a.contagem !== undefined && (
                <span className="rounded-full bg-surface-3 px-2 text-xs tabular text-fg">{a.contagem}</span>
              )}
            </button>
          )
        })}
      </div>
      {acoes && <div className="shrink-0 self-end sm:pb-1.5">{acoes}</div>}
    </div>
  )
}

export function TabPanel({ idBase, id, children, className }: { idBase: string; id: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idBase}-painel-${id}`} aria-labelledby={`${idBase}-tab-${id}`} tabIndex={0} className={className}>
      {children}
    </div>
  )
}
