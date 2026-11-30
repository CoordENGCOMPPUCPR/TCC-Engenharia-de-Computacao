'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PiBuildings, PiCheckBold, PiEnvelope, PiEye, PiFileText, PiLock } from 'react-icons/pi'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { AuthFormProps, AuthFormSubmitEvent, PasswordRequirementProps } from '@/types/auth'

function Requirement({ met, label }: PasswordRequirementProps) {
  return (
    <div className={`flex items-center gap-1.5 ${met ? 'text-emerald-700' : 'text-[#9B8A84]'}`}>
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${met ? 'bg-emerald-600' : 'bg-[#E4DDD8]'}`}
      >
        {met && <PiCheckBold size={10} color="white" />}
      </span>
      <span className="text-[10px] font-medium whitespace-nowrap">{label}</span>
    </div>
  )
}

export function FormCadastro({ isRegister, setIsRegister, logo }: AuthFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [nome, setNome] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const formatCnpj = (value: string) =>
    value
      .replace(/\D/g, '')
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2')
      .substring(0, 18)

  const handleRegister = async (event: AuthFormSubmitEvent) => {
    event.preventDefault()
    setIsLoading(true)

    if (!nome || !email || !password) {
      toast.info('Campos obrigatórios', {
        description: 'Preencha nome, e-mail e senha para continuar.',
      })
      setIsLoading(false)
      return
    }

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, nome, cnpj }),
      })
      const data = await response.json()

      if (!response.ok) {
        toast.error('Não foi possível concluir o cadastro', {
          description: data.error || 'Revise os dados e tente novamente.',
        })
      } else {
        toast.success('Cadastro realizado com sucesso!', {
          description: 'Sua empresa já pode utilizar o HeWa.',
        })
        router.push('/dashboard')
      }
    } catch (_error: unknown) {
      toast.error('Erro de conexão', {
        description: 'Não foi possível acessar o servidor. Tente novamente.',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const inputGroupClass = 'relative group w-full'
  const inputClass =
    'h-[52px] w-full rounded-md border border-[#DED4CE] bg-[#FFFDFC] py-3 pr-4 pl-11 text-sm font-medium text-[#2D211D] shadow-sm transition-all placeholder:text-[#9B8A84] focus:border-[#C46C13] focus:ring-3 focus:ring-[#E89A26]/15 focus:outline-none'
  const iconClass =
    'pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#9B8A84] transition-colors group-focus-within:text-[#B85100]'

  const hasMinLength = password.length >= 8
  const hasUppercase = /[A-Z]/.test(password)
  const hasNumber = /\d/.test(password)
  const isPasswordValid = hasMinLength && hasUppercase && hasNumber

  return (
    <div
      className={`absolute top-0 z-20 h-full w-full overflow-y-auto bg-[#FFFDFB] transition-all duration-700 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] lg:left-[42%] lg:w-[58%] ${!isRegister ? 'hidden lg:pointer-events-none lg:block lg:translate-x-[16%] lg:opacity-0' : 'block lg:translate-x-0 lg:opacity-100'}`}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[450px] flex-col items-center justify-center px-7 py-7 sm:px-10 lg:px-6">
        {logo}
        <h1 className="mb-2 text-center text-3xl font-bold text-[#2D211D]">Criar conta</h1>
        <p className="mb-6 text-center text-sm font-medium text-[#7D6B64]">
          Cadastre os dados administrativos da empresa.
        </p>

        <form onSubmit={handleRegister} className="w-full space-y-3">
          <div className={inputGroupClass}>
            <div className={iconClass}>
              <PiBuildings size={20} />
            </div>
            <input
              type="text"
              placeholder="Nome da empresa"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              className={inputClass}
              autoComplete="organization"
              required
            />
          </div>
          <div className={inputGroupClass}>
            <div className={iconClass}>
              <PiFileText size={20} />
            </div>
            <input
              type="text"
              placeholder="CNPJ (opcional)"
              value={cnpj}
              onChange={(event) => setCnpj(formatCnpj(event.target.value))}
              className={inputClass}
              inputMode="numeric"
            />
          </div>
          <div className={inputGroupClass}>
            <div className={iconClass}>
              <PiEnvelope size={20} />
            </div>
            <input
              type="email"
              placeholder="E-mail administrativo"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
              autoComplete="email"
              required
            />
          </div>
          <div className={inputGroupClass}>
            <div className={iconClass}>
              <PiLock size={20} />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Criar senha"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} pr-11`}
              autoComplete="new-password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-[#9B8A84] transition-colors hover:text-[#B85100]"
              aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
            >
              <PiEye size={20} />
            </button>
          </div>
          {password.length > 0 && (
            <div className="w-full rounded-md border border-[#E8D7C5] bg-[#FFF7E8] px-3 py-2.5">
              <p className="mb-2 text-[10px] font-bold text-[#8C5A32] uppercase">
                Requisitos de senha
              </p>
              <div className="grid gap-1.5 sm:grid-cols-3 sm:gap-2">
                <Requirement met={hasMinLength} label="8 caracteres" />
                <Requirement met={hasUppercase} label="Uma maiúscula" />
                <Requirement met={hasNumber} label="Um número" />
              </div>
            </div>
          )}

          <Button
            type="submit"
            className="mt-2 h-[52px] w-full rounded-md bg-[#D10000] text-sm font-bold text-white shadow-[0_10px_24px_rgba(209,0,0,0.18)] transition-all hover:bg-[#B80000] hover:shadow-[0_12px_28px_rgba(209,0,0,0.24)]"
            disabled={isLoading || !isPasswordValid}
          >
            {isLoading ? 'Registrando...' : 'Cadastrar empresa'}
          </Button>
        </form>

        <div className="mt-5 text-center lg:hidden">
          <p className="text-xs text-[#7D6B64]">
            Já tem uma conta?{' '}
            <button
              onClick={() => setIsRegister(false)}
              className="cursor-pointer font-bold text-[#B85100] hover:underline"
            >
              Fazer Login
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
