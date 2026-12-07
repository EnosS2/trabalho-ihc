import { ArrowLeft, ArrowRight, Search, Undo2, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router'
import { ICONE } from '@/components/icones'
import { AgravoBadge, Badge, GestanteBadge } from '@/components/ui/Badge'
import { Button, LinkButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog'
import { Aviso, Carregando, EstadoVazio } from '@/components/ui/Feedback'
import { Checkbox, Field, Input, RadioCards, Select, Textarea } from '@/components/ui/Form'
import { Meta, PageHeader, Stepper } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import type { Caso, Pessoa, ResultadoTR, Testagem, TipoTeste } from '@/domain/types'
import { usePessoa, usePessoas, useLotesTestagem, useRegistrarTestagem, useSalvarPessoa } from '@/data/hooks'
import { interpretarTestagem, testagemConcluida } from '@/domain/rules/fluxograma'
import { mascararDocumento } from '@/domain/rules/documentos'
import { nomeDeExibicao } from '@/domain/rules/pessoa'
import {
  AGRAVO_ROTULO,
  AGRAVOS,
  CONCLUSAO_ROTULO,
  MOTIVO_ROTULO,
  RESULTADO_TR_ROTULO,
  TIPO_TESTE_AGRAVO,
  TIPO_TESTE_ROTULO,
} from '@/domain/rotulos'
import type { Agravo, InterpretacaoAgravo, MotivoTestagem } from '@/domain/types'
import { formatarData, semanasGestacao } from '@/lib/datas'
import { plural } from '@/lib/texto'
import { cn } from '@/lib/cn'
import { PessoaFormulario } from '@/features/pessoas/PessoaFormulario'
import { inteiroEntre, LIMITE } from '@/domain/rules/campos'

const PASSOS = ['Pessoa', 'Contexto', 'Testes', 'Conduta']
/** Resultados mostrados no passo 1; acima disso, a tela pede para refinar a busca. */
const MAX_RESULTADOS = 8

interface TesteLocal {
  tipo: TipoTeste
  loteId: string
  resultado: ResultadoTR
}

// ---------- Leitura do dispositivo ----------

/** Janela do dispositivo com as linhas que aparecem: controle (C) e teste (T). Desenho, não foto: só a posição importa. */
function JanelaDoTeste({ c, t }: { c?: boolean; t?: boolean }) {
  const linha = (visivel?: boolean) => <span className={cn('h-4 w-1 rounded-sm', visivel ? 'bg-fg' : 'bg-transparent')} />
  return (
    <span className="flex shrink-0 flex-col items-center gap-0.5" aria-hidden>
      <span className="flex h-6 w-12 items-center justify-around rounded-md border border-border-strong bg-surface-2">
        {linha(c)}
        {linha(t)}
      </span>
      <span className="flex w-12 justify-around text-[0.65rem] font-bold text-muted">
        <span>C</span>
        <span>T</span>
      </span>
    </span>
  )
}

function ComoLerResultado() {
  return (
    <ul className="flex flex-col gap-3">
      <li className="flex items-center gap-3">
        <JanelaDoTeste c />
        <span>
          <span className="font-bold">Não reagente:</span> só a linha de controle (C).
        </span>
      </li>
      <li className="flex items-center gap-3">
        <JanelaDoTeste c t />
        <span>
          <span className="font-bold">Reagente:</span> linhas C e T, mesmo que a T esteja fraca.
        </span>
      </li>
      <li className="flex items-center gap-3">
        <JanelaDoTeste t />
        <span>
          <span className="font-bold">Inválido:</span> sem a linha C, com ou sem a T. Repita com outro dispositivo.
        </span>
      </li>
    </ul>
  )
}

// ---------- Passo 1: pessoa ----------

function PassoPessoa({ selecionada, aoSelecionar }: { selecionada?: Pessoa; aoSelecionar: (p: Pessoa) => void }) {
  const [termo, setTermo] = useState('')
  const [atraso, setAtraso] = useState('')
  const [cadastrando, setCadastrando] = useState(false)
  const [cadastroAlterado, setCadastroAlterado] = useState(false)
  const { data, isFetching } = usePessoas(atraso)
  // Busca curta não prova que a pessoa não está cadastrada: em vez de "Ninguém encontrado… cadastre", pede mais.
  const buscado = atraso.trim()
  const soDigitos = /^[\d.\s-]+$/.test(buscado)
  const buscaCurta = buscado !== '' && (soDigitos ? buscado.replace(/\D/g, '').length < 4 : buscado.length < 3)
  const salvar = useSalvarPessoa()
  const toast = useToast()

  useEffect(() => {
    const t = setTimeout(() => setAtraso(termo), 250)
    return () => clearTimeout(t)
  }, [termo])

  return (
    <Card>
      <CardHeader
        titulo="Quem será testado?"
        acoes={
          <Button variante="secundario" icone={UserPlus} onClick={() => setCadastrando(true)}>
            Cadastrar nova pessoa
          </Button>
        }
      />
      <CardBody className="flex flex-col gap-4">
        <Field label="Buscar pessoa">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <Input type="search" maxLength={LIMITE.busca} value={termo} onChange={(e) => setTermo(e.target.value)} className="pl-10" autoFocus />
          </div>
        </Field>
        <div aria-live="polite" className="sr-only">
          {data ? plural(data.length, 'pessoa encontrada', 'pessoas encontradas') : ''}
        </div>
        {isFetching && !data && <Carregando />}
        {data && data.length === 0 && buscaCurta && (
          <p className="text-sm text-muted">Digite ao menos 3 letras do nome ou 4 dígitos do CNS ou CPF.</p>
        )}
        {data && data.length === 0 && !buscaCurta && (
          <EstadoVazio
            icone={ICONE.pessoas}
            titulo="Ninguém encontrado"
            descricao="Confira a grafia ou cadastre a pessoa."
            acao={
              <Button icone={UserPlus} onClick={() => setCadastrando(true)}>
                Cadastrar nova pessoa
              </Button>
            }
          />
        )}
        {data && data.length > 0 && (
          <fieldset>
            <legend className="sr-only">Resultados da busca</legend>
            {!atraso.trim() ? (
              <p className="mb-2 text-sm text-muted">Testadas recentemente</p>
            ) : (
              data.length > MAX_RESULTADOS && (
                <p className="mb-2 text-sm text-muted">
                  Mostrando {MAX_RESULTADOS} de {data.length >= 50 ? 'mais de 50' : data.length} pessoas. Se não encontrar quem
                  procura, digite o sobrenome ou o número do documento antes de cadastrar.
                </p>
              )
            )}
            <ul className="flex flex-col gap-2">
              {data.slice(0, MAX_RESULTADOS).map(({ pessoa, idade, casosAtivos, ultimaTestagem }) => {
                const sel = selecionada?.id === pessoa.id
                return (
                  <li key={pessoa.id}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg border-2 p-3 hover:bg-surface-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus',
                        sel ? 'border-primary bg-primary-soft' : 'border-border',
                      )}
                    >
                      <input
                        type="radio"
                        name="pessoa"
                        checked={sel}
                        onChange={() => aoSelecionar(pessoa)}
                        className="size-4 accent-[var(--primary)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 font-bold">
                          {nomeDeExibicao(pessoa)}
                          {pessoa.gestante && <GestanteBadge />}
                          {casosAtivos > 0 && (
                            <Badge tom="info" icone={ICONE.seguimento}>
                              {plural(casosAtivos, 'caso')} em seguimento
                            </Badge>
                          )}
                        </span>
                        <Meta
                          className="mt-0.5"
                          itens={[
                            `${idade} anos`,
                            <span key="cns" className="tabular">CNS {mascararDocumento(pessoa.cns)}</span>,
                            <span key="cpf" className="tabular">CPF {mascararDocumento(pessoa.cpf)}</span>,
                            ultimaTestagem ? `Última testagem em ${formatarData(ultimaTestagem)}` : null,
                          ]}
                        />
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )}
      </CardBody>
      <Dialog aberto={cadastrando} aoFechar={() => setCadastrando(false)} titulo="Cadastrar pessoa" largura="lg" alteracoesPendentes={cadastroAlterado}>
        <PessoaFormulario
          rotuloSalvar="Cadastrar e selecionar"
          salvando={salvar.isPending}
          aoMudarAlteracoes={setCadastroAlterado}
          aoCancelar={() => setCadastrando(false)}
          aoSalvar={async (dados) => {
            try {
              const p = await salvar.mutateAsync({ dados })
              toast.sucesso(`Cadastro de ${nomeDeExibicao(p)} criado.`)
              aoSelecionar(p)
              setCadastrando(false)
            } catch (e) {
              toast.erro(e)
            }
          }}
        />
      </Dialog>
    </Card>
  )
}

// ---------- Passo 3: testes guiados ----------

function PainelAgravo({
  agravo,
  interpretacao,
  testes,
  lotes,
  usoPorLote,
  aoRegistrar,
  aoDesfazer,
}: {
  agravo: Agravo
  interpretacao: InterpretacaoAgravo
  testes: TesteLocal[]
  lotes: ReturnType<typeof useLotesTestagem>['data']
  usoPorLote: Map<string, number>
  aoRegistrar: (t: TesteLocal) => void
  aoDesfazer: () => void
}) {
  const proximo = interpretacao.proximoTeste
  const opcoes = lotes?.find((l) => l.tipo === proximo)
  const disponiveis = (opcoes?.disponiveis ?? []).filter((l) => l.quantidadeAtual - (usoPorLote.get(l.id) ?? 0) > 0)
  const [loteId, setLoteId] = useState('')
  const [trocandoLote, setTrocandoLote] = useState(false)
  const [resultado, setResultado] = useState<ResultadoTR>()
  const [erro, setErro] = useState<string>()
  const loteEfetivo = disponiveis.some((l) => l.id === loteId) ? loteId : (disponiveis[0]?.id ?? '')
  const loteSelecionado = disponiveis.find((l) => l.id === loteEfetivo)
  const doAgravo = testes.filter((t) => TIPO_TESTE_AGRAVO[t.tipo] === agravo)

  const tomConclusao =
    interpretacao.conclusao === 'reagente' || (interpretacao.conclusao === 'discordante' && !proximo)
      ? 'perigo'
      : interpretacao.conclusao === 'nao_reagente'
        ? 'sucesso'
        : 'atencao'

  return (
    <Card aria-labelledby={`ag-${agravo}`}>
      <CardHeader
        id={`ag-${agravo}`}
        titulo={
          <span className="flex items-center gap-2">
            <AgravoBadge agravo={agravo} /> {AGRAVO_ROTULO[agravo]}
          </span>
        }
        acoes={
          // Só o resultado final ganha selo; "em andamento" já é dito pelo bloco do próximo teste.
          !proximo && (
            <Badge tom={tomConclusao === 'sucesso' ? 'sucesso' : 'perigo'} icone={tomConclusao === 'sucesso' ? ICONE.ok : ICONE.atencao}>
              {CONCLUSAO_ROTULO[interpretacao.conclusao]}
            </Badge>
          )
        }
      />
      <CardBody className="flex flex-col gap-4">
        {doAgravo.length > 0 && (
          <div>
            <h4 className="mb-1 text-sm font-bold text-muted">Testes realizados</h4>
            <ol className="flex flex-col gap-1">
              {doAgravo.map((t, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="tabular text-muted">{i + 1}.</span>
                  <span className="font-bold">{TIPO_TESTE_ROTULO[t.tipo]}</span>
                  <Badge tom={t.resultado === 'reagente' ? 'perigo' : t.resultado === 'nao_reagente' ? 'sucesso' : 'atencao'}>
                    {RESULTADO_TR_ROTULO[t.resultado]}
                  </Badge>
                  <span className="text-sm text-muted tabular">
                    lote {lotes?.flatMap((l) => l.disponiveis).find((l) => l.id === t.loteId)?.lote ?? '—'}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" onClick={aoDesfazer} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
              <Undo2 className="size-4" aria-hidden /> Desfazer último teste
            </button>
          </div>
        )}

        {proximo ? (
          <div className="flex flex-col gap-4 rounded-xl border-2 border-dashed border-primary/40 bg-primary-soft/40 p-4">
            <p className="font-bold">
              {doAgravo.length === 0 ? 'Registrar' : 'Próximo passo do fluxograma'}: {TIPO_TESTE_ROTULO[proximo]}
            </p>
            {doAgravo.length > 0 && <p className="-mt-3 text-sm text-muted">{interpretacao.mensagem}</p>}
            {disponiveis.length === 0 ? (
              <Aviso tom="perigo" titulo="Sem kit disponível">
                Não há lote válido de {TIPO_TESTE_ROTULO[proximo]} nesta UBS. Registre a entrada de estoque ou encaminhe
                a pessoa.
              </Aviso>
            ) : (
              <>
                {/* O lote que vence primeiro (FEFO) já vem escolhido; trocar é a exceção e só existe se há outro lote. */}
                {trocandoLote ? (
                  <Field label="Lote utilizado">
                    <Select value={loteEfetivo} onChange={(e) => setLoteId(e.target.value)}>
                      {disponiveis.map((l) => (
                        <option key={l.id} value={l.id}>
                          Lote {l.lote}, {l.fabricante}, validade {formatarData(l.validade)}, {l.quantidadeAtual - (usoPorLote.get(l.id) ?? 0)} un.
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : (
                  <p className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm">
                    <span>
                      Lote <span className="font-bold">{loteSelecionado?.lote}</span>, validade {formatarData(loteSelecionado?.validade)}
                    </span>
                    {disponiveis.length > 1 && (
                      <button type="button" onClick={() => setTrocandoLote(true)} className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
                        Trocar lote
                      </button>
                    )}
                  </p>
                )}
                <RadioCards
                  legenda="Resultado da leitura"
                  nome={`res-${agravo}-${doAgravo.length}`}
                  valor={resultado}
                  onChange={(v) => {
                    setResultado(v)
                    setErro(undefined)
                  }}
                  erro={erro}
                  ajuda={{ rotulo: 'Como ler o resultado', conteudo: <ComoLerResultado /> }}
                  opcoes={[
                    { valor: 'nao_reagente', rotulo: 'Não reagente', classeSelecionado: 'border-success bg-success-soft' },
                    { valor: 'reagente', rotulo: 'Reagente', classeSelecionado: 'border-danger bg-danger-soft' },
                    { valor: 'invalido', rotulo: 'Inválido', classeSelecionado: 'border-warning bg-warning-soft' },
                  ]}
                />
                <div>
                  <Button
                    onClick={() => {
                      if (!resultado) {
                        setErro('Selecione o resultado lido no dispositivo.')
                        return
                      }
                      aoRegistrar({ tipo: proximo, loteId: loteEfetivo, resultado })
                      setResultado(undefined)
                      setTrocandoLote(false)
                    }}
                    icone={ICONE.ok}
                  >
                    Confirmar resultado
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          // Não reagente já é dito pelo selo do título; a caixa só aparece quando há conduta a ler.
          interpretacao.conclusao !== 'nao_reagente' && (
            <Aviso tom={tomConclusao} titulo={interpretacao.titulo}>
              <p>{interpretacao.mensagem}</p>
            </Aviso>
          )
        )}
      </CardBody>
    </Card>
  )
}

// ---------- Página ----------

export default function NovaTestagemPage() {
  const [params] = useSearchParams()
  const pessoaInicial = usePessoa(params.get('pessoa') ?? undefined)
  const navegar = useNavigate()
  const toast = useToast()
  const lotes = useLotesTestagem()
  const registrar = useRegistrarTestagem()

  const [passo, setPasso] = useState(0)
  const [pessoa, setPessoa] = useState<Pessoa>()
  const [motivo, setMotivo] = useState<MotivoTestagem | ''>('')
  const [gestante, setGestante] = useState(false)
  const [ig, setIg] = useState('')
  const [exposicao, setExposicao] = useState(false)
  const [agravos, setAgravos] = useState<Agravo[]>([...AGRAVOS])
  const [testes, setTestes] = useState<TesteLocal[]>([])
  const [doseAplicada, setDoseAplicada] = useState<'sim' | 'nao'>()
  const [observacoes, setObservacoes] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [concluida, setConcluida] = useState<{ testagem: Testagem; casos: Caso[] }>()

  useEffect(() => {
    if (pessoaInicial.data && !pessoa) selecionarPessoa(pessoaInicial.data.pessoa)
  }, [pessoaInicial.data]) // eslint-disable-line react-hooks/exhaustive-deps

  function reiniciar() {
    setPasso(0)
    setPessoa(undefined)
    setMotivo('')
    setGestante(false)
    setIg('')
    setExposicao(false)
    setAgravos([...AGRAVOS])
    setTestes([])
    setDoseAplicada(undefined)
    setObservacoes('')
    setErros({})
    setConcluida(undefined)
    navegar('/testagem/nova', { replace: true })
  }

  function selecionarPessoa(p: Pessoa) {
    setPessoa(p)
    setGestante(p.gestante && p.sexo === 'F')
    setIg(p.gestante && p.dum ? String(semanasGestacao(p.dum)) : '')
    if (p.gestante) setMotivo('pre_natal')
  }

  const interpretacoes = useMemo(
    () =>
      interpretarTestagem(
        agravos,
        testes.map((t, i) => ({ ...t, ordem: i + 1 })),
        { gestante, exposicaoRecente: exposicao },
      ),
    [agravos, testes, gestante, exposicao],
  )
  const usoPorLote = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of testes) m.set(t.loteId, (m.get(t.loteId) ?? 0) + 1)
    return m
  }, [testes])
  // Atalho para o caso mais comum (todos não reagentes): um clique registra o primeiro teste de cada
  // agravo com o lote que vence primeiro. Só aparece antes de qualquer teste e com kit para todos.
  const loteNaoReagenteParaTodos = useMemo(() => {
    if (testes.length > 0 || interpretacoes.length < 2 || !lotes.data) return undefined
    const uso = new Map<string, number>()
    const novos: TesteLocal[] = []
    for (const i of interpretacoes) {
      if (!i.proximoTeste) return undefined
      const lote = lotes.data
        .find((l) => l.tipo === i.proximoTeste)
        ?.disponiveis.find((l) => l.quantidadeAtual - (uso.get(l.id) ?? 0) > 0)
      if (!lote) return undefined
      uso.set(lote.id, (uso.get(lote.id) ?? 0) + 1)
      novos.push({ tipo: i.proximoTeste, loteId: lote.id, resultado: 'nao_reagente' })
    }
    return novos
  }, [testes, interpretacoes, lotes.data])
  const fluxoCompleto = testagemConcluida(interpretacoes)
  const sifilisGestanteReagente = gestante && interpretacoes.some((i) => i.agravo === 'sifilis' && i.conclusao === 'reagente')

  // Impede sair sem querer com dados preenchidos (prevenção de perda de dados): o beforeunload cobre
  // fechar/recarregar a aba; o useBlocker cobre a navegação dentro do app (menu, logo, trilha, Cancelar).
  const emAndamento = !concluida && (passo > 0 || testes.length > 0)
  const bloqueio = useBlocker(({ currentLocation, nextLocation }) => emAndamento && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!emAndamento) return
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [emAndamento])

  function avancar() {
    const e: Record<string, string> = {}
    if (passo === 0 && !pessoa) e.pessoa = 'Selecione ou cadastre a pessoa.'
    if (passo === 1) {
      if (!motivo) e.motivo = 'Informe o motivo da testagem.'
      if (agravos.length === 0) e.agravos = 'Selecione ao menos um agravo.'
      if (gestante && ig && inteiroEntre(ig, 1, 42) === null) e.ig = 'Idade gestacional: número inteiro de 1 a 42 semanas.'
    }
    if (passo === 2 && !fluxoCompleto) e.testes = 'Conclua o fluxograma de todos os agravos antes de avançar.'
    setErros(e)
    if (Object.keys(e).length === 0) {
      setPasso((p) => p + 1)
      window.scrollTo({ top: 0 })
    } else {
      toast.erro(Object.values(e)[0])
    }
  }

  async function finalizar() {
    if (sifilisGestanteReagente && !doseAplicada) {
      setErros({ dose: 'Informe se a 1ª dose foi aplicada.' })
      return
    }
    try {
      const r = await registrar.mutateAsync({
        pessoaId: pessoa!.id,
        motivo: motivo as MotivoTestagem,
        gestante,
        idadeGestacionalSemanas: gestante && ig ? Number(ig) : undefined,
        exposicaoRecente: exposicao,
        agravos,
        testes,
        observacoes: observacoes || undefined,
        primeiraDoseSifilisAplicada: doseAplicada === 'sim',
      })
      setConcluida(r)
      toast.sucesso('Testagem registrada. Estoque atualizado.')
      window.scrollTo({ top: 0 })
    } catch (e) {
      toast.erro(e)
    }
  }

  if (concluida) {
    return (
      <>
        <PageHeader titulo="Testagem registrada" />
        <Card className="mx-auto max-w-2xl">
          <CardBody className="flex flex-col items-center gap-4 pt-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
              <ICONE.ok className="size-9" aria-hidden />
            </span>
            <p className="text-xl font-bold">Testagem de {pessoa && nomeDeExibicao(pessoa)} salva.</p>
            <p className="text-muted">
              {plural(concluida.testagem.testes.length, 'teste baixado', 'testes baixados')} do estoque.{' '}
              {concluida.casos.length > 0
                ? `${plural(concluida.casos.length, 'caso aberto', 'casos abertos')} para seguimento. Os prazos já estão no painel.`
                : 'Nenhum caso precisou ser aberto.'}
            </p>
            {concluida.casos.length > 0 && (
              // Casos em grade de 2 colunas, botões do mesmo tamanho; com número ímpar, o último ocupa a linha toda.
              <div
                className={cn(
                  'grid w-full gap-2',
                  concluida.casos.length > 1 && 'sm:grid-cols-2 sm:[&>*:last-child:nth-child(odd)]:col-span-2',
                )}
              >
                {concluida.casos.map((c) => (
                  <LinkButton key={c.id} to={`/seguimento/${c.id}`} icone={ICONE.seguimento} className="w-full">
                    Abrir caso de {AGRAVO_ROTULO[c.agravo]}
                  </LinkButton>
                ))}
              </div>
            )}
            <div className="grid w-full gap-2 border-t border-border pt-4 sm:grid-cols-2">
              <LinkButton to={`/testagens/${concluida.testagem.id}`} variante="secundario" className="w-full">
                Ver testagem
              </LinkButton>
              <Button variante="secundario" icone={ICONE.novaTestagem} onClick={reiniciar} className="w-full">
                Nova testagem
              </Button>
            </div>
          </CardBody>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        titulo="Nova testagem"
        trilha={[{ rotulo: 'Painel', para: '/' }, { rotulo: 'Nova testagem' }]}
      />
      <div className="mb-6">
        <Stepper passos={PASSOS} atual={passo} />
      </div>

      {pessoa && passo > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm">
          <ICONE.pessoas className="size-4 text-muted" aria-hidden />
          <span className="font-bold">{nomeDeExibicao(pessoa)}</span>
          {gestante && <GestanteBadge />}
          {motivo && <span className="text-muted">{MOTIVO_ROTULO[motivo]}</span>}
          <button type="button" className="ml-auto font-bold text-primary hover:underline" onClick={() => setPasso(0)}>
            Trocar pessoa
          </button>
        </div>
      )}

      {passo === 0 && <PassoPessoa selecionada={pessoa} aoSelecionar={selecionarPessoa} />}

      {passo === 1 && pessoa && (
        <Card>
          <CardHeader titulo="Contexto da testagem" />
          <CardBody className="flex flex-col gap-5">
            <Field label="Motivo" obrigatorio erro={erros.motivo}>
              <Select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoTestagem)}>
                <option value="">Selecione…</option>
                {Object.entries(MOTIVO_ROTULO).map(([v, r]) => (
                  <option key={v} value={v}>
                    {r}
                  </option>
                ))}
              </Select>
            </Field>
            {pessoa.sexo === 'F' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Checkbox
                  label="Gestante"
                  checked={gestante}
                  onChange={(e) => setGestante(e.target.checked)}
                />
                {gestante && (
                  <Field label="Idade gestacional (semanas)" erro={erros.ig} dica={pessoa.dum ? `Calculada pela DUM (${formatarData(pessoa.dum)}).` : undefined}>
                    <Input type="number" inputMode="numeric" min={1} max={42} step={1} value={ig} onChange={(e) => setIg(e.target.value)} />
                  </Field>
                )}
              </div>
            )}
            <Checkbox
              label="Exposição de risco nos últimos 30 dias"
              checked={exposicao}
              onChange={(e) => setExposicao(e.target.checked)}
            />
            <fieldset>
              <legend className="mb-2 text-sm font-bold">
                Agravos a testar <span className="text-danger" aria-hidden>*</span>
              </legend>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {AGRAVOS.map((a) => (
                  <label
                    key={a}
                    className={cn(
                      'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 p-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus',
                      agravos.includes(a) ? 'border-primary bg-primary-soft' : 'border-border',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--primary)]"
                      checked={agravos.includes(a)}
                      disabled={testes.some((t) => TIPO_TESTE_AGRAVO[t.tipo] === a)}
                      onChange={(e) => setAgravos((xs) => (e.target.checked ? AGRAVOS.filter((x) => xs.includes(x) || x === a) : xs.filter((x) => x !== a)))}
                    />
                    <AgravoBadge agravo={a} />
                    <span className="font-bold">{AGRAVO_ROTULO[a]}</span>
                  </label>
                ))}
              </div>
              {erros.agravos && <p className="mt-1 text-sm font-bold text-danger">{erros.agravos}</p>}
              {(motivo === 'pre_natal' || motivo === 'parceria_gestante') && agravos.length < 4 && (
                <Aviso tom="atencao" className="mt-3">
                  No pré-natal e para parcerias de gestantes, recomenda-se testar os quatro agravos.
                </Aviso>
              )}
            </fieldset>
          </CardBody>
        </Card>
      )}

      {passo === 2 && (
        <div className="flex flex-col gap-4">
          {lotes.isLoading && <Carregando texto="Consultando estoque…" />}
          {loteNaoReagenteParaTodos && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface p-4">
              <p className="min-w-0 flex-1 basis-64 text-sm">
                <span className="font-bold">Todos os testes deram só a linha C?</span> Registre os{' '}
                {loteNaoReagenteParaTodos.length} como não reagentes de uma vez.
              </p>
              <Button variante="secundario" onClick={() => setTestes((xs) => [...xs, ...loteNaoReagenteParaTodos])}>
                Todos não reagentes
              </Button>
            </div>
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            {interpretacoes.map((i) => (
              <PainelAgravo
                key={i.agravo}
                agravo={i.agravo}
                interpretacao={i}
                testes={testes}
                lotes={lotes.data}
                usoPorLote={usoPorLote}
                aoRegistrar={(t) => setTestes((xs) => [...xs, t])}
                aoDesfazer={() =>
                  setTestes((xs) => {
                    const idx = xs.map((t) => TIPO_TESTE_AGRAVO[t.tipo]).lastIndexOf(i.agravo)
                    return xs.filter((_, k) => k !== idx)
                  })
                }
              />
            ))}
          </div>
          {erros.testes && !fluxoCompleto && <Aviso tom="perigo">{erros.testes}</Aviso>}
        </div>
      )}

      {passo === 3 && (
        <div className="flex flex-col gap-4">
          {sifilisGestanteReagente && (
            <Card className="border-2 border-danger">
              <CardHeader
                titulo="Gestante com sífilis: tratar hoje"
                descricao="Pela Nota Técnica CAIST/SMS, não aguardar o confirmatório."
              />
              <CardBody>
                <RadioCards
                  legenda="A 1ª dose de benzilpenicilina benzatina 2.400.000 UI foi aplicada agora?"
                  nome="dose"
                  valor={doseAplicada}
                  onChange={(v) => {
                    setDoseAplicada(v)
                    setErros({})
                  }}
                  colunas={2}
                  erro={erros.dose}
                  opcoes={[
                    { valor: 'sim', rotulo: 'Sim, aplicada', descricao: '2ª e 3ª doses serão agendadas automaticamente.', classeSelecionado: 'border-success bg-success-soft' },
                    { valor: 'nao', rotulo: 'Não foi possível', descricao: 'Fica pendência vencida para hoje.', classeSelecionado: 'border-danger bg-danger-soft' },
                  ]}
                />
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader titulo="Resumo e condutas" />
            <CardBody className="flex flex-col gap-4">
              {interpretacoes.map((i) => (
                <div key={i.agravo} className="rounded-xl border border-border p-4">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    <AgravoBadge agravo={i.agravo} /> {i.titulo}
                    {i.abreCaso && (
                      <Badge tom="info" icone={ICONE.seguimento}>
                        Abrirá caso de seguimento
                      </Badge>
                    )}
                  </p>
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {i.condutas.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <Field label="Observações">
                <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} maxLength={LIMITE.observacao} />
              </Field>
            </CardBody>
          </Card>
        </div>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-4">
          {passo > 0 && (
            <Button variante="secundario" icone={ArrowLeft} onClick={() => setPasso((p) => p - 1)}>
              Voltar
            </Button>
          )}
          <Link to="/" className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
            Cancelar
          </Link>
        </div>
        {passo < 3 ? (
          <Button iconeDireita={ArrowRight} onClick={avancar} disabled={passo === 2 && !fluxoCompleto}>
            {passo === 2 && !fluxoCompleto ? 'Conclua os testes' : 'Continuar'}
          </Button>
        ) : (
          <Button icone={ICONE.ok} onClick={finalizar} carregando={registrar.isPending} tamanho="lg">
            Finalizar testagem
          </Button>
        )}
      </div>
      <ConfirmDialog
        aberto={bloqueio.state === 'blocked'}
        aoFechar={() => bloqueio.reset?.()}
        aoConfirmar={() => bloqueio.proceed?.()}
        perigo
        titulo="Sair sem salvar a testagem?"
        rotuloConfirmar="Sair sem salvar"
        rotuloCancelar="Continuar a testagem"
        mensagem={
          testes.length > 0
            ? `Nada foi salvo ainda: ${plural(testes.length, 'resultado lido', 'resultados lidos')} e a baixa dos kits usados serão perdidos.`
            : 'Nada foi salvo ainda: os dados preenchidos serão perdidos.'
        }
      />
    </>
  )
}
