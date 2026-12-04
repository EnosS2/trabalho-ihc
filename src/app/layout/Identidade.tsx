import type { Sessao } from '@/data/api'
import { PERFIL_ROTULO } from '@/domain/rotulos'
import { cn } from '@/lib/cn'

/** Iniciais do nome (duas primeiras palavras com mais de 2 letras: "Ana Paula Ribeiro" vira "AP"). */
export function iniciaisDe(nome: string): string {
  return nome
    .split(' ')
    .filter((p) => p.length > 2)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
}

export function Avatar({ nome, grande }: { nome: string; grande?: boolean }) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-on-primary',
        grande ? 'size-14 text-xl' : 'size-9 text-sm',
      )}
      aria-hidden
    >
      {iniciaisDe(nome)}
    </span>
  )
}

/** Onde a pessoa trabalha, em texto curto: "UBS Glória" ou "Rede municipal". */
export function lotacaoDe(sessao: Pick<Sessao, 'ubs'>): string {
  return sessao.ubs?.nome ?? 'Rede municipal'
}

/** "Equipe de saúde, UBS Glória": perfil e lotação, usados junto do nome em todas as telas. */
export function perfilELotacao(sessao: Pick<Sessao, 'usuario' | 'ubs'>): string {
  return `${PERFIL_ROTULO[sessao.usuario.perfil]}, ${lotacaoDe(sessao)}`
}
