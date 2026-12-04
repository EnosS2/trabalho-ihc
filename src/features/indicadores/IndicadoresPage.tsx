import { Download } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useEstadoNaUrl } from '@/lib/estadoNaUrl'
import { usePode } from '@/app/sessao'
import { GraficoBarras } from '@/components/graficos/GraficoBarras'
import { ICONE } from '@/components/icones'
import { AgravoBadge } from '@/components/ui/Badge'
import { Button, LinkButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/ui/Feedback'
import { Field, Segmented, Select } from '@/components/ui/Form'
import { Medidor, PageHeader, Resumo, Stat } from '@/components/ui/Layout'
import { TabPanel, Tabs } from '@/components/ui/Tabs'
import type { IndicadoresResposta } from '@/data/api'
import { useIndicadores, useReferencias } from '@/data/hooks'
import { PRAZO_VINCULACAO_DIAS, type Estratificacao, type Indicadores, type Proporcao } from '@/domain/rules/indicadores'
import { nomeDeExibicao } from '@/domain/rules/pessoa'
import { SEMANA_FIM_PRIMEIRO_TRIMESTRE, SEMANA_INICIO_TERCEIRO_TRIMESTRE } from '@/domain/rules/prenatal'
import { AGRAVO_ROTULO, AGRAVOS } from '@/domain/rotulos'
import type { Agravo } from '@/domain/types'
import { formatarData, formatarMesCurto, hojeISO, somarDias } from '@/lib/datas'
import { plural } from '@/lib/texto'

const pct = (p: Proporcao) => (p.pct === null ? '—' : `${p.pct.toLocaleString('pt-BR')}%`)
const tomDe = (p: Proporcao) => (p.pct === null ? 'neutro' : p.pct >= 80 ? 'sucesso' : p.pct >= 60 ? 'atencao' : 'perigo')

/** Os blocos seguem quem cobra o indicador: financiamento federal, estadual, vigilância municipal e o cuidado na UBS. */
type Bloco = 'prenatal' | 'piaps' | 'vigilancia' | 'cuidado'
const BLOCOS: { id: Bloco; rotulo: string }[] = [
  { id: 'prenatal', rotulo: 'Pré-natal (C3)' },
  { id: 'piaps', rotulo: 'Sífilis na gestação (PIAPS)' },
  { id: 'vigilancia', rotulo: 'Vigilância (RDQA)' },
  { id: 'cuidado', rotulo: 'Cascata do cuidado' },
]

type Metrica = {
  [K in keyof Indicadores]: Indicadores[K] extends Proporcao ? K : never
}[keyof Indicadores]

/** Indicadores em percentual, por bloco: alimentam a comparação entre UBS e o CSV. */
const METRICAS: Record<Metrica, { rotulo: string; bloco: Bloco }> = {
  preNatalPrimeiroTrimestre: { rotulo: `Testes até a ${SEMANA_FIM_PRIMEIRO_TRIMESTRE}ª semana`, bloco: 'prenatal' },
  preNatalTerceiroTrimestre: { rotulo: `Repetição a partir da ${SEMANA_INICIO_TERCEIRO_TRIMESTRE}ª semana`, bloco: 'prenatal' },
  positividadeSifilisGestante: { rotulo: 'Positividade de sífilis em gestantes', bloco: 'piaps' },
  sifilisGestanteTratadaENotificada: { rotulo: 'Penicilina iniciada e notificação enviada', bloco: 'piaps' },
  sifilisGestanteParceriaTestada: { rotulo: 'Parceria testada', bloco: 'piaps' },
  gestanteSifilisTratadaMesmoDia: { rotulo: 'Tratada no dia do teste', bloco: 'piaps' },
  gestanteSifilisTratamentoCompleto: { rotulo: 'Tratamento completo (3 doses)', bloco: 'piaps' },
  vinculacao30Dias: { rotulo: `HIV e hepatites: vinculação em até ${PRAZO_VINCULACAO_DIAS} dias`, bloco: 'vigilancia' },
  coletaNoPrazo: { rotulo: 'Coleta do confirmatório no prazo', bloco: 'cuidado' },
  tratamentoIniciado: { rotulo: 'Tratamento iniciado', bloco: 'cuidado' },
  notificacoesNoPrazo: { rotulo: 'Notificações enviadas no prazo', bloco: 'cuidado' },
  notificacoesCompletas: { rotulo: 'Notificações 100% completas', bloco: 'cuidado' },
  perdaSeguimento: { rotulo: 'Perda de seguimento', bloco: 'cuidado' },
}
const metricasDo = (bloco: Bloco) => (Object.keys(METRICAS) as Metrica[]).filter((m) => METRICAS[m].bloco === bloco && m !== 'perdaSeguimento')

/** Lista de medidores com uma dica curta embaixo de cada um. */
function Medidores({ linhas }: { linhas: { rotulo: string; p: Proporcao; dica: string }[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {linhas.map((l) => (
        <li key={l.rotulo}>
          <Medidor
            rotulo={l.rotulo}
            valor={l.p.pct ?? 0}
            texto={l.p.pct === null ? 'sem casos' : `${pct(l.p)} (${l.p.num} de ${l.p.den})`}
            tom={tomDe(l.p)}
          />
          <p className="mt-0.5 text-xs text-muted">{l.dica}</p>
        </li>
      ))}
    </ul>
  )
}

/** Quem cobra o indicador, numa linha só. */
function Fonte({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>
}

// ---------- Bloco 1: pré-natal (C3, financiamento federal) ----------

function BlocoPreNatal({ data }: { data: IndicadoresResposta }) {
  const i = data.geral
  const podeTestar = usePode('testagem.registrar')
  const lista = data.gestantesATestar
  return (
    <div className="flex flex-col gap-6">
      <Fonte>
        Indicador C3 do cofinanciamento federal da APS. Gestantes em pré-natal hoje ({formatarData(hojeISO())}): o período não se aplica.
      </Fonte>
      <Card aria-labelledby="t-c3">
        <CardHeader id="t-c3" titulo={`${plural(i.gestantesEmPreNatal, 'gestante')} em pré-natal`} descricao="Meta de referência: 80%." />
        <CardBody>
          <Medidores
            linhas={[
              {
                rotulo: METRICAS.preNatalPrimeiroTrimestre.rotulo,
                p: i.preNatalPrimeiroTrimestre,
                dica: `Sífilis, HIV e hepatites B e C. Conta quem já passou da ${SEMANA_FIM_PRIMEIRO_TRIMESTRE}ª semana ou já fez os 4.`,
              },
              {
                rotulo: METRICAS.preNatalTerceiroTrimestre.rotulo,
                p: i.preNatalTerceiroTrimestre,
                dica: `Sífilis e HIV de novo, nas gestantes com ${SEMANA_INICIO_TERCEIRO_TRIMESTRE} semanas ou mais.`,
              },
            ]}
          />
          {!lista && i.gestantesATestar > 0 && (
            <p className="mt-4 border-t border-border pt-3 text-sm">
              <strong>{plural(i.gestantesATestar, 'gestante')}</strong> numa janela de teste sem o teste feito.
            </p>
          )}
        </CardBody>
      </Card>

      {lista && (
        <Card aria-labelledby="t-a-testar">
          <CardHeader
            id="t-a-testar"
            titulo="Gestantes a testar"
            descricao={`${lista.ubs.nome}: na janela do 1º ou do 3º trimestre, sem o teste. Quem fecha a janela antes vem primeiro.`}
          />
          <CardBody>
            <DataTable
              legenda="Gestantes a testar"
              linhas={lista.lista}
              chave={(g) => g.pessoa.id}
              destino={(g) => `/pessoas/${g.pessoa.id}`}
              vazio={<EstadoVazio icone={ICONE.ok} titulo="Nenhuma gestante a testar" />}
              principal={(g) => (
                <Link to={`/pessoas/${g.pessoa.id}`} className="font-bold text-primary hover:underline">
                  {nomeDeExibicao(g.pessoa)}
                </Link>
              )}
              colunas={[
                {
                  chave: 'nome',
                  cabecalho: 'Gestante',
                  ocultarMobile: true,
                  celula: (g) => (
                    <Link to={`/pessoas/${g.pessoa.id}`} className="font-bold text-primary hover:underline">
                      {nomeDeExibicao(g.pessoa)}
                    </Link>
                  ),
                },
                { chave: 'ig', cabecalho: 'Idade gestacional', celula: (g) => plural(g.semanas, 'semana') },
                {
                  chave: 'janela',
                  cabecalho: 'Janela',
                  celula: (g) =>
                    g.janela === 'primeiro'
                      ? `1º trimestre: ${plural(SEMANA_FIM_PRIMEIRO_TRIMESTRE - g.semanas, 'semana')} para fechar`
                      : '3º trimestre',
                },
                {
                  chave: 'falta',
                  cabecalho: 'Falta',
                  celula: (g) => (
                    <span className="flex flex-wrap gap-1">
                      {g.faltam.map((a) => <AgravoBadge key={a} agravo={a} />)}
                    </span>
                  ),
                },
                ...(podeTestar
                  ? [
                      {
                        chave: 'acao',
                        cabecalho: <span className="sr-only">Ação</span>,
                        celula: (g: (typeof lista.lista)[number]) => (
                          <LinkButton to={`/testagem/nova?pessoa=${g.pessoa.id}`} variante="secundario" tamanho="sm" icone={ICONE.novaTestagem}>
                            Testar
                          </LinkButton>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </CardBody>
        </Card>
      )}
    </div>
  )
}

// ---------- Bloco 2: sífilis na gestação (PIAPS, financiamento estadual) ----------

function BlocoPiaps({ i }: { i: Indicadores }) {
  return (
    <div className="flex flex-col gap-6">
      <Fonte>Indicador 4 do PIAPS (repasse estadual): o teste reagente na gestante abre a linha de cuidado da sífilis.</Fonte>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <CardBody className="pt-5">
            <p className="font-bold">{METRICAS.positividadeSifilisGestante.rotulo}</p>
            <p className="mt-1 text-3xl font-bold">{pct(i.positividadeSifilisGestante)}</p>
            <p className="text-sm text-muted">
              {plural(i.positividadeSifilisGestante.num, 'reagente')} em {plural(i.positividadeSifilisGestante.den, 'teste')} de gestante
            </p>
          </CardBody>
        </Card>
        <Card aria-labelledby="t-piaps">
          <CardHeader id="t-piaps" titulo="Gestantes com sífilis" descricao="Meta de referência: 80%." />
          <CardBody>
            <Medidores
              linhas={[
                { rotulo: METRICAS.sifilisGestanteTratadaENotificada.rotulo, p: i.sifilisGestanteTratadaENotificada, dica: 'Penicilina benzatina registrada e ficha enviada ao Sentinela/SINAN.' },
                { rotulo: METRICAS.sifilisGestanteParceriaTestada.rotulo, p: i.sifilisGestanteParceriaTestada, dica: 'Evita a reinfecção e a sífilis congênita.' },
                { rotulo: METRICAS.gestanteSifilisTratadaMesmoDia.rotulo, p: i.gestanteSifilisTratadaMesmoDia, dica: 'Nota Técnica CAIST/SMS: tratar no dia do teste.' },
                { rotulo: METRICAS.gestanteSifilisTratamentoCompleto.rotulo, p: i.gestanteSifilisTratamentoCompleto, dica: 'Tratamento adequado para prevenir a sífilis congênita.' },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

// ---------- Bloco 3: vigilância (metas municipais, RDQA) ----------

const ESTRATIFICACOES: { valor: Estratificacao; rotulo: string }[] = [
  { valor: 'racaCor', rotulo: 'Raça/cor' },
  { valor: 'faixaEtaria', rotulo: 'Faixa etária' },
  { valor: 'sexo', rotulo: 'Sexo' },
  { valor: 'situacaoDeRua', rotulo: 'Situação de rua' },
]

function BlocoVigilancia({ data, rede }: { data: IndicadoresResposta; rede: boolean }) {
  const i = data.geral
  const [estrato, setEstrato] = useEstadoNaUrl<Estratificacao>('estrato', 'racaCor', ESTRATIFICACOES.map((e) => e.valor))
  const aplicados = (x: Indicadores, a: Agravo) => x.porAgravo.find((p) => p.agravo === a)!.testesAplicados
  const total = (x: Indicadores) => x.porAgravo.reduce((s, p) => s + p.testesAplicados, 0)
  const producao = [...data.porUbs].sort((a, b) => total(b.indicadores) - total(a.indicadores))
  const grupos = i.equidade[estrato]
  return (
    <div className="flex flex-col gap-6">
      <Fonte>Metas municipais e relatório quadrimestral da SMS (RDQA): produção, vinculação ao cuidado e equidade.</Fonte>
      <section aria-labelledby="t-posit">
        <h2 id="t-posit" className="mb-3 text-lg font-bold">Testes aplicados e positividade</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {i.porAgravo.map((a) => (
            <li key={a.agravo} className="rounded-xl border border-border bg-surface p-4 shadow-card">
              <p className="flex items-center gap-2 font-bold"><AgravoBadge agravo={a.agravo} /> {AGRAVO_ROTULO[a.agravo]}</p>
              <p className="mt-1 text-3xl font-bold tabular">{a.testesAplicados.toLocaleString('pt-BR')}</p>
              <p className="text-sm text-muted">testes aplicados</p>
              <p className="mt-2 text-sm">
                <strong>{pct(a.positividade)}</strong> reagentes <span className="text-muted">({a.reagentes} de {a.testados})</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      {producao.length > 1 && (
        <Card aria-labelledby="t-producao">
          <CardHeader id="t-producao" titulo="Testes aplicados por UBS" />
          <CardBody>
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <caption className="sr-only">Testes aplicados por UBS e agravo</caption>
                <thead>
                  <tr className="border-b border-border text-left text-muted">
                    <th scope="col" className="py-2 pr-2 font-bold">UBS</th>
                    {rede && <th scope="col" className="px-2 py-2 font-bold">Coordenadoria</th>}
                    {AGRAVOS.map((a) => <th key={a} scope="col" className="px-2 py-2 text-right font-bold">{AGRAVO_ROTULO[a]}</th>)}
                    <th scope="col" className="px-2 py-2 text-right font-bold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {producao.map(({ ubs, territorio, indicadores: x }) => (
                    <tr key={ubs.id} className="border-b border-border last:border-0">
                      <th scope="row" className="py-2 pr-2 text-left font-bold">{ubs.nome}</th>
                      {rede && <td className="px-2 py-2">{territorio.nome}</td>}
                      {AGRAVOS.map((a) => <td key={a} className="px-2 py-2 text-right tabular">{aplicados(x, a)}</td>)}
                      <td className="px-2 py-2 text-right font-bold tabular">{total(x)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card aria-labelledby="t-vinculo">
          <CardHeader id="t-vinculo" titulo={`Vinculação ao cuidado em até ${PRAZO_VINCULACAO_DIAS} dias`} descricao="Teste reagente fora da gestação. Meta de referência: 80%." />
          <CardBody>
            <Medidores
              linhas={i.porAgravo
                .filter((a) => a.vinculacao30Dias)
                .map((a) => ({
                  rotulo: AGRAVO_ROTULO[a.agravo],
                  p: a.vinculacao30Dias!,
                  dica: a.agravo === 'hiv' ? 'Início da TARV ou encaminhamento ao SAE.' : 'Início do acompanhamento ou encaminhamento ao serviço especializado.',
                }))}
            />
          </CardBody>
        </Card>
        <Card aria-labelledby="t-equidade">
          <CardHeader
            id="t-equidade"
            titulo="Equidade e acesso"
            acoes={<Segmented rotulo="Estratificar por" valor={estrato} onChange={setEstrato} opcoes={ESTRATIFICACOES} />}
          />
          <CardBody>
            <table className="w-full text-sm">
              <caption className="sr-only">Testagens por {ESTRATIFICACOES.find((e) => e.valor === estrato)!.rotulo.toLowerCase()}</caption>
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th scope="col" className="py-2 pr-2 font-bold">{ESTRATIFICACOES.find((e) => e.valor === estrato)!.rotulo}</th>
                  <th scope="col" className="px-2 py-2 text-right font-bold">Testagens</th>
                  <th scope="col" className="px-2 py-2 text-right font-bold">% do total</th>
                  <th scope="col" className="px-2 py-2 text-right font-bold">Com reagente</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((g) => (
                  <tr key={g.chave} className="border-b border-border last:border-0">
                    <th scope="row" className="py-2 pr-2 text-left font-bold">{g.rotulo}</th>
                    <td className="px-2 py-2 text-right tabular">{g.testagens}</td>
                    <td className="px-2 py-2 text-right tabular">{i.testagens ? `${Math.round((g.testagens / i.testagens) * 100)}%` : '—'}</td>
                    <td className="px-2 py-2 text-right tabular">{pct(g.positividade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardBody className="grid gap-8 pt-5 lg:grid-cols-2">
          <GraficoBarras
            titulo="Testagens por mês"
            dados={i.serieMensal.map((m) => ({ rotulo: formatarMesCurto(m.mes), valor: m.testagens }))}
            altura={200}
          />
          <GraficoBarras
            titulo="Testagens com algum resultado reagente, por mês"
            dados={i.serieMensal.map((m) => ({ rotulo: formatarMesCurto(m.mes), valor: m.reagentes }))}
            altura={200}
            cor="var(--danger)"
          />
        </CardBody>
      </Card>
    </div>
  )
}

// ---------- Bloco 4: cascata do cuidado na UBS ----------

function BlocoCuidado({ i }: { i: Indicadores }) {
  return (
    <Card aria-labelledby="t-cascata">
      <CardHeader id="t-cascata" titulo="Cascata do cuidado" descricao="Do teste reagente à notificação. Meta de referência: 80%." />
      <CardBody>
        <Medidores
          linhas={[
            { rotulo: METRICAS.coletaNoPrazo.rotulo, p: i.coletaNoPrazo, dica: 'Casos que coletaram o exame confirmatório em até 7 dias.' },
            { rotulo: METRICAS.tratamentoIniciado.rotulo, p: i.tratamentoIniciado, dica: 'Entre casos confirmados e gestantes com sífilis.' },
            { rotulo: METRICAS.notificacoesNoPrazo.rotulo, p: i.notificacoesNoPrazo, dica: 'Enviadas em até 7 dias do momento em que o caso se tornou notificável.' },
            { rotulo: METRICAS.notificacoesCompletas.rotulo, p: i.notificacoesCompletas, dica: 'Sem campos ignorados ou em branco.' },
          ]}
        />
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-border pt-3 text-sm">
          <span>
            {i.medianaDiasConfirmacao === null ? (
              'Ainda sem resultado confirmatório no período'
            ) : (
              <>
                Mediana até o resultado confirmatório: <strong>{plural(i.medianaDiasConfirmacao, 'dia')}</strong>
              </>
            )}
          </span>
          <span>
            {i.perdaSeguimento.pct === null ? (
              'Nenhum caso encerrado no período'
            ) : (
              <>
                Perda de seguimento: <strong>{pct(i.perdaSeguimento)}</strong> dos casos encerrados
              </>
            )}
          </span>
        </p>
      </CardBody>
    </Card>
  )
}

// ---------- Comparação (vale para o bloco aberto) ----------

/** Colunas da tabela por coordenadoria, conforme o bloco aberto. */
const COLUNAS_TERRITORIO: Record<Bloco, { cabecalho: string; valor: (i: Indicadores) => string | number }[]> = {
  prenatal: [
    { cabecalho: 'Gestantes em pré-natal', valor: (i) => i.gestantesEmPreNatal },
    { cabecalho: `Testes até a ${SEMANA_FIM_PRIMEIRO_TRIMESTRE}ª semana`, valor: (i) => pct(i.preNatalPrimeiroTrimestre) },
    { cabecalho: `Repetição a partir da ${SEMANA_INICIO_TERCEIRO_TRIMESTRE}ª`, valor: (i) => pct(i.preNatalTerceiroTrimestre) },
    { cabecalho: 'A testar', valor: (i) => i.gestantesATestar },
  ],
  piaps: [
    { cabecalho: 'Positividade em gestantes', valor: (i) => pct(i.positividadeSifilisGestante) },
    { cabecalho: 'Penicilina e notificação', valor: (i) => pct(i.sifilisGestanteTratadaENotificada) },
    { cabecalho: 'Parceria testada', valor: (i) => pct(i.sifilisGestanteParceriaTestada) },
    { cabecalho: '3 doses', valor: (i) => pct(i.gestanteSifilisTratamentoCompleto) },
  ],
  vigilancia: [
    { cabecalho: 'Testes aplicados', valor: (i) => i.porAgravo.reduce((s, p) => s + p.testesAplicados, 0) },
    { cabecalho: 'Positividade sífilis', valor: (i) => pct(i.porAgravo.find((a) => a.agravo === 'sifilis')!.positividade) },
    { cabecalho: `Vinculação em ${PRAZO_VINCULACAO_DIAS} dias`, valor: (i) => pct(i.vinculacao30Dias) },
  ],
  cuidado: [
    { cabecalho: 'Coleta no prazo', valor: (i) => pct(i.coletaNoPrazo) },
    { cabecalho: 'Tratamento iniciado', valor: (i) => pct(i.tratamentoIniciado) },
    { cabecalho: 'Notificação no prazo', valor: (i) => pct(i.notificacoesNoPrazo) },
  ],
}

function Comparacao({ data, bloco, rede }: { data: IndicadoresResposta; bloco: Bloco; rede: boolean }) {
  const opcoes = metricasDo(bloco)
  const [escolhida, setMetrica] = useEstadoNaUrl<Metrica | ''>('metrica', '', ['', ...(Object.keys(METRICAS) as Metrica[])])
  // A métrica da URL só vale se for do bloco aberto; senão, a primeira do bloco (sem precisar de dois setters).
  const metrica = escolhida && opcoes.includes(escolhida) ? escolhida : opcoes[0]
  const comparacao = [...data.porUbs]
    .map((u) => ({ rotulo: u.ubs.nome.replace('UBS ', ''), p: u.indicadores[metrica] }))
    .sort((a, b) => (b.p.pct ?? -1) - (a.p.pct ?? -1))
    .map((x) => ({ rotulo: x.rotulo, valor: x.p.pct, detalhe: `${x.p.num} de ${x.p.den}` }))
  const geral = data.geral[metrica].pct
  const colunas = COLUNAS_TERRITORIO[bloco]
  return (
    <>
      {data.porUbs.length > 1 && (
        <Card aria-labelledby="t-comp">
          <CardHeader
            id="t-comp"
            titulo="Comparação entre UBS"
            descricao="A linha vertical marca o valor da seleção inteira."
            acoes={
              opcoes.length > 1 && (
                <Field label="Indicador" className="w-full sm:w-80">
                  <Select value={metrica} onChange={(e) => setMetrica(e.target.value as Metrica)}>
                    {opcoes.map((m) => <option key={m} value={m}>{METRICAS[m].rotulo}</option>)}
                  </Select>
                </Field>
              )
            }
          />
          <CardBody>
            <GraficoBarras
              titulo={`${METRICAS[metrica].rotulo} (%), por UBS`}
              horizontal
              dominioMax={100}
              formatar={(v) => `${v}%`}
              dados={comparacao}
              referencia={geral !== null ? { valor: geral, rotulo: `Geral ${geral}%` } : undefined}
            />
          </CardBody>
        </Card>
      )}

      {rede && data.porTerritorio.length > 1 && (
        <Card aria-labelledby="t-terr">
          <CardHeader id="t-terr" titulo="Por coordenadoria de saúde" />
          <CardBody>
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <caption className="sr-only">Indicadores por coordenadoria</caption>
                <thead>
                  <tr className="border-b border-border text-left text-muted">
                    <th scope="col" className="py-2 pr-2 font-bold">Coordenadoria</th>
                    {colunas.map((c) => <th key={c.cabecalho} scope="col" className="px-2 py-2 text-right font-bold">{c.cabecalho}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.porTerritorio.map(({ territorio, indicadores: i }) => (
                    <tr key={territorio.id} className="border-b border-border last:border-0">
                      <th scope="row" className="py-2 pr-2 text-left font-bold">{territorio.nome}</th>
                      {colunas.map((c) => <td key={c.cabecalho} className="px-2 py-2 text-right tabular">{c.valor(i)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}
    </>
  )
}

export default function IndicadoresPage() {
  const rede = usePode('indicadores.rede')
  const refs = useReferencias()
  const idBase = useId()
  const [bloco, setBloco] = useEstadoNaUrl<Bloco>('bloco', 'prenatal', BLOCOS.map((b) => b.id))
  const [dias, setDias] = useEstadoNaUrl<'30' | '90' | '180'>('dias', '90', ['30', '90', '180'])
  const [territorioId, setTerritorioId] = useEstadoNaUrl('coordenadoria', '')
  const [ubsEscolhida, setUbsId] = useEstadoNaUrl('ubs', '')
  const hoje = hojeISO()
  const ubsDoTerritorio = refs.data?.ubs.filter((u) => !territorioId || u.territorioId === territorioId) ?? []
  // Trocar a coordenadoria invalida uma UBS de outra coordenadoria (sem precisar de dois setters na URL).
  const ubsId = ubsDoTerritorio.some((u) => u.id === ubsEscolhida) ? ubsEscolhida : ''
  const { data, isLoading, error, isFetching } = useIndicadores({
    inicio: somarDias(hoje, -Number(dias)),
    fim: hoje,
    territorioId: territorioId || undefined,
    ubsId: ubsId || undefined,
  })

  const exportar = () => {
    if (!data) return
    const metricas = Object.keys(METRICAS) as Metrica[]
    const cab = ['Coordenadoria', 'UBS', 'Testagens', 'Testes aplicados', 'Gestantes em pré-natal', 'Gestantes a testar', ...metricas.map((m) => `${METRICAS[m].rotulo} (%)`), 'Positividade sífilis (%)']
    const linhas = data.porUbs.map((u) => [
      u.territorio.nome,
      u.ubs.nome,
      u.indicadores.testagens,
      u.indicadores.porAgravo.reduce((s, p) => s + p.testesAplicados, 0),
      u.indicadores.gestantesEmPreNatal,
      u.indicadores.gestantesATestar,
      ...metricas.map((m) => u.indicadores[m].pct ?? ''),
      u.indicadores.porAgravo.find((a) => a.agravo === 'sifilis')?.positividade.pct ?? '',
    ])
    const csv = [cab, ...linhas].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `indicadores-${dias}dias-${hoje}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PageHeader
        titulo="Indicadores"
        descricao={rede ? 'Dados agregados, sem identificação (exceto as gestantes a testar da sua UBS).' : undefined}
        acoes={rede && <Button variante="secundario" icone={Download} onClick={exportar} disabled={!data}>Exportar CSV</Button>}
      />
      <Card className="mb-6">
        <CardBody className="flex flex-wrap items-end gap-4 pt-5">
          <div>
            <p className="mb-1 text-sm font-bold" aria-hidden>Período</p>
            <Segmented
              rotulo="Período"
              valor={dias}
              onChange={setDias}
              opcoes={[
                { valor: '30', rotulo: '30 dias' },
                { valor: '90', rotulo: '90 dias' },
                { valor: '180', rotulo: '6 meses' },
              ]}
            />
          </div>
          {rede && (
            <>
              <Field label="Coordenadoria" className="w-56">
                <Select value={territorioId} onChange={(e) => setTerritorioId(e.target.value)}>
                  <option value="">Todas</option>
                  {refs.data?.territorios.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </Select>
              </Field>
              <Field label="UBS" className="w-64">
                <Select value={ubsId} onChange={(e) => setUbsId(e.target.value)}>
                  <option value="">Todas</option>
                  {ubsDoTerritorio.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </Select>
              </Field>
            </>
          )}
          <p className="text-sm text-muted" aria-live="polite">{isFetching ? 'Atualizando…' : ''}</p>
        </CardBody>
      </Card>

      {isLoading && <Carregando />}
      {error && <EstadoErro erro={error} />}
      {data && (
        <div className="flex flex-col gap-6">
          <Resumo>
            <Stat rotulo="Testagens" valor={data.geral.testagens.toLocaleString('pt-BR')} />
            <Stat rotulo="Pessoas testadas" valor={data.geral.pessoasTestadas.toLocaleString('pt-BR')} />
            <Stat rotulo="Gestantes testadas" valor={data.geral.gestantesTestadas.toLocaleString('pt-BR')} tom="acento" />
            <Stat rotulo="Casos abertos" valor={data.geral.casosAbertos} tom="primario" />
          </Resumo>

          <div>
            <Tabs
              rotulo="Bloco de indicadores"
              idBase={idBase}
              ativa={bloco}
              onChange={setBloco}
              abas={BLOCOS.map((b) => ({ id: b.id, rotulo: b.rotulo, contagem: b.id === 'prenatal' && data.geral.gestantesATestar > 0 ? data.geral.gestantesATestar : undefined }))}
            />
            <TabPanel idBase={idBase} id={bloco} className="flex flex-col gap-6 pt-5 focus:outline-none">
              {bloco === 'prenatal' && <BlocoPreNatal data={data} />}
              {bloco === 'piaps' && <BlocoPiaps i={data.geral} />}
              {bloco === 'vigilancia' && <BlocoVigilancia data={data} rede={rede} />}
              {bloco === 'cuidado' && <BlocoCuidado i={data.geral} />}
              <Comparacao data={data} bloco={bloco} rede={rede} />
            </TabPanel>
          </div>
        </div>
      )}
    </>
  )
}
