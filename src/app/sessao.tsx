import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Aviso, Carregando } from '@/components/ui/Feedback'
import { LinkButton } from '@/components/ui/Button'
import { CHAVE_SESSAO, type Sessao } from '@/data/api'
import { useBloquearSessao, useSessao } from '@/data/hooks'
import { MINUTOS_PARA_BLOQUEIO } from '@/domain/parametros'
import { pode, type Permissao } from '@/domain/permissoes'
import { ICONE } from '@/components/icones'
import { TelaBloqueada } from './layout/TelaBloqueada'

/** Sessão garantida: usar apenas dentro de rotas protegidas. */
export function useSessaoAtiva(): Sessao {
  const { data } = useSessao()
  if (!data) throw new Error('useSessaoAtiva fora de rota protegida')
  return data
}

export function usePode(permissao: Permissao): boolean {
  const { data } = useSessao()
  return pode(data?.usuario, permissao)
}

/** Entrar, sair ou bloquear em outra aba vale para esta também. */
function useSessaoEntreAbas() {
  const qc = useQueryClient()
  useEffect(() => {
    const aoMudar = (e: StorageEvent) => {
      if (e.key === CHAVE_SESSAO) qc.invalidateQueries({ queryKey: ['sessao'] })
    }
    window.addEventListener('storage', aoMudar)
    return () => window.removeEventListener('storage', aoMudar)
  }, [qc])
}

/**
 * Bloqueia a tela depois de MINUTOS_PARA_BLOQUEIO sem uso (computador da UBS é compartilhado).
 * Guarda só a hora do último uso e confere a cada 15 s, sem recriar timers a cada movimento do mouse.
 */
export function useBloqueioPorInatividade(ativo: boolean) {
  const bloquear = useBloquearSessao()
  const { mutate } = bloquear
  useEffect(() => {
    if (!ativo) return
    let ultimoUso = Date.now()
    const usou = () => {
      ultimoUso = Date.now()
    }
    const eventos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    eventos.forEach((e) => window.addEventListener(e, usou, { passive: true }))
    const relogio = window.setInterval(() => {
      if (Date.now() - ultimoUso >= MINUTOS_PARA_BLOQUEIO * 60_000) mutate('inatividade')
    }, 15_000)
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, usou))
      window.clearInterval(relogio)
    }
  }, [ativo, mutate])
}

/**
 * Sem sessão, leva à tela de login e volta para a página pedida depois de entrar.
 * Com a sessão bloqueada, mostra a tela de bloqueio por cima: o sistema continua montado por baixo
 * (inerte), para não perder o que estava sendo digitado. Se a página foi aberta já bloqueada, nada do
 * sistema é montado até a senha.
 */
export function Protegida({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, error } = useSessao()
  const local = useLocation()
  const [jaLiberada, setJaLiberada] = useState(false)
  useSessaoEntreAbas()
  if (data && !data.bloqueada && !jaLiberada) setJaLiberada(true)

  if (isError) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <Aviso tom="perigo" titulo="Não foi possível carregar a sessão">
          {error.message}
        </Aviso>
      </div>
    )
  }
  if (isLoading) return <Carregando texto="Carregando…" className="min-h-dvh" />
  if (!data) return <Navigate to="/entrar" replace state={{ de: local.pathname + local.search }} />
  return (
    <>
      {jaLiberada && (
        <div inert={data.bloqueada} aria-hidden={data.bloqueada || undefined}>
          {children}
        </div>
      )}
      {data.bloqueada && <TelaBloqueada sessao={data} />}
    </>
  )
}

export function ExigePermissao({ permissao, children }: { permissao: Permissao; children: ReactNode }) {
  const permitido = usePode(permissao)
  return permitido ? <>{children}</> : <AcessoRestrito />
}

function AcessoRestrito() {
  useEffect(() => {
    document.title = 'Acesso restrito · Testagem UBS'
  }, [])
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-16 text-center">
      <ICONE.auditoria className="size-10 text-muted" aria-hidden />
      <h1 className="text-2xl font-bold">Acesso restrito</h1>
      <p className="text-muted">
        Seu perfil não tem permissão para esta área. Se precisar de acesso, fale com a gestão da UBS ou
        com o suporte.
      </p>
      <LinkButton to="/" variante="secundario">
        Voltar ao painel
      </LinkButton>
    </div>
  )
}
