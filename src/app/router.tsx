import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { createBrowserRouter, Outlet } from 'react-router'
import { Carregando } from '@/components/ui/Feedback'
import { AppShell } from './layout/AppShell'
import { PERMISSAO_DA_ROTA, type RotaProtegida } from './rotas'
import { ExigePermissao, Protegida } from './sessao'

// Divisão de código por página: gráficos (Recharts) só carregam onde são usados.
const pagina = (carregar: () => Promise<{ default: ComponentType }>) => lazy(carregar)

const Painel = pagina(() => import('@/features/painel/PainelPage'))
const NovaTestagem = pagina(() => import('@/features/testagem/NovaTestagemPage'))
const Testagens = pagina(() => import('@/features/testagem/TestagensPage'))
const TestagemDetalhe = pagina(() => import('@/features/testagem/TestagemDetalhePage'))
const Pessoas = pagina(() => import('@/features/pessoas/PessoasPage'))
const PessoaDetalhe = pagina(() => import('@/features/pessoas/PessoaDetalhePage'))
const PessoaForm = pagina(() => import('@/features/pessoas/PessoaFormPage'))
const Seguimento = pagina(() => import('@/features/seguimento/SeguimentoPage'))
const CasoDetalhe = pagina(() => import('@/features/seguimento/CasoDetalhePage'))
const BuscaAtiva = pagina(() => import('@/features/busca-ativa/BuscaAtivaPage'))
const Notificacoes = pagina(() => import('@/features/notificacoes/NotificacoesPage'))
const Estoque = pagina(() => import('@/features/estoque/EstoquePage'))
const Indicadores = pagina(() => import('@/features/indicadores/IndicadoresPage'))
const Auditoria = pagina(() => import('@/features/auditoria/AuditoriaPage'))
const Configuracoes = pagina(() => import('@/features/config/ConfiguracoesPage'))
const Ajuda = pagina(() => import('@/features/ajuda/AjudaPage'))
const Perfis = pagina(() => import('@/features/ajuda/PerfisPage'))
const GuiaInterface = pagina(() => import('@/features/ajuda/GuiaInterfacePage'))
const NaoEncontrada = pagina(() => import('@/features/NaoEncontradaPage'))
const Login = pagina(() => import('@/features/auth/LoginPage'))

/** Página protegida pela permissão da rota (tabela em `rotas.ts`). */
function com(rota: RotaProtegida, elemento: ReactNode) {
  return <ExigePermissao permissao={PERMISSAO_DA_ROTA[rota]}>{elemento}</ExigePermissao>
}

const Carregar = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<Carregando texto="Carregando página…" />}>{children}</Suspense>
)

export const router = createBrowserRouter([
  {
    path: '/entrar',
    element: (
      <Carregar>
        <Login />
      </Carregar>
    ),
  },
  {
    element: (
      <Protegida>
        <AppShell />
      </Protegida>
    ),
    children: [
      {
        element: (
          <Carregar>
            <Outlet />
          </Carregar>
        ),
        children: [
          { index: true, element: com('/', <Painel />) },
          { path: 'testagem/nova', element: com('/testagem/nova', <NovaTestagem />) },
          { path: 'testagens', element: com('/testagens', <Testagens />) },
          { path: 'testagens/:id', element: com('/testagens/:id', <TestagemDetalhe />) },
          { path: 'pessoas', element: com('/pessoas', <Pessoas />) },
          { path: 'pessoas/nova', element: com('/pessoas/nova', <PessoaForm />) },
          { path: 'pessoas/:id', element: com('/pessoas/:id', <PessoaDetalhe />) },
          { path: 'pessoas/:id/editar', element: com('/pessoas/:id/editar', <PessoaForm />) },
          { path: 'seguimento', element: com('/seguimento', <Seguimento />) },
          { path: 'seguimento/:id', element: com('/seguimento/:id', <CasoDetalhe />) },
          { path: 'busca-ativa', element: com('/busca-ativa', <BuscaAtiva />) },
          { path: 'notificacoes', element: com('/notificacoes', <Notificacoes />) },
          { path: 'estoque', element: com('/estoque', <Estoque />) },
          { path: 'indicadores', element: com('/indicadores', <Indicadores />) },
          { path: 'auditoria', element: com('/auditoria', <Auditoria />) },
          { path: 'configuracoes', element: com('/configuracoes', <Configuracoes />) },
          { path: 'ajuda', element: <Ajuda /> },
          { path: 'ajuda/guia-de-interface', element: <GuiaInterface /> },
          { path: 'perfis', element: <Perfis /> },
          { path: '*', element: <NaoEncontrada /> },
        ],
      },
    ],
  },
], {
  // No GitHub Pages o app fica em /trabalho-ihc/; BASE_URL vem do `base` do vite.config.
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
})
