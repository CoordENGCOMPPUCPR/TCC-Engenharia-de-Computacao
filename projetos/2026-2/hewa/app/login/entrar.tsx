'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PiCheckBold, PiEnvelope, PiEye, PiLock } from 'react-icons/pi'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { AuthFormProps, AuthFormSubmitEvent } from '@/types/auth'

export function FormEntrar({ isRegister, setIsRegister, logo }: AuthFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (event: AuthFormSubmitEvent) => {
    event.preventDefault()
    setIsLoading(true)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()

      if (!response.ok) {
        toast.error('Não foi possível entrar', {
          description: data.error || 'Verifique seus dados e tente novamente.',
        })
      } else {
        toast.success('Login realizado com sucesso!', {
          description: 'Bem-vindo de volta ao HeWa.',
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

  return (
    <div
      className={`absolute top-0 z-20 h-full w-full overflow-y-auto bg-[#FFFDFB] transition-all duration-700 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] lg:left-0 lg:w-[58%] ${isRegister ? 'hidden lg:pointer-events-none lg:block lg:-translate-x-[16%] lg:opacity-0' : 'block lg:translate-x-0 lg:opacity-100'}`}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col items-center justify-center px-7 py-8 sm:px-10 lg:px-6">
        {logo}

        <h1 className="mb-2 text-center text-3xl font-bold text-[#2D211D]">Bem-vindo de volta</h1>
        <p className="mb-7 text-center text-sm font-medium text-[#7D6B64]">
          Entre para acompanhar sua equipe em tempo real.
        </p>

        <form onSubmit={handleLogin} className="w-full space-y-4">
          <div className={inputGroupClass}>
            <div className={iconClass}>
              <PiEnvelope size={20} />
            </div>
            <input
              type="email"
              placeholder="E-mail"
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
              placeholder="Senha"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${inputClass} pr-11`}
              autoComplete="current-password"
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

          <div className="flex w-full items-center justify-between gap-3 px-1 pt-1 text-xs">
            <label className="group flex cursor-pointer items-center gap-2">
              <div className="relative flex items-center">
                <input
                  type="checkbox"
                  className="peer h-4 w-4 cursor-pointer appearance-none rounded-[3px] border border-[#CFC3BC] bg-white transition-all checked:border-[#D10000] checked:bg-[#D10000]"
                />
                <PiCheckBold
                  className="pointer-events-none absolute top-[3px] left-[3px] text-white opacity-0 transition-opacity peer-checked:opacity-100"
                  size={10}
                />
              </div>
              <span className="font-medium text-[#7D6B64] group-hover:text-[#2D211D]">
                Lembrar de mim
              </span>
            </label>
            <button
              type="button"
              onClick={() =>
                toast.info('Recuperação de senha', {
                  description: 'Esta funcionalidade ainda está em desenvolvimento.',
                })
              }
              className="cursor-pointer font-semibold text-[#B85100] hover:underline"
            >
              Esqueceu a senha?
            </button>
          </div>

          <Button
            type="submit"
            className="mt-5 h-[52px] w-full rounded-md bg-[#D10000] text-sm font-bold text-white shadow-[0_10px_24px_rgba(209,0,0,0.18)] transition-all hover:bg-[#B80000] hover:shadow-[0_12px_28px_rgba(209,0,0,0.24)]"
            disabled={isLoading}
          >
            {isLoading ? 'Entrando...' : 'Entrar'}
          </Button>
        </form>

        <div className="mt-6 text-center lg:hidden">
          <p className="text-xs text-[#7D6B64]">
            Não tem uma conta?{' '}
            <button
              onClick={() => setIsRegister(true)}
              className="cursor-pointer font-bold text-[#B85100] hover:underline"
            >
              Cadastre-se
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
