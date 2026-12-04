import { MapPin, MessageSquare, Phone } from 'lucide-react'
import { useState } from 'react'
import { usePode, useSessaoAtiva } from '@/app/sessao'
import { ICONE } from '@/components/icones'
import { AgravoBadge, Badge, GestanteBadge } from '@/components/ui/Badge'
import { botaoClasses, Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/ui/Feedback'
import { Field, RadioCards, Segmented, Select, Textarea } from '@/components/ui/Form'
import { Meta } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import type { TarefaResumo } from '@/data/api'
import { useBuscaAtiva, useReferencias, useRegistrarTentativa } from '@/data/hooks'
import { RESULTADO_TENTATIVA_ROTULO } from '@/domain/rotulos'
import type { ResultadoTentativa, TentativaContato } from '@/domain/types'
import { formatarTelefone } from '@/domain/rules/documentos'
import { formatarData } from '@/lib/datas'
import { plural } from '@/lib/texto'
import { useEstadoNaUrl } from '@/lib/estadoNaUrl'
import { enderecoDeExibicao, enderecoParaMapa, nomeDeExibicao } from '@/domain/rules/pessoa'
import { LIMITE } from '@/domain/rules/campos'

const MEIOS: { valor: TentativaContato['meio']; rotulo: string; icone: typeof Phone }[] = [
  { valor: 'visita', rotulo: 'Visita domiciliar', icone: MapPin },
  { valor: 'telefone', rotulo: 'Telefone', icone: Phone },
  { valor: 'mensagem', rotulo: 'Mensagem', icone: MessageSquare },
]

function DialogoTentativa({ tarefa, aoFechar }: { tarefa: TarefaResumo | null; aoFechar: () => void }) {
  const [meio, setMeio] = useState<TentativaContato['meio']>('visita')
  const [resultado, setResultado] = useState<ResultadoTentativa | ''>('')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string>()
  const registrar = useRegistrarTentativa()
  const toast = useToast()

  const salvar = async () => {
    if (!resultado) {
      setErro('Selecione o resultado do contato.')
      return
    }
    try {
      await registrar.mutateAsync({ tarefaId: tarefa!.tarefa.id, dados: { meio, resultado, observacao: obs || undefined } })
      toast.sucesso('Tentativa registrada.')
      setMeio('visita')
      setResultado('')
      setObs('')
      aoFechar()
    } catch (e) {
      toast.erro(e)
    }
  }

  return (
    <Dialog
      aberto={Boolean(tarefa)}
      aoFechar={aoFechar}
      titulo="Registrar tentativa de contato"
      alteracoesPendentes={meio !== 'visita' || resultado !== '' || obs.trim() !== ''}
      descricao={tarefa ? nomeDeExibicao(tarefa.pessoa) : undefined}
      rodape={
        <>
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button onClick={salvar} carregando={registrar.isPending}>
            Salvar tentativa
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <RadioCards
          legenda="Como foi o contato?"
          nome="meio"
          valor={meio}
          onChange={setMeio}
          opcoes={MEIOS.map((m) => ({ valor: m.valor, rotulo: m.rotulo, icone: <m.icone className="size-4" aria-hidden /> }))}
        />
        <Field label="Resultado" obrigatorio erro={erro}>
          <Select
            value={resultado}
            onChange={(e) => {
              setResultado(e.target.value as ResultadoTentativa)
              setErro(undefined)
            }}
          >
            <option value="">Selecione…</option>
            {Object.entries(RESULTADO_TENTATIVA_ROTULO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Observação">
          <Textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={LIMITE.observacao} />
        </Field>
      </div>
    </Dialog>
  )
}

const TODAS = 'todas'

export default function BuscaAtivaLista() {
  const { usuario } = useSessaoAtiva()
  const podeRegistrar = usePode('busca.registrar')
  const [status, setStatus] = useEstadoNaUrl<'aberta' | 'concluida'>('situacao', 'aberta', ['aberta', 'concluida'])
  // Agente comunitário (usuário lotado numa microárea) abre na própria microárea; "todas" mostra a UBS inteira.
  const [microareaId, setMicroareaId] = useEstadoNaUrl('microarea', usuario.microareaId ?? TODAS)
  const { data, isLoading, error, refetch } = useBuscaAtiva({ status, microareaId: microareaId === TODAS ? undefined : microareaId })
  const refs = useReferencias()
  const [selecionada, setSelecionada] = useState<TarefaResumo | null>(null)
  const microareas = refs.data?.microareas.filter((m) => m.ubsId === usuario.ubsId) ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          rotulo="Situação"
          valor={status}
          onChange={setStatus}
          opcoes={[
            { valor: 'aberta', rotulo: 'A localizar' },
            { valor: 'concluida', rotulo: 'Resolvidas' },
          ]}
        />
        <Field label="Microárea" className="w-56">
          <Select value={microareaId} onChange={(e) => setMicroareaId(e.target.value)}>
            <option value={TODAS}>Todas</option>
            {microareas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.descricao}
                {m.id === usuario.microareaId ? ' (a sua)' : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {isLoading && <Carregando />}
      {error && <EstadoErro erro={error} tentarNovamente={refetch} />}
      {data && data.length === 0 && (
        <EstadoVazio
          icone={ICONE.ok}
          titulo={status === 'aberta' ? 'Ninguém para localizar agora' : 'Nenhuma busca resolvida ainda'}
          descricao="As buscas são criadas automaticamente quando alguém perde um prazo presencial (coleta, dose, VDRL ou início de tratamento)."
        />
      )}
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {data?.map((t) => {
          const ultima = t.tarefa.tentativas.at(-1)
          return (
            <li key={t.tarefa.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-bold">
                    {nomeDeExibicao(t.pessoa)}
                    {t.prioridade && (t.gestante ? <GestanteBadge /> : <Badge tom="atencao">Prioridade</Badge>)}
                  </p>
                  <Meta
                    itens={[
                      `${t.pessoa.idade} anos`,
                      t.microarea?.descricao ?? 'Sem microárea',
                      t.acsNome && t.acsNome !== usuario.nome ? `ACS ${t.acsNome}` : null,
                    ]}
                  />
                </div>
                {t.tarefa.status === 'aberta' ? (
                  <Badge tom={t.diasEmAberto > 7 ? 'perigo' : 'atencao'} icone={ICONE.aguardando}>
                    {t.diasEmAberto === 0 ? 'aberta hoje' : `aberta há ${plural(t.diasEmAberto, 'dia')}`}
                  </Badge>
                ) : (
                  <Badge tom="sucesso" icone={ICONE.ok}>
                    Resolvida
                  </Badge>
                )}
              </div>
              <p className="flex items-start gap-2 text-sm">
                {t.agravo && <AgravoBadge agravo={t.agravo} />}
                <span>{t.motivoExibido}</span>
              </p>
              {/* Na rua, no celular: endereço em destaque e o telefone como botão de toque inteiro (44px). */}
              <address className="flex flex-col not-italic">
                <span className="flex items-start gap-2 font-bold">
                  <MapPin className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
                  {enderecoDeExibicao(t.pessoa)}
                </span>
                {enderecoParaMapa(t.pessoa) && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoParaMapa(t.pessoa)!)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-7 inline-flex min-h-11 items-center self-start text-sm font-bold text-primary underline-offset-2 hover:underline"
                >
                  Abrir no mapa<span className="sr-only"> (abre em outra aba)</span>
                </a>
                )}
              </address>
              <p className="text-sm text-muted">
                {t.tarefa.tentativas.length === 0
                  ? 'Nenhuma tentativa registrada.'
                  : `${plural(t.tarefa.tentativas.length, 'tentativa')}. Última em ${formatarData(ultima!.data)}: ${RESULTADO_TENTATIVA_ROTULO[ultima!.resultado].toLowerCase()}.`}
              </p>
              <div className="mt-auto flex flex-wrap gap-2">
                {t.pessoa.telefone ? (
                  <a href={`tel:${t.pessoa.telefone}`} className={botaoClasses('secundario', 'md', 'flex-1')}>
                    <Phone className="size-5" aria-hidden />
                    Ligar {formatarTelefone(t.pessoa.telefone)}
                  </a>
                ) : (
                  <p className="flex min-h-11 items-center text-sm text-muted">Sem telefone cadastrado</p>
                )}
                {podeRegistrar && t.tarefa.status === 'aberta' && (
                  <Button variante="sutil" icone={ICONE.buscaAtiva} onClick={() => setSelecionada(t)} className="flex-1">
                    Registrar tentativa
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <DialogoTentativa tarefa={selecionada} aoFechar={() => setSelecionada(null)} />
    </div>
  )
}
