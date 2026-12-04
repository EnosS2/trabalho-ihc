import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ICONE } from '@/components/icones'
import { cn } from '@/lib/cn'

type TipoToast = 'sucesso' | 'erro' | 'info'
/** Ação dentro do aviso (ex.: "Desfazer"). O aviso fica mais tempo na tela quando tem ação. */
export interface AcaoToast {
  rotulo: string
  aoClicar: () => void
}

interface ToastItem {
  id: number
  tipo: TipoToast
  mensagem: string
  acao?: AcaoToast
}

interface ToastApi {
  sucesso: (m: string, acao?: AcaoToast) => void
  erro: (m: string | unknown) => void
  info: (m: string) => void
}

const Ctx = createContext<ToastApi | null>(null)

/** Avisos temporários anunciados por leitor de tela (aria-live) — feedback do sistema (Nielsen #1). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ToastItem[]>([])
  const remover = useCallback((id: number) => setItens((xs) => xs.filter((x) => x.id !== id)), [])
  const adicionar = useCallback(
    (tipo: TipoToast, mensagem: string, acao?: AcaoToast) => {
      const id = Date.now() + Math.random()
      setItens((xs) => [...xs.slice(-3), { id, tipo, mensagem, acao }])
      setTimeout(() => remover(id), tipo === 'erro' || acao ? 10000 : 5000)
    },
    [remover],
  )
  // Com um diálogo modal aberto, o resto da página fica atrás do fundo escurecido e inerte: o aviso iria
  // parar lá, borrado e sem clique. Por isso os avisos são levados para dentro do diálogo do topo.
  const [modal, setModal] = useState<HTMLDialogElement | null>(null)
  useEffect(() => {
    const atualizar = () => {
      const ehModal = (d: Element) => {
        try {
          return d.matches(':modal')
        } catch {
          return true // navegador sem :modal: todo <dialog> aberto aqui é modal
        }
      }
      const abertos = [...document.querySelectorAll('dialog[open]')].filter(ehModal)
      setModal((abertos.at(-1) as HTMLDialogElement | undefined) ?? null)
    }
    const observador = new MutationObserver(atualizar)
    observador.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    atualizar()
    return () => observador.disconnect()
  }, [])
  const destino = modal?.isConnected && modal.open ? modal : null
  const api = useMemo<ToastApi>(
    () => ({
      sucesso: (m, acao) => adicionar('sucesso', m, acao),
      info: (m) => adicionar('info', m),
      erro: (m) => adicionar('erro', m instanceof Error ? m.message : typeof m === 'string' ? m : 'Ocorreu um erro inesperado.'),
    }),
    [adicionar],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      {createPortal(
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end">
        <div aria-live="polite" role="status" className="flex w-full flex-col items-center gap-2 sm:items-end">
          {itens
            .filter((i) => i.tipo !== 'erro')
            .map((i) => (
              <ToastView key={i.id} item={i} aoFechar={() => remover(i.id)} />
            ))}
        </div>
        <div aria-live="assertive" role="alert" className="flex w-full flex-col items-center gap-2 sm:items-end">
          {itens
            .filter((i) => i.tipo === 'erro')
            .map((i) => (
              <ToastView key={i.id} item={i} aoFechar={() => remover(i.id)} />
            ))}
        </div>
      </div>,
        destino ?? document.body,
      )}
    </Ctx.Provider>
  )
}

function ToastView({ item, aoFechar }: { item: ToastItem; aoFechar: () => void }) {
  const Icone = item.tipo === 'sucesso' ? ICONE.ok : item.tipo === 'erro' ? ICONE.erro : ICONE.info
  return (
    <div
      className={cn(
        'pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border bg-surface p-4 shadow-xl',
        item.tipo === 'sucesso' && 'border-success/50',
        item.tipo === 'erro' && 'border-danger/60',
        item.tipo === 'info' && 'border-info/50',
      )}
    >
      <Icone
        className={cn(
          'mt-0.5 size-5 shrink-0',
          item.tipo === 'sucesso' && 'text-success',
          item.tipo === 'erro' && 'text-danger',
          item.tipo === 'info' && 'text-info',
        )}
        aria-hidden
      />
      <p className="flex-1 text-sm font-bold">{item.mensagem}</p>
      {item.acao && (
        <button
          type="button"
          onClick={() => {
            item.acao!.aoClicar()
            aoFechar()
          }}
          className="-my-1 shrink-0 rounded-md px-2 py-1 text-sm font-bold text-primary underline-offset-2 hover:bg-primary-soft hover:underline"
        >
          {item.acao.rotulo}
        </button>
      )}
      <button type="button" onClick={aoFechar} aria-label="Fechar aviso" className="-m-1 rounded p-1 text-muted hover:bg-surface-3">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}

export function useToast() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useToast fora do ToastProvider')
  return ctx
}
