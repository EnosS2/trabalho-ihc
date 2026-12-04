import { diasEntre, idade, mesDe } from '@/lib/datas'
import { AGRAVOS, RACA_ROTULO, SEXO_ROTULO, TIPO_TESTE_AGRAVO } from '../rotulos'
import type { Agravo, Caso, ISODate, Notificacao, Pessoa, RacaCor, Sexo, Testagem } from '../types'
import { calcularCompletude } from './notificacao'
import { SEMANA_FIM_PRIMEIRO_TRIMESTRE, SEMANA_INICIO_TERCEIRO_TRIMESTRE, situacaoPreNatal, type SituacaoPreNatal } from './prenatal'
import { tratamentoConcluido, tratamentoIniciado } from './seguimento'

export interface Proporcao {
  num: number
  den: number
  /** 0–100, ou null quando não há denominador. */
  pct: number | null
}

function prop(num: number, den: number): Proporcao {
  return { num, den, pct: den > 0 ? Math.round((num / den) * 1000) / 10 : null }
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null
  const v = [...valores].sort((a, b) => a - b)
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

export interface IndicadorAgravo {
  agravo: Agravo
  /** Kits usados (cada TR aplicado, inclusive repetições por inválido): a produção. */
  testesAplicados: number
  testados: number
  reagentes: number
  positividade: Proporcao
  /** HIV e hepatites, fora da gestação: vinculação ao cuidado em até 30 dias do teste reagente. */
  vinculacao30Dias?: Proporcao
}

/** Prazo para a pessoa com HIV ou hepatite reagente começar o acompanhamento (meta municipal). */
export const PRAZO_VINCULACAO_DIAS = 30

/** Grupo de uma estratificação de equidade (raça/cor, faixa etária, sexo, situação de rua). */
export interface Estrato {
  chave: string
  rotulo: string
  testagens: number
  /** Testagens com algum resultado reagente. */
  reagentes: number
  positividade: Proporcao
}

export type Estratificacao = 'racaCor' | 'faixaEtaria' | 'sexo' | 'situacaoDeRua'

export const FAIXAS_ETARIAS: { chave: string; rotulo: string; ate: number }[] = [
  { chave: 'ate19', rotulo: 'Até 19 anos', ate: 19 },
  { chave: '20a29', rotulo: '20 a 29 anos', ate: 29 },
  { chave: '30a39', rotulo: '30 a 39 anos', ate: 39 },
  { chave: '40a59', rotulo: '40 a 59 anos', ate: 59 },
  { chave: '60mais', rotulo: '60 anos ou mais', ate: Infinity },
]

export interface Indicadores {
  testagens: number
  pessoasTestadas: number
  gestantesTestadas: number
  porAgravo: IndicadorAgravo[]
  casosAbertos: number
  coletaNoPrazo: Proporcao
  medianaDiasConfirmacao: number | null
  tratamentoIniciado: Proporcao
  gestanteSifilisTratadaMesmoDia: Proporcao
  gestanteSifilisTratamentoCompleto: Proporcao
  notificacoesNoPrazo: Proporcao
  notificacoesCompletas: Proporcao
  perdaSeguimento: Proporcao
  serieMensal: { mes: string; testagens: number; reagentes: number }[]

  // Bloco federal: Indicador C3 (gestante). Situação de hoje, não depende do período.
  gestantesEmPreNatal: number
  /** Sífilis, HIV e hepatites B e C até a 13ª semana, entre as gestantes que já passaram dela (ou já fizeram). */
  preNatalPrimeiroTrimestre: Proporcao
  /** Sífilis e HIV a partir da 28ª semana, entre as gestantes com 28 semanas ou mais. */
  preNatalTerceiroTrimestre: Proporcao
  /** Gestantes numa janela aberta (1º ou 3º trimestre) em que ainda falta teste. */
  gestantesATestar: number

  // Bloco estadual: PIAPS, sífilis na gestação.
  positividadeSifilisGestante: Proporcao
  /** Penicilina iniciada e notificação enviada. */
  sifilisGestanteTratadaENotificada: Proporcao
  sifilisGestanteParceriaTestada: Proporcao

  // Bloco municipal: vigilância.
  /** HIV e hepatites B e C fora da gestação, juntos. Por agravo em `porAgravo`. */
  vinculacao30Dias: Proporcao
  equidade: Record<Estratificacao, Estrato[]>
}

export interface EntradaIndicadores {
  testagens: Testagem[]
  casos: Caso[]
  notificacoes: Notificacao[]
  pessoas: Map<string, Pessoa>
  inicio: ISODate
  fim: ISODate
  hoje: ISODate
  prazoColetaDias: number
  /** UBS da seleção: as gestantes em pré-natal são as cadastradas nelas. */
  ubsIds: Set<string>
}

/** Gestantes em pré-natal nas UBS, com a situação dos testes do 1º e do 3º trimestre. */
export function gestantesEmPreNatal(pessoas: Iterable<Pessoa>, testagens: Testagem[], ubsIds: Set<string>, hoje: ISODate): SituacaoPreNatal[] {
  const porPessoa = new Map<string, Testagem[]>()
  for (const t of testagens) porPessoa.set(t.pessoaId, [...(porPessoa.get(t.pessoaId) ?? []), t])
  const lista: SituacaoPreNatal[] = []
  for (const p of pessoas) {
    if (!p.gestante || !ubsIds.has(p.ubsId)) continue
    const s = situacaoPreNatal(p, porPessoa.get(p.id) ?? [], hoje)
    if (s) lista.push(s)
  }
  return lista
}

function estratificar(testagens: Testagem[], grupo: (t: Testagem) => { chave: string; rotulo: string }, ordem: string[]): Estrato[] {
  const grupos = new Map<string, Estrato>()
  for (const t of testagens) {
    const { chave, rotulo } = grupo(t)
    const g = grupos.get(chave) ?? { chave, rotulo, testagens: 0, reagentes: 0, positividade: prop(0, 0) }
    g.testagens += 1
    if (t.interpretacoes.some((i) => i.conclusao === 'reagente')) g.reagentes += 1
    grupos.set(chave, g)
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, positividade: prop(g.reagentes, g.testagens) }))
    .sort((a, b) => ordem.indexOf(a.chave) - ordem.indexOf(b.chave))
}

export function calcularIndicadores(e: EntradaIndicadores): Indicadores {
  const noPeriodo = (d: ISODate) => d.slice(0, 10) >= e.inicio && d.slice(0, 10) <= e.fim
  const testagens = e.testagens.filter((t) => noPeriodo(t.data))
  const casos = e.casos.filter((c) => noPeriodo(c.abertoEm))
  const casoPorId = new Map(e.casos.map((c) => [c.id, c]))

  // Vinculação ao cuidado fora da gestação (HIV e hepatites): o caso começou acompanhamento ou foi
  // encaminhado em até 30 dias. Avaliáveis: já vinculados ou com o prazo vencido.
  const dataVinculacao = (c: Caso) => c.tratamento?.iniciadoEm ?? (c.desfecho?.tipo === 'vinculado_servico' ? c.desfecho.data : undefined)
  const vinculaveis = casos.filter(
    (c) => c.agravo !== 'sifilis' && !c.gestante && c.confirmatorio.resultado !== 'descartado' && c.desfecho?.tipo !== 'descartado',
  )
  const vinculacao = (lista: Caso[]) => {
    const avaliaveis = lista.filter((c) => dataVinculacao(c) || diasEntre(c.abertoEm, e.hoje) > PRAZO_VINCULACAO_DIAS)
    return prop(
      avaliaveis.filter((c) => dataVinculacao(c) && diasEntre(c.abertoEm, dataVinculacao(c)!) <= PRAZO_VINCULACAO_DIAS).length,
      avaliaveis.length,
    )
  }

  const porAgravo: IndicadorAgravo[] = AGRAVOS.map((agravo) => {
    const conclusivas = testagens
      .flatMap((t) => t.interpretacoes)
      .filter((i) => i.agravo === agravo && ['reagente', 'nao_reagente', 'discordante'].includes(i.conclusao))
    const reagentes = conclusivas.filter((i) => i.conclusao === 'reagente').length
    return {
      agravo,
      testesAplicados: testagens.flatMap((t) => t.testes).filter((x) => TIPO_TESTE_AGRAVO[x.tipo] === agravo).length,
      testados: conclusivas.length,
      reagentes,
      positividade: prop(reagentes, conclusivas.length),
      vinculacao30Dias: agravo === 'sifilis' ? undefined : vinculacao(vinculaveis.filter((c) => c.agravo === agravo)),
    }
  })

  // Coleta do confirmatório no prazo (casos que exigem coleta e cujo prazo já passou ou já coletaram)
  const exigemColeta = casos.filter((c) => !c.confirmatorio.dispensado)
  const avaliaveis = exigemColeta.filter(
    (c) => c.confirmatorio.coletadoEm || diasEntre(c.abertoEm, e.hoje) > e.prazoColetaDias,
  )
  const coletaNoPrazo = prop(
    avaliaveis.filter(
      (c) => c.confirmatorio.coletadoEm && diasEntre(c.abertoEm, c.confirmatorio.coletadoEm) <= e.prazoColetaDias,
    ).length,
    avaliaveis.length,
  )

  const temposConfirmacao = exigemColeta
    .filter((c) => c.confirmatorio.resultadoEm)
    .map((c) => diasEntre(c.abertoEm, c.confirmatorio.resultadoEm!))

  const precisamTratar = casos.filter(
    (c) =>
      c.confirmatorio.resultado === 'confirmado' ||
      (c.agravo === 'sifilis' && c.gestante && c.desfecho?.tipo !== 'descartado'),
  )
  const gestSif = casos.filter((c) => c.agravo === 'sifilis' && c.gestante && c.desfecho?.tipo !== 'descartado')
  const notificacaoEnviada = new Set(e.notificacoes.filter((n) => n.status === 'enviada').map((n) => n.casoId))
  const sifilisGestante = testagens
    .filter((t) => t.gestante)
    .flatMap((t) => t.interpretacoes)
    .filter((i) => i.agravo === 'sifilis' && ['reagente', 'nao_reagente', 'discordante'].includes(i.conclusao))

  const preNatal = gestantesEmPreNatal(e.pessoas.values(), e.testagens, e.ubsIds, e.hoje)
  const avaliaveisPrimeiro = preNatal.filter((g) => g.semanas > SEMANA_FIM_PRIMEIRO_TRIMESTRE || g.primeiroTrimestre.faltam.length === 0)
  const noTerceiro = preNatal.filter((g) => g.semanas >= SEMANA_INICIO_TERCEIRO_TRIMESTRE)

  const pessoaDe = (t: Testagem) => e.pessoas.get(t.pessoaId)
  const faixa = (t: Testagem) => {
    const p = pessoaDe(t)
    const anos = p ? idade(p.dataNascimento, t.data.slice(0, 10)) : undefined
    return anos === undefined ? { chave: 'sem', rotulo: 'Sem data de nascimento' } : FAIXAS_ETARIAS.find((f) => anos <= f.ate)!
  }

  const notifs = e.notificacoes.filter((n) => noPeriodo(n.criadaEm))
  const notifsAvaliaveis = notifs.filter((n) => n.status === 'enviada' || n.prazo < e.hoje)
  const completas = notifs.filter((n) => {
    const caso = casoPorId.get(n.casoId)
    const pessoa = caso && e.pessoas.get(caso.pessoaId)
    return caso && pessoa && calcularCompletude(pessoa, caso).percentual === 100
  })

  const encerrados = casos.filter((c) => c.desfecho && c.desfecho.tipo !== 'descartado')

  const meses = new Map<string, { testagens: number; reagentes: number }>()
  for (const t of testagens) {
    const m = mesDe(t.data)
    const atual = meses.get(m) ?? { testagens: 0, reagentes: 0 }
    atual.testagens += 1
    if (t.interpretacoes.some((i) => i.conclusao === 'reagente')) atual.reagentes += 1
    meses.set(m, atual)
  }

  return {
    testagens: testagens.length,
    pessoasTestadas: new Set(testagens.map((t) => t.pessoaId)).size,
    gestantesTestadas: new Set(testagens.filter((t) => t.gestante).map((t) => t.pessoaId)).size,
    porAgravo,
    casosAbertos: casos.length,
    coletaNoPrazo,
    medianaDiasConfirmacao: mediana(temposConfirmacao),
    tratamentoIniciado: prop(precisamTratar.filter(tratamentoIniciado).length, precisamTratar.length),
    gestanteSifilisTratadaMesmoDia: prop(
      gestSif.filter((c) => c.tratamento?.iniciadoEm === c.abertoEm).length,
      gestSif.length,
    ),
    gestanteSifilisTratamentoCompleto: prop(gestSif.filter(tratamentoConcluido).length, gestSif.length),
    notificacoesNoPrazo: prop(
      notifsAvaliaveis.filter((n) => n.status === 'enviada' && n.enviadaEm!.slice(0, 10) <= n.prazo).length,
      notifsAvaliaveis.length,
    ),
    notificacoesCompletas: prop(completas.length, notifs.length),
    perdaSeguimento: prop(
      encerrados.filter((c) => c.desfecho!.tipo === 'perda_seguimento').length,
      encerrados.length,
    ),
    serieMensal: [...meses.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mes, v]) => ({ mes, ...v })),

    gestantesEmPreNatal: preNatal.length,
    preNatalPrimeiroTrimestre: prop(avaliaveisPrimeiro.filter((g) => g.primeiroTrimestre.faltam.length === 0).length, avaliaveisPrimeiro.length),
    preNatalTerceiroTrimestre: prop(noTerceiro.filter((g) => g.terceiroTrimestre.faltam.length === 0).length, noTerceiro.length),
    gestantesATestar: preNatal.filter((g) => g.janelaPendente).length,

    positividadeSifilisGestante: prop(sifilisGestante.filter((i) => i.conclusao === 'reagente').length, sifilisGestante.length),
    sifilisGestanteTratadaENotificada: prop(gestSif.filter((c) => tratamentoIniciado(c) && notificacaoEnviada.has(c.id)).length, gestSif.length),
    sifilisGestanteParceriaTestada: prop(gestSif.filter((c) => c.parcerias.some((p) => p.testada)).length, gestSif.length),

    vinculacao30Dias: vinculacao(vinculaveis),
    equidade: {
      racaCor: estratificar(
        testagens,
        (t) => {
          const r: RacaCor = pessoaDe(t)?.racaCor ?? 'ignorado'
          return { chave: r, rotulo: RACA_ROTULO[r] }
        },
        Object.keys(RACA_ROTULO),
      ),
      faixaEtaria: estratificar(testagens, faixa, [...FAIXAS_ETARIAS.map((f) => f.chave), 'sem']),
      sexo: estratificar(
        testagens,
        (t) => {
          const s: Sexo = pessoaDe(t)?.sexo ?? 'I'
          return { chave: s, rotulo: SEXO_ROTULO[s] }
        },
        Object.keys(SEXO_ROTULO),
      ),
      situacaoDeRua: estratificar(
        testagens,
        (t) => (pessoaDe(t)?.situacaoDeRua ? { chave: 'rua', rotulo: 'Em situação de rua' } : { chave: 'endereco', rotulo: 'Com endereço' }),
        ['rua', 'endereco'],
      ),
    },
  }
}
