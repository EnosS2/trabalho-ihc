import { useMemo } from 'react'
import { Link } from 'react-router'
import { useSessaoAtiva } from '@/app/sessao'
import { ICONE } from '@/components/icones'
import { GraficoBarras } from '@/components/graficos/GraficoBarras'
import { Badge } from '@/components/ui/Badge'
import { LinkButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Carregando, EstadoErro } from '@/components/ui/Feedback'
import { Segmented } from '@/components/ui/Form'
import { PageHeader, Resumo, Stat } from '@/components/ui/Layout'
import { useAuditoria, usePainelUbs, useUsuarios } from '@/data/hooks'
import { ehAgenteComunitario } from '@/domain/permissoes'
import type { TipoAlertaEstoque } from '@/domain/rules/estoque'
import BuscaAtivaLista from '@/features/busca-ativa/BuscaAtivaLista'
import { PERFIL_ROTULO } from '@/domain/rotulos'
import type { Perfil } from '@/domain/types'
import { cn } from '@/lib/cn'
import { formatarData, formatarDataHora, formatarDataLonga, hojeISO } from '@/lib/datas'
import { plural } from '@/lib/texto'
import { useEstadoNaUrl } from '@/lib/estadoNaUrl'
import { ListaPendencias } from '@/features/seguimento/componentes'

function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export default function PainelPage() {
  const { usuario } = useSessaoAtiva()
  if (usuario.perfil === 'admin') return <PainelAdmin />
  if (ehAgenteComunitario(usuario)) return <PainelAgenteComunitario />
  if (usuario.perfil === 'gestao') return <PainelGestao />
  return <PainelUbs />
}

// ---------- Agente comunitário: a busca ativa é o painel ----------

function PainelAgenteComunitario() {
  const { usuario, microarea, ubs } = useSessaoAtiva()
  return (
    <>
      <PageHeader
        titulo={`${saudacao()}, ${usuario.nome.split(' ')[0]}`}
        tituloAba="Painel"
        descricao={[microarea?.descricao, ubs?.nome].filter(Boolean).join(', ')}
      />
      <BuscaAtivaLista />
    </>
  )
}

// ---------- Equipe de saúde: o que fazer ----------

function PainelUbs() {
  const { usuario, ubs } = useSessaoAtiva()
  const { data, isLoading, error, refetch } = usePainelUbs()
  const [janela, setJanela] = useEstadoNaUrl<'vencidas' | 'hoje' | 'semana'>('pendencias', 'vencidas', ['vencidas', 'hoje', 'semana'])
  // Alertas de estoque e de notificação ficam no sino da barra superior, uma fonte só.

  // A API já entrega na ordem de urgência (compararUrgencia).
  const listas = useMemo(() => {
    const p = data?.pendencias ?? []
    return {
      vencidas: p.filter((x) => x.vencida),
      hoje: p.filter((x) => x.diasRestantes === 0),
      semana: p.filter((x) => x.diasRestantes > 0 && x.diasRestantes <= 7),
    }
  }, [data])

  return (
    <>
      <PageHeader
        titulo={`${saudacao()}, ${usuario.nome.split(' ')[0]}`}
        tituloAba="Painel"
        descricao={`${ubs?.nome}, ${formatarDataLonga(hojeISO())}.`}
        acoes={
          <LinkButton to="/testagem/nova" icone={ICONE.novaTestagem} tamanho="lg">
            Nova testagem
          </LinkButton>
        }
      />
      {isLoading && <Carregando />}
      {error && <EstadoErro erro={error} tentarNovamente={refetch} />}
      {data && (
        <Card aria-labelledby="t-pend">
          <CardHeader id="t-pend" titulo="Pendências de seguimento" />
          <CardBody>
            <Segmented
              rotulo="Período das pendências"
              valor={janela}
              onChange={setJanela}
              opcoes={[
                { valor: 'vencidas', rotulo: 'Vencidas', contagem: listas.vencidas.length },
                { valor: 'hoje', rotulo: 'Hoje', contagem: listas.hoje.length },
                { valor: 'semana', rotulo: '7 dias', contagem: listas.semana.length },
              ]}
            />
            <div className="mt-2">
              <ListaPendencias
                itens={listas[janela].slice(0, 12)}
                vazio={janela === 'vencidas' ? 'Nenhuma pendência vencida.' : 'Nenhuma pendência neste período.'}
              />
            </div>
            {listas[janela].length > 12 && (
              <Link to="/seguimento" className="mt-2 inline-block text-sm font-bold text-primary hover:underline">
                Ver as {listas[janela].length} pendências no seguimento
              </Link>
            )}
          </CardBody>
        </Card>
      )}
    </>
  )
}

// ---------- Gestão e vigilância: o que é da gestão, e o seguimento em números ----------

/**
 * A gestão não atende: não testa nem conduz caso. O painel mostra o que só ela resolve (notificações a
 * enviar e alertas do estoque) e acompanha o trabalho da equipe em números, sem lista de condutas.
 */
function PainelGestao() {
  const { usuario, ubs } = useSessaoAtiva()
  const { data, isLoading, error, refetch } = usePainelUbs()

  const { notificacoes, vencidas, vencidasGestante, hoje } = useMemo(() => {
    const p = data?.pendencias ?? []
    const doSeguimento = p.filter((x) => x.tipo !== 'notificacao')
    return {
      notificacoes: p.filter((x) => x.tipo === 'notificacao'),
      vencidas: doSeguimento.filter((x) => x.vencida).length,
      vencidasGestante: doSeguimento.filter((x) => x.vencida && x.gestante).length,
      hoje: doSeguimento.filter((x) => x.diasRestantes === 0).length,
    }
  }, [data])

  return (
    <>
      <PageHeader
        titulo={`${saudacao()}, ${usuario.nome.split(' ')[0]}`}
        tituloAba="Painel"
        descricao={`${ubs?.nome}, ${formatarDataLonga(hojeISO())}.`}
        acoes={
          <LinkButton to="/indicadores" icone={ICONE.indicadores} tamanho="lg">
            Indicadores
          </LinkButton>
        }
      />
      {isLoading && <Carregando />}
      {error && <EstadoErro erro={error} tentarNovamente={refetch} />}
      {data && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Card aria-labelledby="t-notif">
              <CardHeader
                id="t-notif"
                titulo="Notificações a enviar"
                acoes={
                  <LinkButton to="/notificacoes" variante="fantasma" tamanho="sm">
                    Ver notificações
                  </LinkButton>
                }
              />
              <CardBody>
                <ListaPendencias itens={notificacoes.slice(0, 8)} vazio="Nenhuma notificação a enviar." />
                {notificacoes.length > 8 && (
                  <Link to="/notificacoes" className="mt-2 inline-block text-sm font-bold text-primary hover:underline">
                    Ver as {notificacoes.length} notificações a enviar
                  </Link>
                )}
              </CardBody>
            </Card>

            <Card aria-labelledby="t-estoque">
              <CardHeader
                id="t-estoque"
                titulo="Estoque de testes"
                acoes={
                  <LinkButton to="/estoque" variante="fantasma" tamanho="sm">
                    Ver estoque
                  </LinkButton>
                }
              />
              <CardBody>
                {data.alertasEstoque.length === 0 ? (
                  <p className="px-1 py-4 text-sm text-muted">Nenhum lote vencido, vencendo ou abaixo do mínimo.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {data.alertasEstoque.map((a) => (
                      <li key={a.id}>
                        <Link
                          to="/estoque"
                          className="flex flex-col gap-2 rounded-md px-2 py-3 hover:bg-surface-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                        >
                          <span className="min-w-0 text-sm">{a.mensagem}</span>
                          <span className="flex shrink-0">
                            <Badge tom={a.severidade === 'alta' ? 'perigo' : 'atencao'}>{ROTULO_ALERTA_ESTOQUE[a.tipo]}</Badge>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card aria-labelledby="t-hoje">
              <CardHeader id="t-hoje" titulo="Na UBS agora" />
              <CardBody className="pb-3">
                <ul className="flex flex-col divide-y divide-border">
                  <LinhaNumero
                    n={data.resumo.casosAtivos}
                    para="/seguimento"
                    texto={`${data.resumo.casosAtivos === 1 ? 'caso' : 'casos'} em seguimento`}
                    detalhe={data.resumo.gestantesEmSeguimento ? `${plural(data.resumo.gestantesEmSeguimento, 'gestante')} entre eles` : undefined}
                  />
                  <LinhaNumero
                    n={vencidas}
                    para="/seguimento"
                    texto={vencidas === 1 ? 'pendência vencida' : 'pendências vencidas'}
                    detalhe={[vencidasGestante ? `${vencidasGestante} de gestante` : '', hoje ? `${plural(hoje, 'vence', 'vencem')} hoje` : '']
                      .filter(Boolean)
                      .join(', ') || 'no seguimento da equipe'}
                    tom={vencidas ? 'text-danger' : undefined}
                  />
                  <LinhaNumero
                    n={data.resumo.buscaAtivaAbertas}
                    para="/busca-ativa"
                    texto={data.resumo.buscaAtivaAbertas === 1 ? 'pessoa a localizar' : 'pessoas a localizar'}
                    detalhe="na busca ativa"
                    tom={data.resumo.buscaAtivaAbertas ? 'text-warning' : undefined}
                  />
                  <LinhaNumero
                    n={data.resumo.testagensHoje}
                    para="/testagens"
                    texto={data.resumo.testagensHoje === 1 ? 'testagem hoje' : 'testagens hoje'}
                    detalhe={`${plural(data.resumo.testagensSemana, 'testagem', 'testagens')} nos últimos 7 dias`}
                  />
                </ul>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="pt-4">
                <GraficoBarras
                  titulo="Testagens por semana"
                  dados={data.serieSemanal.map((s) => ({
                    rotulo: formatarData(s.semana).slice(0, 5),
                    valor: s.testagens,
                    detalhe: `${plural(s.reagentes, 'reagente')}`,
                  }))}
                  altura={200}
                />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}

const ROTULO_ALERTA_ESTOQUE: Record<TipoAlertaEstoque, string> = {
  vencido: 'Vencido',
  vencendo: 'Vencendo',
  estoque_baixo: 'Abaixo do mínimo',
  sem_estoque: 'Sem estoque',
}

/**
 * Número + o que ele conta, lidos como uma frase ("8 pessoas a localizar"). Sem coluna de largura
 * fixa: com 1 ou 3 dígitos, o texto fica sempre colado ao número. A linha inteira leva à tela.
 */
function LinhaNumero({ n, texto, detalhe, para, tom }: { n: number; texto: string; detalhe?: string; para: string; tom?: string }) {
  return (
    <li>
      <Link to={para} className="-mx-2 block rounded-md px-2 py-2.5 hover:bg-surface-2">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className={cn('text-[1.563rem] leading-none font-bold tabular', tom ?? 'text-fg')}>{n}</span>
          <span className="font-bold">{texto}</span>
        </span>
        {detalhe && <span className="mt-1 block text-sm text-muted">{detalhe}</span>}
      </Link>
    </li>
  )
}

// ---------- Admin ----------

function PainelAdmin() {
  const { usuario } = useSessaoAtiva()
  const usuarios = useUsuarios()
  const auditoria = useAuditoria({})
  const porPerfil = (usuarios.data ?? []).reduce<Record<string, number>>((acc, u) => {
    if (u.ativo) acc[u.perfil] = (acc[u.perfil] ?? 0) + 1
    return acc
  }, {})
  return (
    <>
      <PageHeader
        titulo={`${saudacao()}, ${usuario.nome.split(' ')[0]}`}
        tituloAba="Painel"
        acoes={
          <LinkButton to="/configuracoes" icone={ICONE.configuracoes}>
            Configurações
          </LinkButton>
        }
      />
      <Resumo>
        {(Object.keys(PERFIL_ROTULO) as Perfil[]).map((p) => (
          <Stat key={p} rotulo={PERFIL_ROTULO[p]} valor={porPerfil[p] ?? 0} detalhe={(porPerfil[p] ?? 0) === 1 ? 'usuário ativo' : 'usuários ativos'} />
        ))}
      </Resumo>
      <Card className="mt-6" aria-labelledby="t-aud">
        <CardHeader
          id="t-aud"
          titulo="Atividade recente"
          acoes={
            <LinkButton to="/auditoria" variante="fantasma" tamanho="sm">
              Ver auditoria
            </LinkButton>
          }
        />
        <CardBody>
          {auditoria.isLoading ? (
            <Carregando />
          ) : (
            <ul className="divide-y divide-border">
              {auditoria.data?.slice(0, 8).map(({ evento, usuario: autor }) => (
                <li key={evento.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className="font-bold">{autor?.nome ?? 'Sistema'}</span> {evento.descricao.charAt(0).toLowerCase() + evento.descricao.slice(1)}
                  </span>
                  <span className="text-muted tabular">{formatarDataHora(evento.data)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  )
}
