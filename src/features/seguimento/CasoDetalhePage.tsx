import { ClipboardCopy, Eye, EyeOff, MessageSquarePlus, RotateCcw, Undo2, UserPlus, XCircle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { usePode, useSessaoAtiva } from '@/app/sessao'
import { perfilELotacao } from '@/app/layout/Identidade'
import { GraficoBarras } from '@/components/graficos/GraficoBarras'
import { ICONE } from '@/components/icones'
import { AgravoBadge, Badge, GestanteBadge, PrazoBadge } from '@/components/ui/Badge'
import { Button, LinkButton } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog'
import { Aviso, Carregando, EstadoErro } from '@/components/ui/Feedback'
import { FitaDoCaso } from '@/components/ui/FitaDoCaso'
import { Checkbox, Field, Input, InputData, RadioCards, Select, Textarea } from '@/components/ui/Form'
import { DescricaoLista, LinhaDoTempo, PageHeader, type ItemLinhaDoTempo } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import type { CasoDetalhe } from '@/data/api'
import { useAcaoCaso, useCaso, useDesfazerRegistroCaso, useMarcarEnviada, useParametros } from '@/data/hooks'
import { identificacaoValida, LIMITE, protocoloValido } from '@/domain/rules/campos'
import { formatarCns, formatarCpf } from '@/domain/rules/documentos'
import { enderecoDeExibicao, nomeDeExibicao } from '@/domain/rules/pessoa'
import {
  curvaSorologica,
  descreverRegistro,
  esquemaInterrompido,
  etapasDoCaso,
  INTERVALO_MAXIMO_DOSES_DIAS,
  INTERVALO_MINIMO_DOSES_DIAS,
  motivoParaNaoDesfazer,
  registroDaAcao,
  tratamentoPadrao,
  ultimaDoseAplicada,
  type AcaoCaso,
  type RegistroDesfazivel,
  type TipoPendencia,
} from '@/domain/rules/seguimento'
import {
  AGRAVO_NOTIFICACAO_ROTULO,
  AGRAVO_ROTULO,
  DESFECHO_ROTULO,
  DESTINO_ROTULO,
  ESCOLARIDADE_ROTULO,
  PERFIL_ROTULO,
  RACA_ROTULO,
  RESULTADO_TENTATIVA_ROTULO,
  SEXO_ROTULO,
} from '@/domain/rotulos'
import type { TipoDesfecho } from '@/domain/types'
import { agoraISO, diasEntre, formatarData, formatarDataHora, hojeISO, somarDias, tempoRelativo } from '@/lib/datas'
import { plural } from '@/lib/texto'

type TipoDialogo = 'coleta' | 'resultado' | 'tratamento' | 'dose' | 'reinicio' | 'seguimento' | 'parceria' | 'encerrar' | 'anotar' | null

/** Rótulo curto do botão na linha da pendência (a linha já descreve o que fazer). */
const ROTULO_NA_LINHA: Partial<Record<Exclude<TipoDialogo, null>, string>> = {
  coleta: 'Registrar coleta',
  resultado: 'Registrar resultado',
  seguimento: 'Registrar VDRL',
}

/** Diálogo que resolve cada tipo de pendência: o botão fica na própria linha da pendência. */
const ACAO_DA_PENDENCIA: Partial<Record<TipoPendencia, Exclude<TipoDialogo, null>>> = {
  coleta: 'coleta',
  resultado: 'resultado',
  inicio_tratamento: 'tratamento',
  dose: 'dose',
  reinicio: 'reinicio',
  vdrl: 'seguimento',
}

const TITULOS_VDRL = ['Não reagente', '1:1', '1:2', '1:4', '1:8', '1:16', '1:32', '1:64', '1:128', '1:256']
const idLocal = () => Math.random().toString(36).slice(2, 10)

/** Campo que recebe a mensagem de validação, para o erro aparecer junto dele (e não no topo do diálogo). */
type CampoErro = 'data' | 'resultado' | 'titulo' | 'texto' | 'desfecho'
type ErroCampo = { campo: CampoErro; mensagem: string }

function DialogoAcao({ tipo, detalhe, aoFechar }: { tipo: TipoDialogo; detalhe: CasoDetalhe; aoFechar: () => void }) {
  const { caso } = detalhe
  const executar = useAcaoCaso(caso.id)
  const desfazer = useDesfazerRegistroCaso()
  const toast = useToast()
  const hoje = hojeISO()
  const esquemaInicial = caso.tratamento?.esquema ?? tratamentoPadrao(caso.agravo).esquema
  const [data, setData] = useState(hoje)
  const [resultado, setResultado] = useState<'confirmado' | 'descartado'>()
  const [titulo, setTitulo] = useState('')
  const [esquema, setEsquema] = useState(esquemaInicial)
  const [texto, setTexto] = useState('')
  const [desfecho, setDesfecho] = useState<TipoDesfecho | ''>('')
  const [erro, setErro] = useState<ErroCampo>()
  const proximaDose = caso.tratamento?.doses.find((d) => !d.aplicadaEm)
  const ultimaDose = ultimaDoseAplicada(caso)
  const intervaloDoses = useParametros().data?.intervaloDoseSifilisDias
  /** Dias entre a última dose aplicada e a data escolhida, para avisar antes de enviar (PCDT IST: máximo 14). */
  const intervalo = ultimaDose?.aplicadaEm && data ? diasEntre(ultimaDose.aplicadaEm, data) : 0
  /** Esquema semanal: primeira data em que a próxima dose pode ser registrada. */
  const proximaDoseAPartirDe = ultimaDose?.aplicadaEm ? somarDias(ultimaDose.aplicadaEm, INTERVALO_MINIMO_DOSES_DIAS) : undefined
  /** Ainda não deu o intervalo mínimo até hoje: não há data válida para registrar a dose. */
  const doseAntesDoTempo = tipo === 'dose' && proximaDoseAPartirDe !== undefined && proximaDoseAPartirDe > hoje
  const alterado = data !== hoje || Boolean(resultado || titulo || texto.trim() || desfecho) || esquema !== esquemaInicial
  const erroDe = (campo: CampoErro) => (erro?.campo === campo ? erro.mensagem : undefined)
  const limparErro = () => setErro(undefined)

  const configuracao: Record<Exclude<TipoDialogo, null>, { titulo: string; rotulo: string; sucesso: string; montar: () => AcaoCaso | ErroCampo }> = {
    coleta: {
      titulo: `Registrar coleta: ${caso.confirmatorio.exame}`,
      rotulo: 'Registrar coleta',
      sucesso: 'Coleta registrada.',
      montar: () => ({ tipo: 'registrar_coleta', data }),
    },
    resultado: {
      titulo: `Registrar resultado: ${caso.confirmatorio.exame}`,
      rotulo: 'Salvar resultado',
      sucesso: 'Resultado registrado.',
      montar: () =>
        !resultado
          ? { campo: 'resultado', mensagem: 'Selecione o resultado.' }
          : caso.agravo === 'sifilis' && resultado === 'confirmado' && !titulo
            ? { campo: 'titulo', mensagem: 'Informe a titulação do VDRL (necessária para o seguimento).' }
            : { tipo: 'registrar_resultado', data, resultado, titulo: titulo || undefined },
    },
    tratamento: {
      titulo: caso.agravo === 'sifilis' ? 'Iniciar tratamento (1ª dose)' : 'Registrar início do tratamento ou vinculação',
      rotulo: 'Registrar início',
      sucesso: caso.agravo === 'sifilis' ? '1ª dose registrada.' : 'Início do tratamento registrado.',
      montar: () =>
        caso.tratamento && caso.tratamento.doses.length > 0 && !caso.tratamento.iniciadoEm
          ? { tipo: 'aplicar_dose', numero: 1, data }
          : { tipo: 'iniciar_tratamento', data, esquema },
    },
    dose: {
      titulo: `Aplicar ${proximaDose?.numero}ª dose`,
      rotulo: 'Registrar aplicação',
      sucesso: `${proximaDose?.numero}ª dose registrada.`,
      montar: () =>
        ultimaDose && intervalo < INTERVALO_MINIMO_DOSES_DIAS
          ? {
              campo: 'data',
              mensagem: `A ${proximaDose?.numero}ª dose só pode ser aplicada ${INTERVALO_MINIMO_DOSES_DIAS} dias depois da ${ultimaDose.numero}ª, a partir de ${formatarData(proximaDoseAPartirDe)}.`,
            }
          : intervalo > INTERVALO_MAXIMO_DOSES_DIAS
          ? {
              campo: 'data',
              mensagem: `${intervalo} dias desde a ${ultimaDose!.numero}ª dose (máximo ${INTERVALO_MAXIMO_DOSES_DIAS}). Nessa data, o esquema precisa ser reiniciado.`,
            }
          : { tipo: 'aplicar_dose', numero: proximaDose!.numero, data },
    },
    reinicio: {
      titulo: 'Reiniciar o esquema',
      rotulo: 'Registrar nova 1ª dose',
      sucesso: 'Esquema reiniciado: 1ª dose registrada.',
      montar: () =>
        intervalo <= INTERVALO_MAXIMO_DOSES_DIAS
          ? {
              campo: 'data',
              mensagem: `Nessa data ainda faltam ${INTERVALO_MAXIMO_DOSES_DIAS} dias ou menos desde a ${ultimaDose?.numero}ª dose: aplique a dose seguinte.`,
            }
          : { tipo: 'reiniciar_esquema', data },
    },
    seguimento: {
      titulo: 'Registrar VDRL de seguimento',
      rotulo: 'Salvar exame',
      sucesso: 'Exame de seguimento registrado.',
      montar: () =>
        !titulo ? { campo: 'titulo', mensagem: 'Selecione o resultado.' } : { tipo: 'registrar_seguimento', id: idLocal(), data, exame: 'VDRL', resultado: titulo },
    },
    parceria: {
      titulo: 'Adicionar parceria sexual',
      rotulo: 'Adicionar',
      sucesso: 'Parceria adicionada.',
      montar: () =>
        texto.trim().length < 2
          ? { campo: 'texto', mensagem: 'Informe um nome ou identificação.' }
          : !identificacaoValida(texto)
            ? { campo: 'texto', mensagem: 'Use só letras, números e espaço.' }
            : { tipo: 'adicionar_parceria', id: idLocal(), nome: texto.trim() },
    },
    encerrar: {
      titulo: 'Encerrar caso',
      rotulo: 'Encerrar caso',
      sucesso: 'Caso encerrado.',
      montar: () =>
        !desfecho ? { campo: 'desfecho', mensagem: 'Selecione o desfecho.' } : { tipo: 'encerrar', desfecho: { tipo: desfecho, data, observacao: texto || undefined } },
    },
    anotar: {
      titulo: 'Nova anotação',
      rotulo: 'Salvar anotação',
      sucesso: 'Anotação salva.',
      montar: () =>
        texto.trim().length < 3 ? { campo: 'texto', mensagem: 'Escreva a anotação.' } : { tipo: 'anotar', id: idLocal(), data: agoraISO(), autorId: '', texto: texto.trim() },
    },
  }

  if (!tipo) return <Dialog aberto={false} aoFechar={aoFechar} titulo="" />
  const cfg = configuracao[tipo]

  const salvar = async () => {
    if (tipo !== 'parceria' && tipo !== 'anotar' && !data) {
      setErro({ campo: 'data', mensagem: `Informe uma data válida, de ${formatarData(caso.abertoEm)} até hoje (dd/mm/aaaa).` })
      return
    }
    const acao = cfg.montar()
    if ('campo' in acao) {
      setErro(acao)
      return
    }
    try {
      await executar.mutateAsync(acao)
      // Desfazer logo depois de salvar (Nielsen 3): corrige data ou registro errado sem procurar no histórico.
      const registro = registroDaAcao(caso, acao)
      toast.sucesso(
        cfg.sucesso,
        registro
          ? {
              rotulo: 'Desfazer',
              aoClicar: () =>
                desfazer(caso.id, registro).then(
                  () => toast.info(`Desfeito: ${descreverRegistro(registro)}.`),
                  (e) => toast.erro(e),
                ),
            }
          : undefined,
      )
      aoFechar()
    } catch (e) {
      toast.erro(e)
    }
  }

  const campoData = (
    <Field label="Data" obrigatorio erro={erroDe('data')}>
      <InputData
        value={data}
        max={hoje}
        min={tipo === 'dose' && proximaDoseAPartirDe ? proximaDoseAPartirDe : tipo === 'reinicio' && ultimaDose?.aplicadaEm ? ultimaDose.aplicadaEm : caso.abertoEm}
        onChange={(v) => {
          setData(v)
          if (erro?.campo === 'data') limparErro()
        }}
      />
    </Field>
  )

  let conteudo: ReactNode = null
  if (tipo === 'coleta') conteudo = campoData
  if (tipo === 'resultado')
    conteudo = (
      <>
        {campoData}
        <RadioCards
          legenda="Resultado"
          nome="resultado-conf"
          valor={resultado}
          onChange={(v) => {
            setResultado(v)
            limparErro()
          }}
          colunas={2}
          erro={erroDe('resultado')}
          opcoes={[
            { valor: 'confirmado', rotulo: 'Confirmado', descricao: 'Infecção confirmada', classeSelecionado: 'border-danger bg-danger-soft' },
            {
              valor: 'descartado',
              rotulo: 'Descartado',
              descricao: caso.tratamento?.iniciadoEm ? 'O caso segue aberto: há tratamento em curso.' : 'Encerra o caso automaticamente.',
              classeSelecionado: 'border-success bg-success-soft',
            },
          ]}
        />
        {caso.agravo === 'sifilis' && resultado === 'confirmado' && (
          <Field label="Titulação do VDRL" obrigatorio erro={erroDe('titulo')}>
            <Select
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value)
                limparErro()
              }}
            >
              <option value="">Selecione…</option>
              {TITULOS_VDRL.slice(1).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
        )}
      </>
    )
  if (tipo === 'tratamento')
    conteudo = (
      <>
        {campoData}
        {!(caso.tratamento && caso.tratamento.doses.length > 0) && (
          <Field label="Esquema ou conduta">
            <Input maxLength={LIMITE.esquema} value={esquema} onChange={(e) => setEsquema(e.target.value)} />
          </Field>
        )}
        {caso.agravo === 'sifilis' && (
          <Aviso tom="info">As próximas doses serão programadas com intervalo de 7 dias. Intervalo acima de 14 dias exige reiniciar o esquema.</Aviso>
        )}
      </>
    )
  if (tipo === 'dose')
    conteudo = doseAntesDoTempo ? (
      <Aviso tom="info">
        A {ultimaDose?.numero}ª dose foi em {formatarData(ultimaDose?.aplicadaEm)}. A {proximaDose?.numero}ª só pode ser aplicada{' '}
        {INTERVALO_MINIMO_DOSES_DIAS} dias depois, a partir de {formatarData(proximaDoseAPartirDe)}.
      </Aviso>
    ) : (
      <>
        <p className="text-sm text-muted">Prevista para {formatarData(proximaDose?.previstaEm)}.</p>
        {campoData}
      </>
    )
  if (tipo === 'reinicio')
    conteudo = (
      <>
        <p className="text-sm">
          A {ultimaDose?.numero}ª dose foi em {formatarData(ultimaDose?.aplicadaEm)}. Com mais de {INTERVALO_MAXIMO_DOSES_DIAS} dias sem a dose
          seguinte, o esquema recomeça (PCDT IST): esta é a nova 1ª dose
          {intervaloDoses ? `, e as outras duas ficam programadas a cada ${intervaloDoses} dias` : ''}. As doses anteriores continuam na
          evolução clínica.
        </p>
        {campoData}
      </>
    )
  if (tipo === 'seguimento')
    conteudo = (
      <>
        {campoData}
        <Field label="Resultado (titulação)" obrigatorio erro={erroDe('titulo')}>
          <Select
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value)
              limparErro()
            }}
          >
            <option value="">Selecione…</option>
            {TITULOS_VDRL.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
      </>
    )
  if (tipo === 'parceria')
    conteudo = (
      <Field label="Nome ou identificação" obrigatorio erro={erroDe('texto')}>
        <Input
          maxLength={LIMITE.nome}
          placeholder="Nome ou apelido, só o necessário para convocar"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            limparErro()
          }}
        />
      </Field>
    )
  if (tipo === 'encerrar')
    conteudo = (
      <>
        <Aviso tom="atencao">Depois de encerrado, o caso só recebe anotações. Se precisar, dá para reabri-lo pelo histórico.</Aviso>
        <Field label="Desfecho" obrigatorio erro={erroDe('desfecho')}>
          <Select
            value={desfecho}
            onChange={(e) => {
              setDesfecho(e.target.value as TipoDesfecho)
              limparErro()
            }}
          >
            <option value="">Selecione…</option>
            {Object.entries(DESFECHO_ROTULO)
              .filter(([v]) => v !== 'descartado')
              .map(([v, r]) => (
                <option key={v} value={v}>
                  {r}
                </option>
              ))}
          </Select>
        </Field>
        {campoData}
        <Field label="Observação">
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={LIMITE.observacao} />
        </Field>
      </>
    )
  if (tipo === 'anotar')
    conteudo = (
      <Field label="Anotação" obrigatorio erro={erroDe('texto')}>
        <Textarea
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            limparErro()
          }}
          maxLength={LIMITE.anotacao}
          placeholder="A equipe da UBS vê esta anotação. Escreva só o necessário para o cuidado."
        />
      </Field>
    )

  return (
    <Dialog
      aberto
      aoFechar={aoFechar}
      titulo={cfg.titulo}
      descricao={`${nomeDeExibicao(detalhe.pessoa)}, ${AGRAVO_ROTULO[caso.agravo]}`}
      alteracoesPendentes={alterado}
      rodape={
        <>
          <Button variante="secundario" onClick={aoFechar}>
            {doseAntesDoTempo ? 'Fechar' : 'Cancelar'}
          </Button>
          {!doseAntesDoTempo && (
            <Button variante={tipo === 'encerrar' ? 'perigo' : 'primario'} onClick={salvar} carregando={executar.isPending}>
              {cfg.rotulo}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">{conteudo}</div>
    </Dialog>
  )
}

function textoFicha(d: CasoDetalhe): string {
  const p = d.pessoaCompleta
  const linhas = [
    `Agravo: ${d.notificacao ? AGRAVO_NOTIFICACAO_ROTULO[d.notificacao.agravoNotificacao] : AGRAVO_ROTULO[d.caso.agravo]}`,
    `Nome: ${p.nome}`,
    ...(p.nomeSocial ? [`Nome social: ${p.nomeSocial}`] : []),
    `Nascimento: ${formatarData(p.dataNascimento)}`,
    `Sexo: ${SEXO_ROTULO[p.sexo]}`,
    `CNS: ${formatarCns(p.cns)}`,
    `CPF: ${formatarCpf(p.cpf)}`,
    `Nome da mãe: ${p.nomeMae ?? 'não informado'}`,
    `Raça/cor: ${RACA_ROTULO[p.racaCor]}`,
    `Escolaridade: ${ESCOLARIDADE_ROTULO[p.escolaridade]}`,
    `Endereço: ${enderecoDeExibicao(p)}`,
    `Data do teste rápido: ${formatarData(d.caso.abertoEm)}`,
    `Confirmatório: ${d.caso.confirmatorio.exame} ${d.caso.confirmatorio.resultado ?? 'pendente'} ${d.caso.confirmatorio.titulo ?? ''}`.trim(),
  ]
  if (d.caso.gestante) linhas.push(`Gestante, DUM: ${formatarData(p.dum)}`)
  if (d.caso.tratamento?.iniciadoEm) linhas.push(`Tratamento: ${d.caso.tratamento.esquema}, início em ${formatarData(d.caso.tratamento.iniciadoEm)}`)
  return linhas.join('\n')
}

function CartaoNotificacao({ d }: { d: CasoDetalhe }) {
  const podeEnviar = usePode('notificacao.enviar')
  const podeCompletarCadastro = usePode('pessoa.editar')
  const marcar = useMarcarEnviada()
  const toast = useToast()
  const [aberto, setAberto] = useState(false)
  const [protocolo, setProtocolo] = useState('')
  const [erroProtocolo, setErroProtocolo] = useState<string>()
  const n = d.notificacao
  const c = d.completude
  const faltando = c.campos.filter((x) => !x.ok && x.obrigatorio)
  return (
    <Card aria-labelledby="t-notif">
      <CardHeader id="t-notif" titulo="Notificação compulsória" nivel={2} />
      <CardBody className="flex flex-col gap-4">
        {!n ? (
          <p className="text-sm text-muted">
            Ainda não notificável.{' '}
            {d.caso.agravo === 'sifilis' ? 'Sífilis adquirida é notificada após a confirmação.' : 'Notificar após a confirmação diagnóstica.'}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{AGRAVO_NOTIFICACAO_ROTULO[n.agravoNotificacao]}</span>
              {n.status === 'enviada' ? (
                <Badge tom="sucesso" icone={ICONE.ok}>
                  Enviada {formatarData(n.enviadaEm?.slice(0, 10))}
                </Badge>
              ) : (
                <PrazoBadge prazo={n.prazo} diasRestantes={Math.round((Date.parse(n.prazo) - Date.parse(hojeISO())) / 86400000)} />
              )}
            </div>
            <p className="-mt-2 text-sm text-muted">Destino: {DESTINO_ROTULO[n.destino]}{n.protocolo ? `, protocolo ${n.protocolo}` : ''}</p>
          </>
        )}
        {/* Resumo: o percentual e só o que falta. A lista completa fica recolhida. */}
        <p className="text-sm">
          <span className="font-bold">Ficha {c.percentual}% completa</span>
          {faltando.length > 0 ? (
            <span className="block text-danger">Falta: {faltando.map((x) => x.rotulo).join(', ')}</span>
          ) : (
            <span className="block text-muted">Campos obrigatórios completos.</span>
          )}
        </p>
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-bold text-primary">Ver todos os campos</summary>
        <ul className="mt-1 flex flex-col gap-1 text-sm">
          {c.campos.map((campo) => (
            <li key={campo.campo} className="flex items-center gap-2">
              {campo.ok ? (
                <ICONE.ok className="size-4 shrink-0 text-success" aria-hidden />
              ) : campo.obrigatorio ? (
                <XCircle className="size-4 shrink-0 text-danger" aria-hidden />
              ) : (
                <ICONE.atencao className="size-4 shrink-0 text-warning" aria-hidden />
              )}
              <span className={campo.ok ? '' : 'font-bold'}>{campo.rotulo}</span>
              <span className="sr-only">
                {campo.ok ? ' preenchido' : campo.obrigatorio ? ' obrigatório, faltando' : campo.ignorado ? ' não informado pela pessoa' : ' não preenchido'}
              </span>
              {!campo.ok && campo.ignorado && <span className="text-muted">(não informado)</span>}
            </li>
          ))}
        </ul>
        </details>
        <div className="flex flex-wrap gap-2">
          {c.percentual < 100 && podeCompletarCadastro && (
            <LinkButton to={`/pessoas/${d.pessoa.id}/editar`} variante="secundario" tamanho="sm" icone={UserPlus}>
              Completar cadastro
            </LinkButton>
          )}
          <Button
            variante="secundario"
            tamanho="sm"
            icone={ClipboardCopy}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(textoFicha(d))
                toast.sucesso('Dados copiados. Cole na ficha do Sentinela ou no e-mail.')
              } catch {
                toast.erro('Não foi possível copiar. Verifique a permissão do navegador.')
              }
            }}
          >
            Copiar dados da ficha
          </Button>
          {n && n.status === 'pendente' && podeEnviar && (
            <Button tamanho="sm" icone={ICONE.notificacoes} onClick={() => setAberto(true)} disabled={!c.pronta}>
              Registrar envio
            </Button>
          )}
        </div>
      </CardBody>
      <Dialog
        aberto={aberto}
        aoFechar={() => setAberto(false)}
        alteracoesPendentes={protocolo.trim() !== ''}
        titulo="Registrar envio da notificação"
        descricao={n ? DESTINO_ROTULO[n.destino] : undefined}
        rodape={
          <>
            <Button variante="secundario" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button
              carregando={marcar.isPending}
              onClick={async () => {
                if (n?.destino === 'sentinela' && protocolo.trim() && !protocoloValido(protocolo)) {
                  setErroProtocolo('Use só letras, números e hífen, como aparece no Sentinela.')
                  return
                }
                try {
                  await marcar.mutateAsync({ id: n!.id, protocolo: protocolo.trim() })
                  toast.sucesso('Envio registrado.')
                  setAberto(false)
                } catch (e) {
                  toast.erro(e)
                }
              }}
            >
              Confirmar envio
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Aviso tom="info">
            {n?.destino === 'sentinela'
              ? 'Faça a notificação no Sentinela e informe abaixo o número gerado.'
              : 'Envie a ficha editável por e-mail à DVS e informe abaixo a data e o assunto do e-mail.'}
          </Aviso>
          <Field label={n?.destino === 'sentinela' ? 'Número da notificação no Sentinela' : 'Identificação do e-mail enviado'} erro={erroProtocolo}>
            <Input
              maxLength={n?.destino === 'sentinela' ? LIMITE.protocolo : LIMITE.assuntoEmail}
              value={protocolo}
              onChange={(e) => {
                setProtocolo(e.target.value)
                setErroProtocolo(undefined)
              }}
            />
          </Field>
        </div>
      </Dialog>
    </Card>
  )
}

/** Título do VDRL a partir do número de diluições (0 = não reagente). */
const tituloDeDiluicoes = (v: number) => (v <= 0 ? 'NR' : `1:${2 ** (v - 1)}`)

/**
 * Evolução sorológica (sífilis): o título do VDRL em cada exame, em diluições. A linha de meta marca
 * 2 diluições abaixo do título inicial (resposta adequada, PCDT IST). Tem alternativa em tabela.
 */
function EvolucaoSorologica({ d }: { d: CasoDetalhe }) {
  const curva = curvaSorologica(d.caso)
  if (curva.length === 0) return null
  const inicial = curva[0].diluicoes
  return (
    <div className="mb-6 border-b border-border pb-6">
      <GraficoBarras
        titulo="Titulação do VDRL ao longo do tempo (quanto mais baixa, melhor)"
        dados={curva.map((p) => ({ rotulo: formatarData(p.data), valor: p.diluicoes, detalhe: p.resultado }))}
        formatar={tituloDeDiluicoes}
        referencia={d.caso.tratamento?.iniciadoEm && inicial > 2 ? { valor: inicial - 2, rotulo: `Meta: ${tituloDeDiluicoes(inicial - 2)} ou menos` } : undefined}
        altura={200}
        dominioMax={Math.max(...curva.map((p) => p.diluicoes), 3)}
      />
      {d.respostaSorologica && (
        <p className="mt-2 text-sm">
          <span className="font-bold">Leitura: </span>
          {d.respostaSorologica === 'adequada'
            ? 'queda de 2 diluições ou mais desde o início, resposta adequada ao tratamento.'
            : d.respostaSorologica === 'atencao'
              ? 'o título subiu ou não caiu em 6 meses: investigar falha de tratamento ou reinfecção.'
              : 'ainda sem exames suficientes para avaliar a resposta ao tratamento.'}
        </p>
      )}
    </div>
  )
}

/** Quem pode ver a evolução clínica deste caso, como cada perfil a vê, e quem já a abriu (auditoria). */
function QuemVe({ d }: { d: CasoDetalhe }) {
  const sessao = useSessaoAtiva()
  const ubs = sessao.ubs?.nome ?? 'UBS'
  const visoes: { perfil: string; ve: boolean; como: string }[] = [
    { perfil: `Enfermagem e gestão da ${ubs}`, ve: true, como: 'Evolução completa, com exames, doses e anotações. Podem registrar e desfazer.' },
    { perfil: 'Agente comunitário de saúde', ve: false, como: 'Só que a pessoa precisa voltar à UBS, com endereço e telefone. Sem diagnóstico.' },
    { perfil: 'Equipe e gestão de outras UBS', ve: false, como: 'Nada do caso. A gestão vê só números agregados, nos indicadores da rede. Sem nome.' },
    { perfil: 'Administração do sistema', ve: false, como: 'Nada do caso. Vê apenas a trilha de auditoria.' },
  ]
  return (
    <Card aria-labelledby="t-quem">
      <CardHeader id="t-quem" titulo="Quem vê esta evolução" nivel={2} />
      <CardBody className="flex flex-col gap-3 text-sm">
        <p>
          Você vê como <span className="font-bold">{sessao.usuario.nome}</span>, {perfilELotacao(sessao)}. Esta abertura ficou na
          auditoria.
        </p>
        {/* Recolhido: é consulta eventual, não tarefa do atendimento. */}
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold text-primary">Ver quem mais vê e os acessos recentes</summary>
        <ul className="mt-2 flex flex-col gap-2">
          {visoes.map((v) => (
            <li key={v.perfil} className="flex gap-2">
              {v.ve ? <Eye className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <EyeOff className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
              <span>
                <span className="font-bold">{v.perfil}</span>
                <span className="sr-only">{v.ve ? ': vê a evolução clínica.' : ': não vê a evolução clínica.'}</span>
                <span className="block text-muted">{v.como}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="border-t border-border pt-3">
          <h3 className="mb-2 font-bold">Acessos e registros recentes</h3>
          <ul className="flex flex-col divide-y divide-border">
            {d.acessos.map((a, i) => (
              <li key={`${a.data}-${i}`} className="py-2">
                <p>
                  <span className="font-bold">{a.usuarioNome}</span>
                  {a.perfil && <span className="text-muted">, {PERFIL_ROTULO[a.perfil]}</span>}
                </p>
                <p className="text-muted">
                  {a.descricao}, <time dateTime={a.data}>{tempoRelativo(a.data)}</time>
                </p>
              </li>
            ))}
          </ul>
        </div>
        </details>
      </CardBody>
    </Card>
  )
}

/**
 * Itens do histórico. Registros que podem ser desfeitos agora (do mais recente para trás) ganham um
 * "Desfazer" discreto: é assim que se corrige uma data ou um registro feito por engano.
 */
function linhaDoTempo(d: CasoDetalhe, botaoDesfazer?: (r: RegistroDesfazivel) => ReactNode): ItemLinhaDoTempo[] {
  const { caso } = d
  const desfazer = (r: RegistroDesfazivel) => (botaoDesfazer && !motivoParaNaoDesfazer(caso, r) ? botaoDesfazer(r) : undefined)
  const itens: (ItemLinhaDoTempo & { ordem: string })[] = [
    { id: 'abertura', ordem: caso.abertoEm, data: formatarData(caso.abertoEm), icone: ICONE.novaTestagem, tom: 'perigo', titulo: 'Teste rápido reagente, caso aberto', descricao: <Link className="text-primary hover:underline" to={`/testagens/${caso.testagemId}`}>Ver testagem</Link> },
  ]
  const c = caso.confirmatorio
  if (c.coletadoEm) itens.push({ id: 'coleta', ordem: c.coletadoEm, data: formatarData(c.coletadoEm), icone: ICONE.confirmatorio, titulo: `Coleta: ${c.exame}`, acao: desfazer({ tipo: 'coleta' }) })
  if (c.resultadoEm && !c.dispensado)
    itens.push({ id: 'res', ordem: c.resultadoEm, data: formatarData(c.resultadoEm), icone: ICONE.confirmatorio, tom: c.resultado === 'confirmado' ? 'perigo' : 'sucesso', titulo: `Resultado: ${c.resultado === 'confirmado' ? 'confirmado' : 'descartado'}${c.titulo ? ` (${c.titulo})` : ''}`, acao: desfazer({ tipo: 'resultado' }) })
  if (caso.tratamento?.iniciadoEm && caso.tratamento.doses.length === 0)
    itens.push({ id: 'trat', ordem: caso.tratamento.iniciadoEm, data: formatarData(caso.tratamento.iniciadoEm), icone: ICONE.tratamento, tom: 'primario', titulo: 'Tratamento iniciado', descricao: caso.tratamento.esquema, acao: desfazer({ tipo: 'tratamento' }) })
  for (const [i, esquema] of (caso.tratamento?.interrompidos ?? []).entries()) {
    for (const dose of esquema.doses)
      if (dose.aplicadaEm) itens.push({ id: `int${i}-dose${dose.numero}`, ordem: dose.aplicadaEm, data: formatarData(dose.aplicadaEm), icone: ICONE.tratamento, titulo: `${dose.numero}ª dose aplicada (esquema interrompido)` })
    const ultima = esquema.doses.filter((x) => x.aplicadaEm).at(-1)
    const ehUltimoReinicio = i === caso.tratamento!.interrompidos!.length - 1
    itens.push({
      id: `reinicio${i}`,
      ordem: `${esquema.reiniciadoEm}~`,
      data: formatarData(esquema.reiniciadoEm),
      icone: RotateCcw,
      tom: 'atencao',
      titulo: 'Esquema reiniciado',
      descricao: ultima?.aplicadaEm ? `${diasEntre(ultima.aplicadaEm, esquema.reiniciadoEm)} dias desde a ${ultima.numero}ª dose (máximo ${INTERVALO_MAXIMO_DOSES_DIAS}).` : undefined,
      acao: ehUltimoReinicio ? desfazer({ tipo: 'reinicio' }) : undefined,
    })
  }
  for (const dose of caso.tratamento?.doses ?? [])
    if (dose.aplicadaEm) itens.push({ id: `dose${dose.numero}`, ordem: dose.aplicadaEm, data: formatarData(dose.aplicadaEm), icone: ICONE.tratamento, tom: 'primario', titulo: `${dose.numero}ª dose aplicada`, acao: desfazer({ tipo: 'dose', numero: dose.numero }) })
  for (const s of caso.seguimento.filter((x) => !x.id.endsWith('-base')))
    itens.push({ id: s.id, ordem: s.data, data: formatarData(s.data), icone: ICONE.seguimento, titulo: `${s.exame}: ${s.resultado}`, acao: desfazer({ tipo: 'seguimento', id: s.id }) })
  if (d.notificacao?.enviadaEm)
    itens.push({ id: 'notif', ordem: d.notificacao.enviadaEm, data: formatarDataHora(d.notificacao.enviadaEm), icone: ICONE.notificacoes, tom: 'sucesso', titulo: 'Notificação enviada', descricao: d.notificacao.protocolo })
  for (const t of d.tarefas)
    for (const tent of t.tentativas)
      itens.push({ id: tent.id, ordem: tent.data, data: formatarData(tent.data), icone: ICONE.buscaAtiva, tom: 'atencao', titulo: `Busca ativa (${tent.meio}): ${RESULTADO_TENTATIVA_ROTULO[tent.resultado].toLowerCase()}`, descricao: tent.observacao })
  for (const a of caso.anotacoes)
    itens.push({ id: a.id, ordem: a.data, data: formatarDataHora(a.data), icone: MessageSquarePlus, titulo: 'Anotação', descricao: <>{a.texto}<span className="block">{d.nomes[a.autorId] ?? ''}</span></> })
  if (caso.desfecho)
    itens.push({ id: 'desfecho', ordem: caso.desfecho.data, data: formatarData(caso.desfecho.data), icone: ICONE.ok, tom: 'sucesso', titulo: `Encerrado: ${DESFECHO_ROTULO[caso.desfecho.tipo]}`, descricao: caso.desfecho.observacao, acao: desfazer({ tipo: 'desfecho' }) })
  return itens.sort((a, b) => b.ordem.localeCompare(a.ordem))
}

export default function CasoDetalhePage() {
  const { id } = useParams()
  const { data, isLoading, error } = useCaso(id)
  const podeEditar = usePode('caso.editar')
  const podeEnviarNotificacao = usePode('notificacao.enviar')
  const [dialogo, setDialogo] = useState<TipoDialogo>(null)
  const [aDesfazer, setADesfazer] = useState<RegistroDesfazivel | null>(null)
  const [desfazendo, setDesfazendo] = useState(false)
  const executar = useAcaoCaso(id ?? '')
  const desfazer = useDesfazerRegistroCaso()
  const toast = useToast()

  if (isLoading) return <Carregando />
  if (error || !data)
    return (
      <EstadoErro
        erro={error}
        saidas={[
          { rotulo: 'Voltar ao seguimento', para: '/seguimento' },
          { rotulo: 'Buscar pessoa', para: '/pessoas' },
        ]}
      />
    )
  const { caso, status, pessoa } = data
  const encerrado = status === 'encerrado'
  const c = caso.confirmatorio
  const t = caso.tratamento
  const sifilis = caso.agravo === 'sifilis'

  const { etapas, atual } = etapasDoCaso(caso.agravo, status)

  // Ações contextuais: só aparecem quando fazem sentido (reconhecer em vez de lembrar).
  const acoes: { tipo: Exclude<TipoDialogo, null>; rotulo: string; primaria?: boolean }[] = []
  if (!encerrado) {
    if (!c.dispensado && !c.coletadoEm) acoes.push({ tipo: 'coleta', rotulo: 'Registrar coleta do confirmatório', primaria: true })
    if (c.coletadoEm && !c.resultado) acoes.push({ tipo: 'resultado', rotulo: 'Registrar resultado', primaria: true })
    const precisaTratar = c.resultado === 'confirmado' || (sifilis && caso.gestante)
    if (precisaTratar && !t?.iniciadoEm) acoes.push({ tipo: 'tratamento', rotulo: sifilis ? 'Aplicar 1ª dose' : 'Registrar início do tratamento', primaria: true })
    // Mais de 14 dias sem a dose seguinte: a dose não vale mais, a ação passa a ser reiniciar o esquema.
    if (t?.iniciadoEm && esquemaInterrompido(caso, hojeISO())) acoes.push({ tipo: 'reinicio', rotulo: 'Reiniciar esquema', primaria: true })
    else if (t?.iniciadoEm && t.doses.some((d) => !d.aplicadaEm)) acoes.push({ tipo: 'dose', rotulo: `Aplicar ${t.doses.find((d) => !d.aplicadaEm)!.numero}ª dose`, primaria: true })
    if (sifilis && t?.iniciadoEm) acoes.push({ tipo: 'seguimento', rotulo: 'Registrar VDRL de seguimento' })
    if (sifilis) acoes.push({ tipo: 'parceria', rotulo: 'Adicionar parceria' })
  }
  acoes.push({ tipo: 'anotar', rotulo: 'Anotar' })
  if (!encerrado) acoes.push({ tipo: 'encerrar', rotulo: 'Encerrar caso' })
  // Cada pendência leva o botão que a resolve. As pendências já vêm na ordem de urgência (compararUrgencia),
  // então a ação primária (uma só, pregnância) é a da primeira pendência que tem ação: a mais urgente, não a
  // primeira na ordem do cuidado. O que não resolve pendência (anotar, encerrar...) fica em "Outras ações".
  const acaoPorTipo = new Map(acoes.map((a) => [a.tipo, a]))
  // Quem não envia a notificação não a vê como tarefa sua: ela aparece em cinza, como algo que aguarda a gestão.
  const pendencias = podeEnviarNotificacao ? data.pendencias : data.pendencias.filter((p) => p.tipo !== 'notificacao')
  const notificacaoComAGestao = !podeEnviarNotificacao && data.pendencias.some((p) => p.tipo === 'notificacao')
  const linhas = pendencias.map((p) => {
    const tipo = p.tipo === 'parceria' ? (caso.parcerias.length === 0 ? 'parceria' : undefined) : ACAO_DA_PENDENCIA[p.tipo]
    return { p, acao: tipo ? acaoPorTipo.get(tipo) : undefined }
  })
  const primaria = linhas.find((l) => l.acao)?.acao?.tipo ?? acoes.find((a) => a.primaria)?.tipo
  const naLinha = new Set(linhas.map((l) => l.acao?.tipo))
  const outrasAcoes = acoes.filter((a) => !naLinha.has(a.tipo))
  const podeReabrir = encerrado && !motivoParaNaoDesfazer(caso, { tipo: 'desfecho' })

  const botaoDesfazer = (r: RegistroDesfazivel) => (
    <button
      type="button"
      onClick={() => setADesfazer(r)}
      className="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-sm font-bold text-primary hover:bg-primary-soft"
    >
      <Undo2 className="size-4" aria-hidden />
      {r.tipo === 'desfecho' ? 'Reabrir caso' : 'Desfazer'}
      <span className="sr-only"> {descreverRegistro(r)}</span>
    </button>
  )

  return (
    <>
      <PageHeader
        titulo={nomeDeExibicao(pessoa)}
        tituloAba={`Caso de ${AGRAVO_ROTULO[caso.agravo]}`}
        trilha={[{ rotulo: 'Seguimento', para: '/seguimento' }, { rotulo: `Caso de ${AGRAVO_ROTULO[caso.agravo]}` }]}
        descricao={
          <span className="flex flex-wrap items-center gap-2">
            <AgravoBadge agravo={caso.agravo} completo />
            {caso.gestante && <GestanteBadge />}
            <span>aberto em {formatarData(caso.abertoEm)}</span>
          </span>
        }
        acoes={
          <LinkButton to={`/pessoas/${pessoa.id}`} variante="secundario" icone={ICONE.pessoas}>
            Ver pessoa
          </LinkButton>
        }
      />

      <div className="mb-6">
        <FitaDoCaso etapas={etapas} atual={atual} vencida={data.pendencias.some((p) => p.vencida)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <Card aria-labelledby="t-prox">
            <CardHeader id="t-prox" titulo="Próximas ações" />
            <CardBody className="flex flex-col gap-4">
              {pendencias.length === 0 ? (
                <Aviso tom="sucesso">{encerrado ? 'Caso encerrado.' : 'Nenhuma pendência no momento.'}</Aviso>
              ) : (
                <ul className="flex flex-col gap-2">
                  {linhas.map(({ p, acao }) => {
                    const link = p.tipo === 'parceria' ? { href: '#t-parc', rotulo: 'Ver parcerias' } : p.tipo === 'notificacao' ? { href: '#t-notif', rotulo: 'Ver ficha' } : undefined
                    return (
                      <li key={p.chave} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border p-3">
                        <span className="min-w-0 flex-1 basis-48">
                          <span className="block font-bold">{p.descricao}</span>
                          <span className="mt-1 flex">
                            <PrazoBadge prazo={p.prazo} diasRestantes={p.diasRestantes} comData />
                          </span>
                        </span>
                        {podeEditar && acao ? (
                          <Button variante={acao.tipo === primaria ? 'primario' : 'secundario'} onClick={() => setDialogo(acao.tipo)} className="w-full sm:w-auto">
                            {ROTULO_NA_LINHA[acao.tipo] ?? acao.rotulo}
                          </Button>
                        ) : link ? (
                          <a href={link.href} className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-bold text-primary hover:bg-primary-soft">
                            {link.rotulo}
                          </a>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
              {notificacaoComAGestao && (
                <p className="text-sm text-muted">
                  Notificação compulsória: aguarda envio pela gestão da UBS.{' '}
                  <a href="#t-notif" className="font-bold text-primary hover:underline">
                    Ver ficha
                  </a>
                </p>
              )}
              {data.tarefas.some((tf) => tf.status === 'aberta') && (
                <p className="text-sm">
                  <span className="font-bold">Na busca ativa: </span>
                  {data.tarefas
                    .filter((tf) => tf.status === 'aberta')
                    .map((tf) => `${tf.motivo} (${plural(tf.tentativas.length, 'tentativa')})`)
                    .join('; ')}
                  .{' '}
                  <Link to="/busca-ativa" className="font-bold text-primary hover:underline">
                    Ir para busca ativa
                  </Link>
                </p>
              )}
              {podeEditar && (outrasAcoes.length > 0 || podeReabrir) && (
                <div className="flex flex-col gap-2 border-t border-border pt-4">
                  <p className="text-sm text-muted">Outras ações</p>
                  <div className="flex flex-wrap gap-2">
                    {podeReabrir && (
                      <Button variante="secundario" icone={RotateCcw} onClick={() => setADesfazer({ tipo: 'desfecho' })}>
                        Reabrir caso
                      </Button>
                    )}
                    {outrasAcoes.map((a) => (
                      <Button
                        key={a.tipo}
                        variante={a.tipo === primaria ? 'primario' : a.tipo === 'encerrar' || a.tipo === 'anotar' ? 'fantasma' : 'secundario'}
                        onClick={() => setDialogo(a.tipo)}
                      >
                        {a.rotulo}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card aria-labelledby="t-conf">
              <CardHeader id="t-conf" titulo="Confirmação diagnóstica" nivel={2} />
              <CardBody>
                <DescricaoLista
                  colunas={1}
                  itens={[
                    { rotulo: 'Exame', valor: c.exame },
                    { rotulo: 'Coleta', valor: c.dispensado ? 'Dispensada (fluxograma com dois TR)' : formatarData(c.coletadoEm) },
                    {
                      rotulo: 'Resultado',
                      valor: c.resultado ? (
                        <Badge tom={c.resultado === 'confirmado' ? 'perigo' : 'sucesso'}>
                          {c.resultado === 'confirmado' ? 'Confirmado' : 'Descartado'}
                          {c.titulo ? `, título ${c.titulo}` : ''}
                        </Badge>
                      ) : (
                        'Aguardando'
                      ),
                    },
                  ]}
                />
              </CardBody>
            </Card>

            <Card aria-labelledby="t-trat">
              <CardHeader id="t-trat" titulo="Tratamento" nivel={2} />
              <CardBody className="flex flex-col gap-3">
                {!t ? (
                  <p className="text-sm text-muted">Ainda não iniciado.</p>
                ) : (
                  <>
                    <p className="text-sm">{t.esquema}</p>
                    <p className="text-sm text-muted">
                      {t.local === 'ubs' ? 'Na UBS' : 'No serviço especializado'}, início em {formatarData(t.iniciadoEm)}
                    </p>
                    {t.interrompidos?.length ? (
                      <p className="text-sm text-muted">
                        Esquema reiniciado em {formatarData(t.interrompidos.at(-1)!.reiniciadoEm)} (mais de {INTERVALO_MAXIMO_DOSES_DIAS} dias entre doses).
                      </p>
                    ) : null}
                    {t.doses.length > 0 && (
                      <ol className="flex flex-col gap-1.5">
                        {t.doses.map((d) => (
                          <li key={d.numero} className="flex items-center gap-2 text-sm">
                            {d.aplicadaEm ? (
                              <ICONE.ok className="size-4 text-success" aria-hidden />
                            ) : (
                              <ICONE.aguardando className="size-4 text-muted" aria-hidden />
                            )}
                            <span className="font-bold">{d.numero}ª dose</span>
                            <span className="text-muted">
                              {d.aplicadaEm ? `aplicada em ${formatarData(d.aplicadaEm)}` : `prevista para ${formatarData(d.previstaEm)}`}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {data.respostaSorologica && (
                      <Badge
                        tom={data.respostaSorologica === 'adequada' ? 'sucesso' : data.respostaSorologica === 'atencao' ? 'perigo' : 'info'}
                        className="self-start"
                      >
                        Resposta sorológica:{' '}
                        {data.respostaSorologica === 'adequada' ? 'adequada' : data.respostaSorologica === 'atencao' ? 'investigar falha/reinfecção' : 'aguardando exames'}
                      </Badge>
                    )}
                  </>
                )}
              </CardBody>
            </Card>
          </div>

          {sifilis && (
            <Card aria-labelledby="t-parc">
              <CardHeader id="t-parc" titulo="Parcerias sexuais" />
              <CardBody>
                {caso.parcerias.length === 0 ? (
                  <p className="text-sm text-muted">Nenhuma parceria registrada.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {caso.parcerias.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
                        <span className="min-w-40 flex-1 font-bold">{p.nome}</span>
                        <Checkbox
                          label="Testada"
                          checked={p.testada}
                          disabled={!podeEditar || encerrado || executar.isPending}
                          onChange={(e) =>
                            executar.mutate(
                              { tipo: 'atualizar_parceria', id: p.id, testada: e.target.checked, tratada: p.tratada },
                              { onSuccess: () => toast.sucesso(`${p.nome}: ${e.target.checked ? 'marcada como testada' : 'desmarcada como testada'}.`), onError: (er) => toast.erro(er) },
                            )
                          }
                        />
                        <Checkbox
                          label="Tratada"
                          checked={p.tratada}
                          disabled={!podeEditar || encerrado || executar.isPending}
                          onChange={(e) =>
                            executar.mutate(
                              { tipo: 'atualizar_parceria', id: p.id, testada: p.testada || e.target.checked, tratada: e.target.checked },
                              { onSuccess: () => toast.sucesso(`${p.nome}: ${e.target.checked ? 'marcada como tratada' : 'desmarcada como tratada'}.`), onError: (er) => toast.erro(er) },
                            )
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}

          <Card aria-labelledby="t-hist">
            <CardHeader
              id="t-hist"
              titulo="Evolução clínica"
            />
            <CardBody>
              <EvolucaoSorologica d={data} />
              <LinhaDoTempo itens={linhaDoTempo(data, podeEditar ? botaoDesfazer : undefined)} />
            </CardBody>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <CartaoNotificacao d={data} />
          <QuemVe d={data} />
        </div>
      </div>
      {dialogo && <DialogoAcao key={dialogo} tipo={dialogo} detalhe={data} aoFechar={() => setDialogo(null)} />}
      <ConfirmDialog
        aberto={aDesfazer !== null}
        aoFechar={() => setADesfazer(null)}
        carregando={desfazendo}
        titulo={aDesfazer?.tipo === 'desfecho' ? 'Reabrir o caso?' : `Desfazer ${aDesfazer ? descreverRegistro(aDesfazer) : ''}?`}
        rotuloConfirmar={aDesfazer?.tipo === 'desfecho' ? 'Reabrir caso' : 'Desfazer'}
        mensagem={
          aDesfazer?.tipo === 'desfecho'
            ? 'O caso volta para o seguimento, com os prazos e pendências da etapa em que estava.'
            : 'O caso volta para a etapa anterior. Se o registro estava errado, registre de novo com os dados certos. A correção fica na auditoria.'
        }
        aoConfirmar={async () => {
          if (!aDesfazer) return
          setDesfazendo(true)
          try {
            await desfazer(caso.id, aDesfazer)
            toast.sucesso(aDesfazer.tipo === 'desfecho' ? 'Caso reaberto.' : `Desfeito: ${descreverRegistro(aDesfazer)}.`)
            setADesfazer(null)
          } catch (e) {
            toast.erro(e)
          } finally {
            setDesfazendo(false)
          }
        }}
      />
    </>
  )
}
