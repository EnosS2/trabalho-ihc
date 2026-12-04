import { useId } from 'react'
import { Link } from 'react-router'
import { ICONE } from '@/components/icones'
import { AgravoBadge, Badge, GestanteBadge, PrazoBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/Layout'
import { TabPanel, Tabs } from '@/components/ui/Tabs'
import { useNotificacoes } from '@/data/hooks'
import { AGRAVO_NOTIFICACAO_ROTULO, DESTINO_ROTULO } from '@/domain/rotulos'
import { diasEntre, formatarData, hojeISO } from '@/lib/datas'
import { useEstadoNaUrl } from '@/lib/estadoNaUrl'
import { nomeDeExibicao } from '@/domain/rules/pessoa'

export default function NotificacoesPage() {
  const [aba, setAba] = useEstadoNaUrl<'pendente' | 'enviada'>('aba', 'pendente', ['pendente', 'enviada'])
  const todas = useNotificacoes()
  const idBase = useId()
  const lista = (todas.data ?? []).filter((n) => n.notificacao.status === aba)
  const pendentes = (todas.data ?? []).filter((n) => n.notificacao.status === 'pendente')
  const foraDoPrazo = pendentes.filter((n) => n.atrasada).length

  return (
    <>
      <PageHeader
        titulo="Notificações"
      />
      {todas.isLoading && <Carregando />}
      {todas.error && <EstadoErro erro={todas.error} />}
      {todas.data && (
        <>
          <Card>
            <CardBody className="pt-2">
              <Tabs
                rotulo="Situação das notificações"
                idBase={idBase}
                ativa={aba}
                onChange={setAba}
                abas={[
                  { id: 'pendente', rotulo: 'A enviar', contagem: pendentes.length },
                  { id: 'enviada', rotulo: 'Enviadas', contagem: todas.data.length - pendentes.length },
                ]}
              />
              <TabPanel idBase={idBase} id={aba} className="pt-4 focus:outline-none">
                {aba === 'pendente' && foraDoPrazo > 0 && (
                  <p className="mb-3 text-sm font-bold text-danger">{foraDoPrazo === 1 ? '1 notificação fora do prazo de envio.' : `${foraDoPrazo} notificações fora do prazo de envio.`}</p>
                )}
                <DataTable
                  legenda={aba === 'pendente' ? 'Notificações a enviar' : 'Notificações enviadas'}
                  linhas={lista}
                  chave={(n) => n.notificacao.id}
                  destino={(n) => `/seguimento/${n.caso.id}`}
                  vazio={<EstadoVazio icone={ICONE.ok} titulo={aba === 'pendente' ? 'Nenhuma notificação pendente' : 'Nenhuma notificação enviada'} />}
                  principal={(n) => (
                    <Link to={`/seguimento/${n.caso.id}`} className="font-bold text-primary hover:underline">
                      {nomeDeExibicao(n.pessoa)}
                    </Link>
                  )}
                  colunas={[
                    {
                      chave: 'pessoa',
                      cabecalho: 'Pessoa',
                      ocultarMobile: true,
                      celula: (n) => (
                        <Link to={`/seguimento/${n.caso.id}`} className="font-bold text-primary hover:underline">
                          {nomeDeExibicao(n.pessoa)}
                        </Link>
                      ),
                    },
                    {
                      chave: 'agravo',
                      cabecalho: 'Agravo notificado',
                      celula: (n) => (
                        <span className="flex flex-wrap items-center gap-1">
                          <AgravoBadge agravo={n.caso.agravo} />
                          {AGRAVO_NOTIFICACAO_ROTULO[n.notificacao.agravoNotificacao]}
                          {n.caso.gestante && <GestanteBadge />}
                          {/* Quase tudo vai ao Sentinela (nota abaixo da tabela); só a exceção é dita na linha. */}
                          {n.notificacao.destino !== 'sentinela' && <span className="basis-full text-sm text-muted">{DESTINO_ROTULO[n.notificacao.destino]}</span>}
                        </span>
                      ),
                    },
                    {
                      chave: 'prazo',
                      cabecalho: aba === 'pendente' ? 'Prazo' : 'Envio',
                      celula: (n) =>
                        aba === 'pendente' ? (
                          <PrazoBadge prazo={n.notificacao.prazo} diasRestantes={diasEntre(hojeISO(), n.notificacao.prazo)} />
                        ) : (
                          <span className="flex flex-wrap items-center gap-1">
                            {formatarData(n.notificacao.enviadaEm?.slice(0, 10))}
                            {n.atrasada ? <Badge tom="atencao" icone={ICONE.atencao}>fora do prazo</Badge> : <Badge tom="sucesso" icone={ICONE.ok}>no prazo</Badge>}
                          </span>
                        ),
                    },
                    {
                      chave: 'situacao',
                      cabecalho: aba === 'pendente' ? 'Ficha' : 'Protocolo',
                      celula: (n) =>
                        n.notificacao.status === 'enviada' ? (
                          <span className="text-sm text-muted">{n.notificacao.protocolo ?? '—'}</span>
                        ) : (
                          // Só o que decide o envio: pronta ou o que falta. A porcentagem contava campos opcionais e
                          // fazia "75%, pronta" parecer contradição.
                          n.completude.pronta ? (
                            <span className="text-sm font-bold text-success">Pronta</span>
                          ) : (
                            <span className="text-sm font-bold text-danger">Falta: {n.completude.faltandoObrigatorios.map((c) => c.rotulo).join(', ')}</span>
                          )
                        ),
                    },
                  ]}
                />
                <p className="mt-4 text-sm text-muted">
                  Vão para o Sistema Sentinela, exceto gestante com HIV e criança exposta: ficha por e-mail à DVS.
                </p>
              </TabPanel>
            </CardBody>
          </Card>
        </>
      )}
    </>
  )
}
