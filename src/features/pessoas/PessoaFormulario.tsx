import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { useSessaoAtiva } from '@/app/sessao'
import { Button } from '@/components/ui/Button'
import { Aviso } from '@/components/ui/Feedback'
import { Checkbox, Field, GrupoCampos, Input, InputData, Select } from '@/components/ui/Form'
import type { PessoaInput } from '@/data/api'
import { useReferencias } from '@/data/hooks'
import { LIMITE, mascararCns, mascararCpf, mascararTelefone, nomeDePessoaValido, numeroDeEnderecoValido } from '@/domain/rules/campos'
import { formatarCns, formatarCpf, validarCns, validarCpf } from '@/domain/rules/documentos'
import { ESCOLARIDADE_ROTULO, RACA_ROTULO, SEXO_ROTULO } from '@/domain/rotulos'
import type { Escolaridade, Pessoa, RacaCor, Sexo } from '@/domain/types'
import { diasEntre, hojeISO } from '@/lib/datas'

const digitos = (v: string) => v.replace(/\D/g, '')
const SO_LETRAS = 'Use só letras (sem números ou símbolos).'
const ate = (n: number) => `Use até ${n} caracteres.`
/** Nome opcional (nome social, nome da mãe): só letras, se preenchido. */
const nomeOpcional = z
  .string()
  .trim()
  .max(LIMITE.nome, ate(LIMITE.nome))
  .refine((v) => !v || nomeDePessoaValido(v), SO_LETRAS)
  .optional()

const esquema = z
  .object({
    nome: z
      .string()
      .trim()
      .min(1, 'Informe o nome.')
      .max(LIMITE.nome, ate(LIMITE.nome))
      .refine(nomeDePessoaValido, SO_LETRAS)
      .refine((v) => v.split(/\s+/).length >= 2, 'Informe nome e sobrenome.'),
    nomeSocial: nomeOpcional,
    dataNascimento: z
      .string()
      .min(1, 'Informe a data de nascimento completa (dd/mm/aaaa).')
      .refine((v) => v <= hojeISO(), 'A data não pode estar no futuro.'),
    sexo: z.enum(['F', 'M', 'I'], { errorMap: () => ({ message: 'Selecione o sexo.' }) }),
    cns: z
      .string()
      .optional()
      .refine((v) => !v || validarCns(v), 'CNS inválido: confira os 15 dígitos.'),
    cpf: z
      .string()
      .optional()
      .refine((v) => !v || validarCpf(v), 'CPF inválido: confira os dígitos.'),
    nomeMae: nomeOpcional,
    racaCor: z.string().min(1, 'Selecione a raça/cor.'),
    escolaridade: z.string().min(1, 'Selecione a escolaridade.'),
    telefone: z
      .string()
      .optional()
      .refine((v) => !v || [10, 11].includes(digitos(v).length), 'Telefone com DDD: 10 ou 11 dígitos.'),
    situacaoDeRua: z.boolean(),
    pontoReferencia: z.string().trim().max(LIMITE.pontoReferencia, ate(LIMITE.pontoReferencia)).optional(),
    logradouro: z.string().trim().max(LIMITE.logradouro, ate(LIMITE.logradouro)),
    numero: z
      .string()
      .trim()
      .refine((v) => !v || numeroDeEnderecoValido(v), 'Use só o número (ex.: 120 ou 45B) ou "s/n".'),
    bairro: z.string().trim().max(LIMITE.bairro, ate(LIMITE.bairro)),
    complemento: z.string().trim().max(LIMITE.complemento, ate(LIMITE.complemento)).optional(),
    microareaId: z.string().optional(),
    gestante: z.boolean(),
    dum: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    // Pessoa em situação de rua não precisa informar endereço (Portaria GM/MS nº 940/2011).
    if (!v.situacaoDeRua) {
      if (!v.logradouro) ctx.addIssue({ code: 'custom', path: ['logradouro'], message: 'Informe o logradouro.' })
      if (!v.numero) ctx.addIssue({ code: 'custom', path: ['numero'], message: 'Informe o número (ou "s/n").' })
      if (!v.bairro) ctx.addIssue({ code: 'custom', path: ['bairro'], message: 'Informe o bairro.' })
    }
    if (v.gestante && v.sexo !== 'F') {
      ctx.addIssue({ code: 'custom', path: ['gestante'], message: 'Gestação só pode ser marcada para sexo feminino.' })
    }
    if (v.gestante && v.dum) {
      const dias = diasEntre(v.dum, hojeISO())
      if (dias < 0) ctx.addIssue({ code: 'custom', path: ['dum'], message: 'A DUM não pode estar no futuro.' })
      else if (dias > 300) ctx.addIssue({ code: 'custom', path: ['dum'], message: 'DUM há mais de 42 semanas: confira a data.' })
    }
  })

type Valores = z.infer<typeof esquema>

function paraValores(p?: Pessoa): Valores {
  return {
    nome: p?.nome ?? '',
    nomeSocial: p?.nomeSocial ?? '',
    dataNascimento: p?.dataNascimento ?? '',
    sexo: (p?.sexo ?? '') as Sexo,
    cns: p?.cns ? formatarCns(p.cns) : '',
    cpf: p?.cpf ? formatarCpf(p.cpf) : '',
    nomeMae: p?.nomeMae ?? '',
    racaCor: p?.racaCor ?? '',
    escolaridade: p?.escolaridade ?? '',
    telefone: p?.telefone ? mascararTelefone(p.telefone) : '',
    situacaoDeRua: p?.situacaoDeRua ?? false,
    pontoReferencia: p?.pontoReferencia ?? '',
    logradouro: p?.endereco.logradouro ?? '',
    numero: p?.endereco.numero ?? '',
    bairro: p?.endereco.bairro ?? '',
    complemento: p?.endereco.complemento ?? '',
    microareaId: p?.microareaId ?? '',
    gestante: p?.gestante ?? false,
    dum: p?.dum ?? '',
  }
}

export function paraPessoaInput(v: Valores): PessoaInput {
  return {
    nome: v.nome.trim(),
    nomeSocial: v.nomeSocial?.trim() || undefined,
    dataNascimento: v.dataNascimento,
    sexo: v.sexo,
    cns: v.cns ? digitos(v.cns) : undefined,
    cpf: v.cpf ? digitos(v.cpf) : undefined,
    nomeMae: v.nomeMae?.trim() || undefined,
    racaCor: v.racaCor as RacaCor,
    escolaridade: v.escolaridade as Escolaridade,
    telefone: v.telefone ? digitos(v.telefone) : undefined,
    endereco: v.situacaoDeRua
      ? { logradouro: '', numero: '', bairro: '' }
      : { logradouro: v.logradouro, numero: v.numero, bairro: v.bairro, complemento: v.complemento || undefined },
    situacaoDeRua: v.situacaoDeRua || undefined,
    pontoReferencia: v.situacaoDeRua ? v.pontoReferencia?.trim() || undefined : undefined,
    microareaId: v.microareaId || undefined,
    gestante: v.gestante,
    dum: v.gestante ? v.dum || undefined : undefined,
  }
}

/**
 * Formulário de cadastro. Agrupado em blocos (Gestalt proximidade) na ordem da ficha de
 * notificação, para que o cadastro já nasça completo. Campos de qualidade (raça/cor,
 * escolaridade) exigem escolha explícita — "Não quis declarar"/"Não sabe informar" (ignorado no SINAN) precisa ser escolhido de propósito.
 */
export function PessoaFormulario({
  pessoa,
  aoSalvar,
  aoCancelar,
  salvando,
  rotuloSalvar = 'Salvar cadastro',
  aoMudarAlteracoes,
}: {
  pessoa?: Pessoa
  aoSalvar: (dados: PessoaInput) => void | Promise<void>
  aoCancelar?: () => void
  salvando?: boolean
  rotuloSalvar?: string
  /** Avisa o pai quando há algo digitado e não salvo (para proteger contra fechar sem querer). */
  aoMudarAlteracoes?: (alterado: boolean) => void
}) {
  const { usuario } = useSessaoAtiva()
  const refs = useReferencias()
  const microareas = refs.data?.microareas.filter((m) => m.ubsId === usuario.ubsId) ?? []
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitted, isDirty },
  } = useForm<Valores>({ resolver: zodResolver(esquema), defaultValues: paraValores(pessoa) })
  useEffect(() => aoMudarAlteracoes?.(isDirty), [isDirty, aoMudarAlteracoes])
  const sexo = useWatch({ control, name: 'sexo' })
  const gestante = useWatch({ control, name: 'gestante' })
  const situacaoDeRua = useWatch({ control, name: 'situacaoDeRua' })
  const qtdErros = Object.keys(errors).length


  return (
    <form onSubmit={handleSubmit((v) => aoSalvar(paraPessoaInput(v)))} noValidate className="flex flex-col gap-5">
      {isSubmitted && qtdErros > 0 && (
        <Aviso tom="perigo" titulo={qtdErros === 1 ? 'Corrija o campo destacado para continuar.' : `Corrija os ${qtdErros} campos destacados para continuar.`} />
      )}
      <p className="text-sm text-muted">
        Campos com <span className="text-danger">*</span> são obrigatórios.
      </p>

      <GrupoCampos legenda="Identificação">
        <Field label="Nome completo" obrigatorio erro={errors.nome?.message} className="sm:col-span-2">
          <Input autoComplete="off" maxLength={LIMITE.nome} {...register('nome')} />
        </Field>
        <Field label="Nome social" erro={errors.nomeSocial?.message}>
          <Input autoComplete="off" maxLength={LIMITE.nome} {...register('nomeSocial')} />
        </Field>
        {/* O Controller fica por fora: o <Field> liga rótulo, dica e erro ao filho direto (o campo). */}
        <Controller
          control={control}
          name="dataNascimento"
          render={({ field }) => (
            <Field label="Data de nascimento" obrigatorio erro={errors.dataNascimento?.message}>
              <InputData ref={field.ref} name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
            </Field>
          )}
        />
        <Field label="Sexo" obrigatorio erro={errors.sexo?.message}>
          <Select {...register('sexo')}>
            <option value="">Selecione…</option>
            {Object.entries(SEXO_ROTULO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nome da mãe" erro={errors.nomeMae?.message}>
          <Input autoComplete="off" maxLength={LIMITE.nome} {...register('nomeMae')} />
        </Field>
        <Field label="Cartão Nacional de Saúde (CNS)" erro={errors.cns?.message}>
          <Input inputMode="numeric" className="tabular" placeholder="000 0000 0000 0000" mascara={mascararCns} {...register('cns')} />
        </Field>
        <Field label="CPF" erro={errors.cpf?.message}>
          <Input inputMode="numeric" className="tabular" placeholder="000.000.000-00" mascara={mascararCpf} {...register('cpf')} />
        </Field>
      </GrupoCampos>

      <GrupoCampos legenda="Dados para a vigilância">
        <Field label="Raça/cor (autodeclarada)" obrigatorio erro={errors.racaCor?.message}>
          <Select {...register('racaCor')}>
            <option value="">Selecione…</option>
            {Object.entries(RACA_ROTULO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Escolaridade" obrigatorio erro={errors.escolaridade?.message}>
          <Select {...register('escolaridade')}>
            <option value="">Selecione…</option>
            {Object.entries(ESCOLARIDADE_ROTULO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
      </GrupoCampos>

      <GrupoCampos legenda="Contato e endereço">
        <Field label="Telefone com DDD" erro={errors.telefone?.message}>
          <Input type="tel" inputMode="tel" autoComplete="off" className="tabular" placeholder="(51) 99999-9999" mascara={mascararTelefone} {...register('telefone')} />
        </Field>
        <Field label="Microárea">
          <Select {...register('microareaId')}>
            <option value="">Fora de área / não definida</option>
            {microareas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.descricao}
              </option>
            ))}
          </Select>
        </Field>
        <Checkbox
          label="Pessoa em situação de rua"
          className="sm:col-span-2"
          {...register('situacaoDeRua')}
        />
        {situacaoDeRua ? (
          <Field label="Onde costuma ficar (praça, marquise, abrigo)" erro={errors.pontoReferencia?.message} className="sm:col-span-2">
            <Input autoComplete="off" maxLength={LIMITE.pontoReferencia} {...register('pontoReferencia')} />
          </Field>
        ) : (
          <>
            <Field label="Logradouro" obrigatorio erro={errors.logradouro?.message} className="sm:col-span-2">
              <Input autoComplete="off" maxLength={LIMITE.logradouro} {...register('logradouro')} />
            </Field>
            <Field label="Número" obrigatorio erro={errors.numero?.message}>
              <Input autoComplete="off" maxLength={LIMITE.numero} {...register('numero')} />
            </Field>
            <Field label="Complemento" erro={errors.complemento?.message}>
              <Input autoComplete="off" maxLength={LIMITE.complemento} {...register('complemento')} />
            </Field>
            <Field label="Bairro" obrigatorio erro={errors.bairro?.message} className="sm:col-span-2">
              <Input autoComplete="off" maxLength={LIMITE.bairro} {...register('bairro')} />
            </Field>
          </>
        )}
      </GrupoCampos>

      {sexo === 'F' && (
        <GrupoCampos
          legenda="Gestação"
        >
          <Checkbox
            label="Gestante"
            className="sm:col-span-2"
            {...register('gestante')}
          />
          {errors.gestante && <p className="text-sm font-bold text-danger">{errors.gestante.message}</p>}
          {gestante && (
            <Controller
              control={control}
              name="dum"
              render={({ field }) => (
                <Field label="Data da última menstruação (DUM)" erro={errors.dum?.message}>
                  <InputData ref={field.ref} name={field.name} value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur} />
                </Field>
              )}
            />
          )}
        </GrupoCampos>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {aoCancelar && (
          <Button variante="secundario" onClick={aoCancelar}>
            Cancelar
          </Button>
        )}
        <Button type="submit" carregando={salvando}>
          {rotuloSalvar}
        </Button>
      </div>
    </form>
  )
}
