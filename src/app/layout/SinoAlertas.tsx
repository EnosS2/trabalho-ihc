import type { LucideIcon } from 'lucide-react'
import { PackageMinus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useSessaoAtiva } from '@/app/sessao'
import { ICONE } from '@/components/icones'
import { LinkButton } from '@/components/ui/Button'
import { useBuscaAtiva, useEstoque, usePainelUbs } from '@/data/hooks'
import { assinaturaAlerta, montarAlertas, separarVistos, type Alerta, type CategoriaAlerta, type DestinoAlerta } from '@/domain/rules/alertas'
import { pode } from '@/domain/permissoes'
import { cn } from '@/lib/cn'
import { plural } from '@/lib/texto'
import { Suspenso } from './Suspenso'

const ICONE_CATEGORIA: Record<CategoriaAlerta, LucideIcon> = {
  seguimento: ICONE.seguimento,
  notificacao: ICONE.notificacoes,
  estoque: ICONE.estoque,
  busca: ICONE.buscaAtiva,
}

function caminho(d: DestinoAlerta): string {
  switch (d.tela) {
    case 'pendencias':
      return `/?pendencias=${d.janela}`
    case 'notificacoes':
      return '/notificacoes'
    case 'estoque':
      return '/estoque'
    case 'busca-ativa':
      return '/busca-ativa'
  }
}

/** Junta o que é urgente para o perfil; cada fonte só é consultada se o perfil tem acesso. */
function useAlertas() {
  const { usuario } = useSessaoAtiva()
  const veCasos = pode(usuario, 'caso.ver')
  // Pendências de seguimento e busca ativa só para quem faz o atendimento: a gestão acompanha, não executa.
  const conduzCasos = pode(usuario, 'caso.editar')
  const veBusca = pode(usuario, 'busca.registrar')
  // Alerta de estoque só para quem gere o estoque: para a equipe, era ruído sobre o que ela não resolve.
  const veEstoque = pode(usuario, 'estoque.gerir')
  const painel = usePainelUbs(veCasos)
  const busca = useBuscaAtiva({ status: 'aberta' }, veBusca)
  const estoque = useEstoque(veEstoque)
  const temFonte = veCasos || veBusca || veEstoque
  const alertas = montarAlertas({
    pendencias: conduzCasos ? painel.data?.pendencias : undefined,
    notificacoes:
      painel.data && pode(usuario, 'notificacao.enviar')
        ? { pendentes: painel.data.resumo.notificacoesPendentes, atrasadas: painel.data.resumo.notificacoesAtrasadas }
        : undefined,
    estoque: estoque.data?.alertas,
    buscaAtivaAbertas: busca.data?.length,
  })
  return { temFonte, alertas, podeDarBaixa: pode(usuario, 'estoque.gerir'), usuarioId: usuario.id }
}

/**
 * Alertas que a pessoa limpou, guardados neste navegador por conta. Guarda a assinatura (id + texto):
 * se o alerta muda (mais pendências vencidas, outro lote), ele volta. Limpar guarda só os atuais.
 */
function useAlertasVistos(usuarioId: string) {
  const chave = `testagem-ubs:alertas-vistos:${usuarioId}`
  const [vistos, setVistos] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(chave) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  function limpar(alertas: Alerta[]) {
    const novos = alertas.map(assinaturaAlerta)
    setVistos(novos)
    localStorage.setItem(chave, JSON.stringify(novos))
  }
  return { vistos, limpar }
}

/**
 * Sino da barra superior: o que é urgente fica a um clique de qualquer tela. O número conta os
 * alertas; fica vermelho se algum é grave (vencido ou fora do prazo). É a fonte única de alertas:
 * o painel e o menu lateral não repetem esses números. Admin, sem fonte de alerta, não vê o sino.
 */
export function SinoAlertas() {
  const { temFonte, alertas, podeDarBaixa, usuarioId } = useAlertas()
  const { vistos, limpar } = useAlertasVistos(usuarioId)
  const [verVistos, setVerVistos] = useState(false)
  if (!temFonte) return null
  const { novos, jaVistos } = separarVistos(alertas, vistos)
  const graves = novos.filter((a) => a.grave).length
  const visiveis = verVistos ? alertas : novos
  const rotulo =
    novos.length === 0
      ? 'Alertas: nada novo'
      : `Alertas: ${novos.length} ${novos.length === 1 ? 'novo' : 'novos'}${graves ? `, ${plural(graves, 'urgente')}` : ''}`

  return (
    <Suspenso
      rotulo={rotulo}
      classeGatilho="relative size-11 justify-center px-0"
      classePainel="max-sm:fixed max-sm:inset-x-4 max-sm:top-[6.25rem] max-sm:mt-0 max-sm:w-auto"
      gatilho={
        <>
          <ICONE.alertas className="size-6" aria-hidden />
          {novos.length > 0 && (
            <span
              aria-hidden
              className={cn(
                'absolute top-1 right-0.5 min-w-5 rounded-full px-1 text-center text-xs leading-5 font-bold tabular',
                graves ? 'bg-danger text-white dark:text-bg' : 'bg-primary text-on-primary',
              )}
            >
              {novos.length}
            </span>
          )}
        </>
      }
    >
      {(fechar) => (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Alertas</h2>
            {novos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  limpar(alertas)
                  setVerVistos(false)
                }}
                className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-bold text-primary hover:bg-primary-soft"
              >
                Limpar
              </button>
            )}
          </div>
          {visiveis.length === 0 ? (
            <p className="flex items-center gap-2 py-2 text-sm text-muted">
              <ICONE.ok className="size-5 text-success" aria-hidden /> {alertas.length === 0 ? 'Nada urgente agora.' : 'Nada novo.'}
            </p>
          ) : (
            <ul className="-mx-2 flex max-h-[min(28rem,70vh)] flex-col divide-y divide-border overflow-y-auto">
              {visiveis.map((a) => {
                const Icone = ICONE_CATEGORIA[a.categoria]
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1">
                    <Link
                      to={caminho(a.destino)}
                      onClick={fechar}
                      className="-mx-1 flex min-w-0 flex-1 basis-48 gap-3 rounded-md px-1 py-1.5 text-sm hover:bg-surface-2"
                    >
                      <Icone className={cn('mt-0.5 size-5 shrink-0', a.grave ? 'text-danger' : 'text-warning')} aria-hidden />
                      <span className="min-w-0">
                        <span className="sr-only">{a.grave ? 'Urgente: ' : 'Atenção: '}</span>
                        <span className={cn(a.detalhe && 'font-bold')}>{a.texto}</span>
                        {a.detalhe && <span className={cn('block', a.grave ? 'text-danger' : 'text-muted')}>{a.detalhe}</span>}
                      </span>
                    </Link>
                    {a.loteParaBaixa && podeDarBaixa && (
                      <LinkButton
                        to={`/estoque?baixa=${a.loteParaBaixa}`}
                        onClick={fechar}
                        tamanho="sm"
                        variante="secundario"
                        icone={PackageMinus}
                        className="ml-8"
                      >
                        Dar baixa
                      </LinkButton>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {/* Limpar não apaga: o que continua pendente pode ser visto de novo aqui, e segue no painel. */}
          {jaVistos.length > 0 && (
            <button
              type="button"
              onClick={() => setVerVistos((v) => !v)}
              className="inline-flex min-h-11 items-center self-start text-sm font-bold text-primary hover:underline"
            >
              {verVistos ? 'Esconder os já vistos' : `Mostrar ${jaVistos.length === 1 ? 'o já visto' : `os ${jaVistos.length} já vistos`}`}
            </button>
          )}
        </div>
      )}
    </Suspenso>
  )
}
