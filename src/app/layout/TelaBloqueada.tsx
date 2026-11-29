import { Lock, LogOut, Unlock } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Aviso } from '@/components/ui/Feedback'
import { Field, InputSenha } from '@/components/ui/Form'
import type { Sessao } from '@/data/api'
import { useDesbloquearSessao, useSair } from '@/data/hooks'
import { NIVEL_ACESSO } from '@/domain/permissoes'
import { MINUTOS_PARA_BLOQUEIO } from '@/domain/parametros'
import { formatarDataHora } from '@/lib/datas'
import { Acessibilidade } from './Acessibilidade'
import { AlternarTema } from './AlternarTema'
import { Avatar, perfilELotacao } from './Identidade'
import { Logo } from './Logo'

/**
 * Tela bloqueada: cobre o sistema inteiro (o que estava aberto continua montado por baixo, inerte, para
 * não perder o que foi digitado). Só a senha da MESMA conta desbloqueia; quem não é a pessoa sai e entra
 * com a própria conta. Garante que o perfil em uso é de quem está no computador.
 */
export function TelaBloqueada({ sessao }: { sessao: Sessao }) {
  const { usuario } = sessao
  const desbloquear = useDesbloquearSessao()
  const sair = useSair()
  const navegar = useNavigate()
  const [senha, setSenha] = useState('')
  const [tentou, setTentou] = useState(false)
  const primeiroNome = usuario.nome.split(' ')[0]
  const dialogo = useRef<HTMLDialogElement>(null)

  // <dialog> modal aberto por último fica por cima de qualquer outro diálogo aberto (camada superior do
  // navegador) e torna o resto da página inerte. Esc não fecha: só a senha ou "Sair".
  useEffect(() => {
    const d = dialogo.current
    if (!d) return
    if (!d.open) d.showModal()
    // showModal leva o foco ao primeiro item focável (o logo); o certo é o campo de senha.
    d.querySelector<HTMLInputElement>('input[type=password]')?.focus()
    const impedir = (e: Event) => e.preventDefault()
    d.addEventListener('cancel', impedir)
    return () => d.removeEventListener('cancel', impedir)
  }, [])

  useEffect(() => {
    const anterior = document.title
    document.title = 'Tela bloqueada · Testagem UBS'
    return () => {
      document.title = anterior
    }
  }, [])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (!senha) return
    try {
      await desbloquear.mutateAsync(senha)
    } catch {
      setSenha('')
    }
  }

  const erro = tentou && !senha && !desbloquear.isError ? 'Digite sua senha.' : desbloquear.isError ? desbloquear.error.message : undefined

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-bloqueio"
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-bg p-0 text-fg backdrop:bg-bg"
    >
      <div className="bg-sidebar px-4 pt-6 pb-24 sm:px-8">
        <div className="mx-auto flex max-w-md flex-wrap items-center justify-between gap-2">
          <Logo claro semSubtitulo />
          <div className="flex items-center gap-1">
            <AlternarTema />
            <Acessibilidade abrirPara="baixo" />
          </div>
        </div>
      </div>
      <div className="mx-auto -mt-16 max-w-md px-4 pb-12">
        <div className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5 shadow-xl sm:p-8">
          <div>
            <h1 id="titulo-bloqueio" className="flex items-center gap-2 text-2xl font-bold">
              <Lock className="size-6 text-primary" aria-hidden /> Tela bloqueada
            </h1>
            <p className="mt-1 text-muted">
              Para proteger os dados, a tela bloqueia após {MINUTOS_PARA_BLOQUEIO} minutos sem uso ou quando você pede. Só quem entrou pode
              continuar.
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
            <Avatar nome={usuario.nome} grande />
            <div className="min-w-0 leading-tight">
              <p className="font-bold">{usuario.nome}</p>
              <p className="text-sm">{perfilELotacao(sessao)}</p>
              <p className="text-sm text-muted">
                Nível {NIVEL_ACESSO[usuario.perfil].nivel}, conectado desde {formatarDataHora(sessao.desde)}
              </p>
            </div>
          </div>

          <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
            <input type="text" name="username" autoComplete="username" value={usuario.email} readOnly hidden />
            <Field label={`Senha de ${primeiroNome}`} erro={erro} obrigatorio>
              <InputSenha
                autoFocus
                value={senha}
                onChange={(v) => {
                  setSenha(v)
                  if (desbloquear.isError) desbloquear.reset()
                }}
              />
            </Field>
            <Button type="submit" tamanho="lg" icone={Unlock} carregando={desbloquear.isPending}>
              Desbloquear
            </Button>
          </form>

          <div className="border-t border-border pt-4">
            <p className="mb-2 text-sm text-muted">Não é {primeiroNome}? Saia e entre com a sua conta: o perfil vem dela.</p>
            <Button
              variante="secundario"
              icone={LogOut}
              className="w-full"
              disabled={sair.isPending}
              onClick={async () => {
                await sair.mutateAsync(undefined)
                navegar('/entrar', { replace: true })
              }}
            >
              Sair e entrar com outra conta
            </Button>
          </div>
        </div>
        <Aviso tom="info" className="mt-6" titulo="Protótipo">
          A senha é a da tela de login (acessos de demonstração).
        </Aviso>
      </div>
    </dialog>
  )
}
