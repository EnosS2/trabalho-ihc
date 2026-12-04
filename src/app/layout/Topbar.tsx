import { ChevronDown, CircleHelp, Lock, LogOut, Menu } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { usePode, useSessaoAtiva } from '@/app/sessao'
import { useToast } from '@/components/ui/Toast'
import { useBloquearSessao, useSair } from '@/data/hooks'
import { PERFIL_ROTULO } from '@/domain/rotulos'
import { BuscaGlobal } from './BuscaGlobal'
import { Avatar, perfilELotacao } from './Identidade'
import { Logo } from './Logo'
import { SinoAlertas } from './SinoAlertas'
import { Suspenso } from './Suspenso'

const LISTAS_COM_BUSCA = ['/pessoas', '/testagens', '/seguimento']

/**
 * Barra superior. Quem está conectado aparece em TODAS as telas e larguras: nome e perfil no botão do
 * menu do usuário (≥ 640px) ou numa faixa logo abaixo da barra (celular). O perfil não se troca aqui:
 * vem da conta. Para usar outra conta, sai e entra com a senha dela.
 */
export function Topbar({ aoAbrirMenu }: { aoAbrirMenu: () => void }) {
  const sessao = useSessaoAtiva()
  const { usuario, ubs, territorio, microarea } = sessao
  const sair = useSair()
  const bloquear = useBloquearSessao()
  const toast = useToast()
  const navegar = useNavigate()
  const { pathname } = useLocation()
  // Nas listas que já têm busca própria, a busca global sairia duplicada na mesma tela.
  const podeBuscar = usePode('pessoa.ver') && !LISTAS_COM_BUSCA.includes(pathname)
  const contexto = ubs
    ? [ubs.nome, territorio?.nome, microarea?.descricao].filter(Boolean).join(', ')
    : 'Rede municipal de Porto Alegre'
  const identidade = perfilELotacao(sessao)

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
      <div className="flex min-h-16 items-center gap-2 px-3 sm:px-6">
        <button
          type="button"
          onClick={aoAbrirMenu}
          aria-label="Abrir menu de navegação"
          className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-surface-3 lg:hidden"
        >
          <Menu className="size-6" aria-hidden />
        </button>
        <div className="lg:hidden">
          <Logo semSubtitulo />
        </div>

        {podeBuscar && <BuscaGlobal />}

        <div className="ml-auto flex items-center gap-1">
          <SinoAlertas />
          <Suspenso
            classePainel="max-h-[calc(100dvh-5.5rem)] overflow-y-auto"
            rotulo={`Menu do usuário. Conectado como ${usuario.nome}, ${identidade}`}
            gatilho={
              <>
                <Avatar nome={usuario.nome} />
                <span className="hidden max-w-56 text-left leading-tight sm:block">
                  <span className="block truncate text-sm font-bold">{usuario.nome}</span>
                  <span className="block truncate text-xs text-muted">{identidade}</span>
                </span>
                <ChevronDown className="size-4 text-muted" aria-hidden />
              </>
            }
          >
            {(fechar) => (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <Avatar nome={usuario.nome} grande />
                  <div className="min-w-0">
                    <p className="font-bold">{usuario.nome}</p>
                    <p className="text-sm text-muted">{usuario.cargo}</p>
                    <p className="text-sm break-all text-muted">{usuario.email}</p>
                  </div>
                </div>
                <p className="rounded-lg bg-surface-2 p-3 text-sm">
                  <span className="block font-bold">{PERFIL_ROTULO[usuario.perfil]}</span>
                  <span className="block text-muted">{contexto}</span>
                </p>
                <Link
                  to="/perfis"
                  onClick={fechar}
                  className="flex min-h-11 items-center gap-2 rounded-lg border-t border-border px-2 pt-1 text-sm font-bold text-primary hover:underline"
                >
                  <CircleHelp className="size-4" aria-hidden /> O que muda em cada perfil?
                </Link>
                <button
                  type="button"
                  disabled={bloquear.isPending}
                  onClick={() => {
                    fechar()
                    bloquear.mutate('manual', { onError: (e) => toast.erro(e) })
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-lg border-t border-border px-2 pt-1 text-left text-sm font-bold text-primary hover:underline"
                >
                  <Lock className="size-4" aria-hidden /> Bloquear tela
                </button>
                <button
                  type="button"
                  disabled={sair.isPending}
                  onClick={async () => {
                    fechar()
                    try {
                      await sair.mutateAsync(undefined)
                      navegar('/entrar', { replace: true })
                    } catch (e) {
                      toast.erro(e)
                    }
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-lg border-t border-border px-2 pt-1 text-left text-sm font-bold text-danger hover:underline"
                >
                  <LogOut className="size-4" aria-hidden /> Sair
                </button>
              </div>
            )}
          </Suspenso>
        </div>
      </div>
      {/* Celular: o nome não cabe no botão, então fica numa faixa própria, sempre visível. */}
      <p className="flex items-center gap-1.5 border-t border-border px-3 py-1.5 text-xs sm:hidden" aria-hidden>
        <span className="truncate">
          <span className="font-bold">{usuario.nome}</span> <span className="text-muted">{identidade}</span>
        </span>
      </p>
    </header>
  )
}
