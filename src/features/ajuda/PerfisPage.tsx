import { Check, EyeOff, KeyRound, LogIn } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useSessaoAtiva } from '@/app/sessao'
import { Avatar } from '@/app/layout/Identidade'
import { Button } from '@/components/ui/Button'
import { Aviso, Carregando } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/Layout'
import { useUsuariosDemo } from '@/data/hooks'
import { MINUTOS_PARA_BLOQUEIO } from '@/domain/parametros'
import { NIVEL_ACESSO, PERMISSOES } from '@/domain/permissoes'
import { PERSONA } from '@/domain/personas'
import { PERFIL_ROTULO } from '@/domain/rotulos'
import { cn } from '@/lib/cn'

/**
 * Rota /perfis: fora do menu lateral, acessada pelo menu do usuário. Cada perfil mostra a persona
 * (nome e motivo de uso), o que faz e o que não vê. Não troca de perfil: para usar outra conta, sai e
 * entra com a senha dela.
 */
export default function PerfisPage() {
  const { usuario } = useSessaoAtiva()
  const usuarios = useUsuariosDemo()
  const navegar = useNavigate()

  return (
    <>
      <PageHeader
        titulo="Perfis de acesso"
        descricao="Cada perfil tem uma pessoa típica (nome e motivo de uso), um nível de acesso e uma interface diferentes."
        trilha={[{ rotulo: 'Ajuda', para: '/ajuda' }, { rotulo: 'Perfis de acesso' }]}
      />

      <section aria-labelledby="t-garantia" className="mb-6 rounded-lg border border-border bg-surface p-4">
        <h2 id="t-garantia" className="flex items-center gap-2 font-bold">
          <KeyRound className="size-5 text-primary" aria-hidden /> Como o sistema garante que o perfil é de quem está usando
        </h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>O perfil não é escolhido na tela: ele vem da conta que entrou com e-mail e senha (na versão final, gov.br).</li>
          <li>Não existe troca de perfil dentro da sessão. Para usar outra conta, é preciso sair e digitar a senha dela.</li>
          <li>
            A tela bloqueia após {MINUTOS_PARA_BLOQUEIO} minutos sem uso, ou pelo "Bloquear tela" no menu do usuário, e só volta com a
            senha da mesma pessoa.
          </li>
          <li>Nome, perfil e unidade de quem está conectado ficam visíveis no alto de todas as telas.</li>
          <li>Entradas, saídas, bloqueios, senhas erradas e cada abertura de caso ficam na auditoria.</li>
        </ul>
      </section>

      {usuarios.isLoading && <Carregando texto="Carregando perfis…" />}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {usuarios.data?.map((u) => {
          const nivel = NIVEL_ACESSO[u.perfil]
          const persona = PERSONA[u.perfil]
          const atual = u.id === usuario.id
          return (
            <li
              key={u.id}
              aria-labelledby={`perfil-${u.perfil}`}
              className={cn('flex flex-col gap-3 rounded-lg border-2 bg-surface p-4', atual ? 'border-primary' : 'border-border')}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 id={`perfil-${u.perfil}`} className="text-lg font-bold">
                  {PERFIL_ROTULO[u.perfil]}
                </h2>
                <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary-soft-fg">
                  Nível {nivel.nivel}
                </span>
              </div>
              <p className="-mt-2 text-sm text-muted">Escopo: {nivel.escopo}</p>

              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar nome={persona.nome} />
                  <div>
                    <dt className="text-muted">Nome</dt>
                    <dd className="font-bold">{persona.nome}</dd>
                  </div>
                </div>
                <div>
                  <dt className="text-muted">Quem é</dt>
                  <dd>{persona.quem}</dd>
                </div>
                <div>
                  <dt className="text-muted">Motivo de uso</dt>
                  <dd className="font-bold">{persona.motivo}</dd>
                </div>
                <div>
                  <dt className="text-muted">O que faz no sistema</dt>
                  <dd>
                    <ul className="flex flex-col gap-0.5">
                      {persona.tarefas.map((t) => (
                        <li key={t} className="flex gap-2">
                          <span aria-hidden className="text-primary">
                            •
                          </span>
                          {t}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-muted">
                    <EyeOff className="size-4" aria-hidden /> O que não vê
                  </dt>
                  <dd>{persona.naoVe}</dd>
                </div>
              </dl>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-xs text-muted">{PERMISSOES[u.perfil].length} permissões</span>
                {atual ? (
                  <span className="flex items-center gap-1 text-sm font-bold text-primary">
                    <Check className="size-4" aria-hidden /> Você está neste perfil
                  </span>
                ) : (
                  <Button
                    variante="secundario"
                    tamanho="sm"
                    icone={LogIn}
                    onClick={() => navegar('/entrar', { state: { email: u.email, nome: u.nome, trocarConta: true } })}
                  >
                    Sair e entrar como {persona.nome.split(' ')[0]}
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <Aviso tom="info" className="mt-6" titulo="Dados fictícios">
        Todas as pessoas, unidades e números exibidos foram gerados para demonstração e não correspondem a pessoas reais. Os dados
        ficam apenas no seu navegador.
      </Aviso>
    </>
  )
}
