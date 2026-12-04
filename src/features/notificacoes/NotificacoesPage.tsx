import { useId } from 'react'
import { Link } from 'react-router'
import { ICONE } from '@/components/icones'
import { AgravoBadge, Badge, GestanteBadge, PrazoBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { Aviso, Carregando, EstadoErro, EstadoVazio } from '@/components/ui/Feedback'
import { PageHeader, Resumo, Stat } from '@/components/ui/Layout'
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
  const media = todas.data?.length ? Math.round(todas.data.reduce((s, n) => s + n.completude.percentual, 0) / todas.data.length) : 0

  return (
    <>
      <PageHeader
        titulo="Notificações"
      />
      <Aviso tom="info" className="mb-6" titulo="Para onde vai cada notificação (Porto Alegre)">
        Sífilis adquirida, sífilis em gestante, HIV e hepatites: <strong>Sistema Sentinela</strong>. Gestante HIV + criança
        exposta: <strong>ficha editável por e-mail à DVS</strong>.
      </Aviso>
      {todas.isLoading && <Carregando />}
      {todas.error && <EstadoErro erro={todas.error} />}
      {todas.data && (
        <>
          <Resumo className="mb-6">
            <Stat rotulo="Pendentes" valor={pendentes.length} detalhe="aguardando envio" tom={pendentes.length ? 'atencao' : 'sucesso'} />
            <Stat rotulo="Fora do prazo" valor={pendentes.filter((n) => n.atrasada).length} detalhe="passaram do prazo de envio" tom={pendentes.some((n) => n.atrasada) ? 'perigo' : 'sucesso'} />
            <Stat rotulo="Prontas para enviar" valor={pendentes.filter((n) => n.completude.pronta).length} detalhe="campos obrigatórios completos" tom="primario" />
            <Stat rotulo="Completude média" valor={`${media}%`} detalhe="de todas as fichas" />
          </Resumo>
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
                          {/* Quase tudo vai ao Sentinela (aviso acima); só a exceção é dita na linha. */}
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
                          // Um texto só: o percentual e o que falta (ou "pronta"). Sem barra, para a cor não contradizer o número.
                          <span className="text-sm">
                            <span className="tabular">{n.completude.percentual}%</span>
                            {n.completude.pronta ? (
                              <span className="font-bold text-success">, pronta para enviar</span>
                            ) : (
                              <span className="font-bold text-danger">. Falta: {n.completude.faltandoObrigatorios.map((c) => c.rotulo).join(', ')}</span>
                            )}
                          </span>
                        ),
                    },
                  ]}
                />
              </TabPanel>
            </CardBody>
          </Card>
        </>
      )}
    </>
  )
}
