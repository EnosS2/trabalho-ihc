import { CalendarDays, ChevronDown, CircleHelp, CircleX, Eye, EyeOff } from 'lucide-react'
import {
  cloneElement,
  isValidElement,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type Ref,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '@/lib/cn'
import { dataBrParaIso, hojeISO, isoParaDataBr, mascararData } from '@/lib/datas'

const controle =
  'w-full min-h-11 rounded-md border border-border-strong bg-surface px-3 py-2 text-fg placeholder:text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:border-2 disabled:bg-surface-3 disabled:text-muted'

/**
 * Campo acessível: rótulo visível sempre (nunca só placeholder), dica e erro ligados
 * ao controle via aria-describedby, erro com ícone + texto (não só cor vermelha).
 *
 * Alinhamento: dentro de <GrupoCampos>, o campo ocupa 4 linhas da grade (rótulo, dica, controle,
 * erro) via subgrid. Lado a lado, os rótulos alinham entre si e as caixas também, mesmo quando só
 * um dos campos tem dica. O espaçamento interno é por margem (não por gap), para que uma linha vazia
 * não deixe buraco entre o rótulo e a caixa. Fora do grupo, o campo é uma coluna simples.
 */
export function Field({
  label,
  dica,
  erro,
  obrigatorio,
  children,
  className,
  id,
}: {
  label: ReactNode
  dica?: ReactNode
  erro?: string
  obrigatorio?: boolean
  children: ReactNode
  className?: string
  id?: string
}) {
  const gerado = useId()
  const idCampo = id ?? gerado
  const dicaId = dica ? `${idCampo}-dica` : undefined
  const erroId = erro ? `${idCampo}-erro` : undefined
  const descricao = [dicaId, erroId].filter(Boolean).join(' ') || undefined
  const controleFilho = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        id: idCampo,
        'aria-describedby': descricao,
        'aria-invalid': erro ? true : undefined,
        'aria-required': obrigatorio || undefined,
      })
    : children
  return (
    <div className={cn('campo flex flex-col', className)}>
      <label htmlFor={idCampo} className="row-start-1 text-sm font-bold text-fg">
        {label}
        {obrigatorio ? (
          <span className="text-danger" aria-hidden>
            {' '}
            *
          </span>
        ) : null}
      </label>
      {dica && (
        <p id={dicaId} className="row-start-2 mt-1 text-sm text-muted">
          {dica}
        </p>
      )}
      <div className="row-start-3 mt-1">{controleFilho}</div>
      {erro && (
        <p id={erroId} className="row-start-4 mt-1 flex items-center gap-1 text-sm font-bold text-danger" role="alert">
          <CircleX className="size-4 shrink-0" aria-hidden />
          {erro}
        </p>
      )}
    </div>
  )
}

/**
 * Bloco de campos com título. A legenda vira um título de seção (fio fino acima, sem caixa em volta),
 * no mesmo padrão das seções das outras telas; continua sendo <legend>, lida pelo leitor de tela.
 */
export function GrupoCampos({ legenda, children, className }: { legenda: ReactNode; children: ReactNode; className?: string }) {
  return (
    <fieldset
      className={cn(
        'grid min-w-0 gap-x-4 border-t border-border pt-5 sm:grid-cols-2',
        '*:mb-4 [&>.campo]:row-span-4 [&>.campo]:grid [&>.campo]:grid-rows-subgrid [&>.campo]:content-start',
        className,
      )}
    >
      <legend className="float-left col-span-full w-full text-xl font-bold">{legenda}</legend>
      {children}
    </fieldset>
  )
}

/**
 * Campo de texto. Com `mascara`, o valor é reescrito a cada tecla (ex.: CPF só com dígitos e pontuação
 * no lugar), antes de chegar ao `onChange`: o campo nunca guarda um caractere do tipo errado.
 */
export function Input({
  className,
  mascara,
  onChange,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { mascara?: (valor: string) => string }) {
  return (
    <input
      className={cn(controle, className)}
      onChange={
        mascara
          ? (e) => {
              e.target.value = mascara(e.target.value)
              onChange?.(e)
            }
          : onChange
      }
      {...rest}
    />
  )
}

/** Por que o texto digitado não é uma data aceitável (ou null se está vazio ou certo). */
function problemaDaData(texto: string, min?: string, max?: string): string | null {
  if (!texto) return null
  if (texto.length < 10) return 'Data incompleta: use dia/mês/ano, por exemplo 05/03/1990.'
  const iso = dataBrParaIso(texto)
  if (!iso) return 'Esta data não existe. Confira o dia e o mês.'
  if (max && iso > max) return max === hojeISO() ? 'A data não pode estar no futuro.' : `A data não pode ser depois de ${isoParaDataBr(max)}.`
  if (min && iso < min) return `A data não pode ser antes de ${isoParaDataBr(min)}.`
  return null
}

/**
 * Campo de data sempre em dd/mm/aaaa. O <input type="date"> nativo segue o idioma do navegador
 * (mm/dd/yyyy num Chrome em inglês), então aqui a data é digitada com máscara; o botão de calendário
 * abre o seletor nativo como atalho. `value`/`onChange` usam ISO (yyyy-mm-dd); enquanto o texto está
 * incompleto, inválido ou fora de min/max, o valor é "" e o campo explica o problema ao sair dele
 * (a não ser que o <Field> já esteja mostrando um erro).
 */
export function InputData({
  value,
  onChange,
  onBlur,
  min,
  max,
  disabled,
  className,
  ref,
  ...aria
}: {
  value: string
  onChange: (iso: string) => void
  onBlur?: () => void
  min?: string
  max?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  id?: string
  name?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
  'aria-required'?: boolean
}) {
  const [texto, setTexto] = useState(isoParaDataBr(value))
  const [valorAnterior, setValorAnterior] = useState(value)
  const [tocado, setTocado] = useState(false)
  const nativo = useRef<HTMLInputElement>(null)
  const idProblema = useId()

  // Valor trocado por fora (reset do formulário, calendário, URL): o texto acompanha.
  if (value !== valorAnterior) {
    setValorAnterior(value)
    if (value !== (dataBrParaIso(texto) ?? '')) setTexto(isoParaDataBr(value))
  }

  const problema = problemaDaData(texto, min, max)
  const mostrarProblema = tocado && problema !== null && !aria['aria-invalid']

  const digitar = (novoTexto: string) => {
    const t = mascararData(novoTexto)
    setTexto(t)
    const iso = dataBrParaIso(t)
    onChange(iso && !problemaDaData(t, min, max) ? iso : '')
  }

  return (
    <div>
      <div className="relative">
        <input
          {...aria}
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          disabled={disabled}
          value={texto}
          onChange={(e) => digitar(e.target.value)}
          onBlur={() => {
            setTocado(true)
            onBlur?.()
          }}
          aria-invalid={aria['aria-invalid'] || mostrarProblema || undefined}
          aria-describedby={[aria['aria-describedby'], mostrarProblema ? idProblema : undefined].filter(Boolean).join(' ') || undefined}
          className={cn(controle, 'tabular pr-12', className)}
        />
        {/* Seletor nativo só como atalho de calendário: invisível, posicionado sob o campo para o calendário abrir ali. */}
        <input
          ref={nativo}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={value}
          min={min}
          max={max}
          onChange={(e) => {
            if (!e.target.value || e.target.value === value) return
            setTocado(true)
            digitar(e.target.value)
          }}
          className="pointer-events-none absolute inset-0 opacity-0"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            try {
              nativo.current?.showPicker()
            } catch {
              nativo.current?.focus()
            }
          }}
          aria-label="Abrir calendário"
          className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface-3 disabled:opacity-50"
        >
          <CalendarDays className="size-5" aria-hidden />
        </button>
      </div>
      {mostrarProblema && (
        <p id={idProblema} className="mt-1 flex items-center gap-1 text-sm font-bold text-danger" role="alert">
          <CircleX className="size-4 shrink-0" aria-hidden />
          {problema}
        </p>
      )}
    </div>
  )
}

/** Texto longo. Com `maxLength`, mostra quantos caracteres já foram usados do limite. */
export function Textarea({ className, onChange, maxLength, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const [digitados, setDigitados] = useState(String(rest.defaultValue ?? '').length)
  const usados = rest.value !== undefined ? String(rest.value).length : digitados
  return (
    <>
      <textarea
        className={cn(controle, 'min-h-24', className)}
        maxLength={maxLength}
        onChange={(e) => {
          setDigitados(e.target.value.length)
          onChange?.(e)
        }}
        {...rest}
      />
      {maxLength !== undefined && (
        <p className={cn('mt-1 text-right text-xs tabular', usados >= maxLength ? 'font-bold text-warning' : 'text-muted')}>
          {usados} de {maxLength} caracteres
        </p>
      )}
    </>
  )
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(controle, 'appearance-none pr-10', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  )
}

export function Checkbox({
  label,
  descricao,
  className,
  ...rest
}: { label: ReactNode; descricao?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-[var(--primary)]"
        aria-describedby={descricao ? `${id}-d` : undefined}
        {...rest}
      />
      <div>
        <label htmlFor={id} className="cursor-pointer font-bold">
          {label}
        </label>
        {descricao && (
          <p id={`${id}-d`} className="text-sm text-muted">
            {descricao}
          </p>
        )}
      </div>
    </div>
  )
}

export interface OpcaoRadio<T extends string> {
  valor: T
  rotulo: ReactNode
  descricao?: ReactNode
  icone?: ReactNode
  /** Classe aplicada quando selecionado (ex.: cor do resultado). */
  classeSelecionado?: string
}

/**
 * Opções grandes (cartões) com rádio nativo: alvo de toque amplo, setas do teclado funcionam,
 * leitor de tela anuncia grupo + opção. Usado para resultados de teste (prevenção de erro).
 */
export function RadioCards<T extends string>({
  legenda,
  nome,
  opcoes,
  valor,
  onChange,
  colunas = 3,
  legendaVisivel = true,
  erro,
  ajuda,
}: {
  legenda: ReactNode
  nome: string
  opcoes: OpcaoRadio<T>[]
  valor?: T
  onChange: (v: T) => void
  colunas?: 2 | 3 | 4
  legendaVisivel?: boolean
  erro?: string
  /** Explicação das opções, aberta por um botão "?" ao lado da legenda (em vez de texto em cada cartão). */
  ajuda?: { rotulo: string; conteudo: ReactNode }
}) {
  const grid = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[colunas]
  const [ajudaAberta, setAjudaAberta] = useState(false)
  const ajudaId = useId()
  return (
    <fieldset>
      <legend className={cn('mb-2 text-sm font-bold', !legendaVisivel && 'sr-only', ajuda && 'flex items-center gap-1')}>
        {legenda}
        {ajuda && (
          <button
            type="button"
            aria-label={ajuda.rotulo}
            aria-expanded={ajudaAberta}
            aria-controls={ajudaId}
            onClick={() => setAjudaAberta((a) => !a)}
            // Círculo visível do tamanho do ícone (não invade a linha nem o painel); a área de toque de 44px
            // fica num pseudo-elemento invisível em volta.
            className={cn(
              'relative inline-flex size-7 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary-soft',
              'after:absolute after:-inset-2 after:content-[""]',
              ajudaAberta && 'bg-primary-soft',
            )}
          >
            <CircleHelp className="size-5" aria-hidden />
          </button>
        )}
      </legend>
      {ajuda && (
        // Abre deslizando (linha da grade de 0fr a 1fr). Fechado, sai da leitura e do Tab (inert).
        <div
          id={ajudaId}
          inert={!ajudaAberta}
          aria-hidden={!ajudaAberta}
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.33,1,0.68,1)]',
            ajudaAberta ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="mb-3 rounded-lg border border-border bg-surface p-3 text-sm">{ajuda.conteudo}</div>
          </div>
        </div>
      )}
      <div className={cn('grid grid-cols-1 gap-2', grid)}>
        {opcoes.map((o) => {
          const selecionado = valor === o.valor
          return (
            <label
              key={o.valor}
              className={cn(
                'relative flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border-2 bg-surface p-3 transition-colors hover:bg-surface-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                selecionado ? (o.classeSelecionado ?? 'border-primary bg-primary-soft') : 'border-border',
              )}
            >
              <input
                type="radio"
                name={nome}
                value={o.valor}
                checked={selecionado}
                onChange={() => onChange(o.valor)}
                className="mt-1 size-4 shrink-0 accent-[var(--primary)] focus-visible:outline-none"
              />
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-2 font-bold">
                  {o.icone}
                  {o.rotulo}
                </span>
                {o.descricao && <span className="text-sm text-muted">{o.descricao}</span>}
              </span>
            </label>
          )
        })}
      </div>
      {erro && (
        <p className="mt-1 flex items-center gap-1 text-sm font-bold text-danger" role="alert">
          <CircleX className="size-4" aria-hidden />
          {erro}
        </p>
      )}
    </fieldset>
  )
}

/** Controle segmentado para filtros (rádios nativos). */
export function Segmented<T extends string>({
  rotulo,
  opcoes,
  valor,
  onChange,
}: {
  rotulo: string
  opcoes: { valor: T; rotulo: ReactNode; contagem?: number }[]
  valor: T
  onChange: (v: T) => void
}) {
  const nome = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{rotulo}</legend>
      <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-2 p-1">
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={cn(
              'flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus',
              valor === o.valor ? 'bg-surface text-primary ring-1 ring-border' : 'text-muted hover:text-fg',
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={nome}
              checked={valor === o.valor}
              onChange={() => onChange(o.valor)}
            />
            {o.rotulo}
            {o.contagem !== undefined && (
              <span className="rounded-full bg-surface-3 px-2 text-xs tabular text-fg">{o.contagem}</span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Senha com botão de mostrar/ocultar (login e desbloqueio da tela). Recebe do <Field> o id e os atributos
 * aria e os repassa ao input.
 */
export function InputSenha({
  value,
  onChange,
  ...rest
}: { value: string; onChange: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [visivel, setVisivel] = useState(false)
  return (
    <div className="relative">
      <Input
        autoComplete="current-password"
        {...rest}
        type={visivel ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-12"
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        aria-pressed={visivel}
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-md text-muted hover:text-fg"
      >
        {visivel ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
      </button>
    </div>
  )
}
