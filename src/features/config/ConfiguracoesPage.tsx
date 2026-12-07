import { Pencil, RotateCcw, UserPlus } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { ICONE } from '@/components/icones'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog'
import { Aviso, Carregando, EstadoErro } from '@/components/ui/Feedback'
import { Checkbox, Field, GrupoCampos, Input, Select } from '@/components/ui/Form'
import { Meta, PageHeader } from '@/components/ui/Layout'
import { TabPanel, Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { useAtualizarParametros, useParametros, useReferencias, useRestaurarDemo, useSalvarUsuario, useUsuarios } from '@/data/hooks'
import { NIVEL_ACESSO } from '@/domain/permissoes'
import { emailValido, inteiroEntre, LIMITE, MAXIMO, nomeDePessoaValido } from '@/domain/rules/campos'
import { PERFIL_ROTULO, TIPO_TESTE_ROTULO, TIPOS_TESTE } from '@/domain/rotulos'
import type { Parametros, Perfil, Usuario } from '@/domain/types'
import { useEstadoNaUrl } from '@/lib/estadoNaUrl'
import { DATA_REFERENCIA_DEMO, formatarData } from '@/lib/datas'

type Aba = 'usuarios' | 'parametros' | 'unidades' | 'demo'

function DialogoUsuario({ usuario, aoFechar }: { usuario: Usuario | 'novo' | null; aoFechar: () => void }) {
  const refs = useReferencias()
  const salvar = useSalvarUsuario()
  const toast = useToast()
  const existente = usuario && usuario !== 'novo' ? usuario : undefined
  const inicial: Omit<Usuario, 'id'> = existente ?? { nome: '', perfil: 'equipe', cargo: '', email: '', ubsId: '', microareaId: '', ativo: true }
  const [f, setF] = useState(inicial)
  const [erros, setErros] = useState<{ nome?: string; email?: string; ubsId?: string }>({})
  const local = f.perfil !== 'admin'
  const validar = () => {
    const e: typeof erros = {}
    if (!nomeDePessoaValido(f.nome)) e.nome = 'Use só letras (sem números ou símbolos).'
    else if (f.nome.trim().split(/\s+/).length < 2) e.nome = 'Informe nome e sobrenome.'
    if (f.email && !emailValido(f.email)) e.email = 'E-mail inválido: confira o formato (nome@dominio).'
    if (local && !f.ubsId) e.ubsId = 'Selecione a UBS de lotação.'
    setErros(e)
    return Object.keys(e).length === 0
  }
  return (
    <Dialog
      aberto={Boolean(usuario)}
      aoFechar={aoFechar}
      titulo={existente ? `Editar ${existente.nome}` : 'Novo usuário'}
      alteracoesPendentes={JSON.stringify(f) !== JSON.stringify(inicial)}
      rodape={
        <>
          <Button variante="secundario" onClick={aoFechar}>Cancelar</Button>
          <Button
            carregando={salvar.isPending}
            onClick={async () => {
              if (!validar()) return
              try {
                await salvar.mutateAsync({ dados: f, id: existente?.id })
                toast.sucesso('Usuário salvo.')
                aoFechar()
              } catch (e) {
                toast.erro(e)
              }
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" obrigatorio erro={erros.nome} className="sm:col-span-2">
          <Input maxLength={LIMITE.nome} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </Field>
        <Field label="E-mail institucional" erro={erros.email}>
          <Input type="email" maxLength={LIMITE.email} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Cargo">
          <Input maxLength={LIMITE.cargo} value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} />
        </Field>
        <Field label="Perfil de acesso" obrigatorio dica={NIVEL_ACESSO[f.perfil].descricao} className="sm:col-span-2">
          <Select value={f.perfil} onChange={(e) => setF({ ...f, perfil: e.target.value as Perfil })}>
            {(Object.keys(PERFIL_ROTULO) as Perfil[]).map((p) => (
              <option key={p} value={p}>{PERFIL_ROTULO[p]} (nível {NIVEL_ACESSO[p].nivel})</option>
            ))}
          </Select>
        </Field>
        {local && (
          <Field label="UBS" obrigatorio erro={erros.ubsId}>
            <Select value={f.ubsId ?? ''} onChange={(e) => setF({ ...f, ubsId: e.target.value, microareaId: '' })}>
              <option value="">Selecione…</option>
              {refs.data?.ubs.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Select>
          </Field>
        )}
        {f.perfil === 'equipe' && (
          <Field label="Microárea (só agente comunitário)">
            <Select value={f.microareaId ?? ''} onChange={(e) => setF({ ...f, microareaId: e.target.value })}>
              <option value="">Nenhuma</option>
              {refs.data?.microareas.filter((m) => m.ubsId === f.ubsId).map((m) => <option key={m.id} value={m.id}>{m.descricao}</option>)}
            </Select>
          </Field>
        )}
        <Checkbox className="sm:col-span-2" label="Usuário ativo" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />
      </div>
    </Dialog>
  )
}

function FormParametros({ p }: { p: Parametros }) {
  const [f, setF] = useState(p)
  const [invalidos, setInvalidos] = useState<Set<string>>(new Set())
  // Os campos não são controlados (para aceitar vazio enquanto se digita); a versão os remonta ao descartar.
  const [versao, setVersao] = useState(0)
  const salvar = useAtualizarParametros()
  const toast = useToast()
  const alterado = JSON.stringify(f) !== JSON.stringify(p)
  // Campo vazio, decimal, negativo ou acima do máximo não vira número em silêncio: fica marcado e bloqueia o salvamento.
  const aoDigitar = (chave: string, texto: string, max: number, aplicar: (n: number) => void) => {
    const n = inteiroEntre(texto, 0, max)
    const valido = n !== null
    setInvalidos((xs) => {
      const novo = new Set(xs)
      if (valido) novo.delete(chave)
      else novo.add(chave)
      return novo
    })
    if (n !== null) aplicar(n)
  }
  const erroDe = (chave: string, max: number) => (invalidos.has(chave) ? `Informe um número inteiro de 0 a ${max}.` : undefined)
  const num = (k: keyof Omit<Parametros, 'estoqueMinimo'>, rotulo: string, dica?: string) => (
    <Field label={rotulo} dica={dica} erro={erroDe(k, MAXIMO.prazoDias)}>
      <Input type="number" min={0} max={MAXIMO.prazoDias} step={1} inputMode="numeric" defaultValue={f[k]} key={`${k}-${versao}`} onChange={(e) => aoDigitar(k, e.target.value, MAXIMO.prazoDias, (n) => setF((x) => ({ ...x, [k]: n })))} />
    </Field>
  )
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault()
        if (invalidos.size > 0) {
          toast.erro(invalidos.size === 1 ? 'Corrija o campo destacado para salvar.' : `Corrija os ${invalidos.size} campos destacados para salvar.`)
          return
        }
        try {
          await salvar.mutateAsync(f)
          toast.sucesso('Parâmetros atualizados. Prazos recalculados.')
        } catch (err) {
          toast.erro(err)
        }
      }}
    >
      <GrupoCampos legenda="Prazos do seguimento (dias)" className="lg:grid-cols-3">
        {num('prazoColetaConfirmatorioDias', 'Coleta do confirmatório')}
        {num('prazoResultadoConfirmatorioDias', 'Resultado do confirmatório', 'Contado a partir da coleta.')}
        {num('prazoInicioTratamentoDias', 'Início do tratamento', 'Gestante com sífilis: sempre no mesmo dia.')}
        {num('prazoNotificacaoDias', 'Envio da notificação')}
        {num('toleranciaBuscaAtivaDias', 'Tolerância para busca ativa', 'Dias de atraso antes de acionar o ACS.')}
        {num('intervaloDoseSifilisDias', 'Intervalo entre doses (sífilis)')}
        {num('seguimentoVdrlGestanteDias', 'VDRL de seguimento da gestante')}
        {num('seguimentoVdrlDias', 'VDRL de seguimento, demais casos')}
      </GrupoCampos>
      <GrupoCampos legenda="Estoque" className="lg:grid-cols-3">
        {num('alertaValidadeDias', 'Alertar validade com antecedência de')}
        {TIPOS_TESTE.map((t) => (
          <Field key={t} label={`Mínimo de ${TIPO_TESTE_ROTULO[t]}`} erro={erroDe(`min-${t}`, MAXIMO.estoqueMinimo)}>
            <Input
              key={`min-${t}-${versao}`}
              type="number"
              min={0}
              max={MAXIMO.estoqueMinimo}
              step={1}
              inputMode="numeric"
              defaultValue={f.estoqueMinimo[t]}
              onChange={(e) => aoDigitar(`min-${t}`, e.target.value, MAXIMO.estoqueMinimo, (n) => setF((x) => ({ ...x, estoqueMinimo: { ...x.estoqueMinimo, [t]: n } })))}
            />
          </Field>
        ))}
      </GrupoCampos>
      <div className="flex justify-end gap-2">
        <Button
          variante="secundario"
          disabled={!alterado && invalidos.size === 0}
          onClick={() => {
            setF(p)
            setInvalidos(new Set())
            setVersao((v) => v + 1)
          }}
        >
          Descartar alterações
        </Button>
        <Button type="submit" carregando={salvar.isPending} disabled={!alterado && invalidos.size === 0}>
          Salvar parâmetros
        </Button>
      </div>
    </form>
  )
}

export default function ConfiguracoesPage() {
  const [aba, setAba] = useEstadoNaUrl<Aba>('aba', 'usuarios', ['usuarios', 'parametros', 'unidades', 'demo'])
  const idBase = useId()
  const usuarios = useUsuarios()
  const params = useParametros()
  const refs = useReferencias()
  const restaurar = useRestaurarDemo()
  const toast = useToast()
  const navegar = useNavigate()
  const [editando, setEditando] = useState<Usuario | 'novo' | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const nomeUbs = (id?: string) => refs.data?.ubs.find((u) => u.id === id)?.nome ?? '—'

  return (
    <>
      <PageHeader titulo="Configurações" />
      <Card>
        <CardBody className="pt-2">
          <Tabs
            rotulo="Seções de configuração"
            idBase={idBase}
            ativa={aba}
            onChange={setAba}
            abas={[
              { id: 'usuarios', rotulo: 'Usuários', contagem: usuarios.data?.length },
              { id: 'parametros', rotulo: 'Prazos e estoque' },
              { id: 'unidades', rotulo: 'Unidades' },
              { id: 'demo', rotulo: 'Dados de demonstração' },
            ]}
            acoes={
              aba === 'usuarios' && (
                <Button icone={UserPlus} onClick={() => setEditando('novo')}>
                  Novo usuário
                </Button>
              )
            }
          />
          <TabPanel idBase={idBase} id={aba} className="pt-5 focus:outline-none">
            {aba === 'usuarios' && (
              <div className="flex flex-col gap-4">
                {usuarios.isLoading && <Carregando />}
                {usuarios.error && <EstadoErro erro={usuarios.error} />}
                {usuarios.data && (
                  <DataTable
                    legenda="Usuários do sistema"
                    linhas={usuarios.data}
                    chave={(u) => u.id}
                    principal={(u) => <span className="font-bold">{u.nome}</span>}
                    colunas={[
                      { chave: 'nome', cabecalho: 'Nome', celula: (u) => <span className="font-bold">{u.nome}</span>, ocultarMobile: true },
                      { chave: 'perfil', cabecalho: 'Perfil', celula: (u) => <Badge tom="primario">{PERFIL_ROTULO[u.perfil]}, nível {NIVEL_ACESSO[u.perfil].nivel}</Badge> },
                      { chave: 'ubs', cabecalho: 'Lotação', celula: (u) => (u.ubsId ? nomeUbs(u.ubsId) : 'Rede municipal') },
                      { chave: 'ativo', cabecalho: 'Situação', celula: (u) => (u.ativo ? <Badge tom="sucesso" icone={ICONE.ok}>Ativo</Badge> : <Badge>Inativo</Badge>) },
                      {
                        chave: 'acoes',
                        cabecalho: <span className="sr-only">Ações</span>,
                        celula: (u) => (
                          <Button tamanho="sm" variante="fantasma" icone={Pencil} onClick={() => setEditando(u)} aria-label={`Editar ${u.nome}`}>
                            Editar
                          </Button>
                        ),
                      },
                    ]}
                  />
                )}
              </div>
            )}
            {aba === 'parametros' && (params.data ? <FormParametros key={JSON.stringify(params.data)} p={params.data} /> : <Carregando />)}
            {aba === 'unidades' && (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {refs.data?.ubs.map((u) => (
                  <li key={u.id} className="rounded-xl border border-border p-4">
                    <p className="font-bold">{u.nome}</p>
                    <Meta itens={[`CNES ${u.cnes}`, refs.data.territorios.find((t) => t.id === u.territorioId)?.nome]} />
                    <p className="text-sm text-muted">{u.endereco}</p>
                  </li>
                ))}
              </ul>
            )}
            {aba === 'demo' && (
              <Card className="max-w-2xl">
                <CardHeader titulo="Restaurar dados de demonstração" />
                <CardBody className="flex flex-col gap-4">
                  <Aviso tom="atencao">
                    Apaga tudo o que foi registrado neste navegador e gera novamente os dados fictícios, sempre iguais e com
                    a data de referência da demonstração ({formatarData(DATA_REFERENCIA_DEMO)}). Útil antes de uma apresentação.
                  </Aviso>
                  <div>
                    <Button variante="perigo" icone={RotateCcw} onClick={() => setConfirmar(true)}>Restaurar dados</Button>
                  </div>
                </CardBody>
              </Card>
            )}
          </TabPanel>
        </CardBody>
      </Card>
      {editando && <DialogoUsuario key={editando === 'novo' ? 'novo' : editando.id} usuario={editando} aoFechar={() => setEditando(null)} />}
      <ConfirmDialog
        aberto={confirmar}
        aoFechar={() => setConfirmar(false)}
        perigo
        carregando={restaurar.isPending}
        titulo="Restaurar dados de demonstração?"
        mensagem="Todos os registros feitos neste navegador serão perdidos. Esta ação não pode ser desfeita."
        rotuloConfirmar="Sim, restaurar"
        aoConfirmar={async () => {
          await restaurar.mutateAsync()
          setConfirmar(false)
          toast.sucesso('Dados de demonstração restaurados.')
          navegar('/')
        }}
      />
    </>
  )
}
