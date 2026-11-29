import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { PATCH } from '@/app/api/colaboradores/[id]/route'

const mockGetUser = vi.fn()
const mockRpc = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
  })),
}))

describe('Colaboradores API (PATCH)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({ data: { user: { id: 'empresa-1' } } })
    mockRpc.mockResolvedValue({ data: 'colaborador-1', error: null })
  })

  it('deve atualizar o colaborador e substituir o wearable pela funcao do banco', async () => {
    const response = await PATCH(
      new NextRequest('http://localhost:3000/api/colaboradores/colaborador-1', {
        method: 'PATCH',
        body: JSON.stringify({
          nome: 'Maria Silva',
          idade: 35,
          cargo: 'Operadora',
          setor: 'Forja',
          wearable_id: 'wearable-novo',
        }),
      }),
      { params: Promise.resolve({ id: 'colaborador-1' }) },
    )

    expect(response.status).toBe(200)
    expect(mockRpc).toHaveBeenCalledWith('atualizar_colaborador_com_wearable', {
      p_colaborador_id: 'colaborador-1',
      p_nome: 'Maria Silva',
      p_idade: 35,
      p_cargo: 'Operadora',
      p_setor: 'Forja',
      p_novo_wearable_id: 'wearable-novo',
    })
  })

  it('deve bloquear a atualizacao sem usuario autenticado', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const response = await PATCH(
      new NextRequest('http://localhost:3000/api/colaboradores/colaborador-1', {
        method: 'PATCH',
        body: JSON.stringify({ nome: 'Maria', idade: 35 }),
      }),
      { params: Promise.resolve({ id: 'colaborador-1' }) },
    )

    expect(response.status).toBe(401)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('deve informar quando o novo wearable nao esta mais disponivel', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicado' } })

    const response = await PATCH(
      new NextRequest('http://localhost:3000/api/colaboradores/colaborador-1', {
        method: 'PATCH',
        body: JSON.stringify({ nome: 'Maria', idade: 35, wearable_id: 'wearable-em-uso' }),
      }),
      { params: Promise.resolve({ id: 'colaborador-1' }) },
    )
    const data = await response.json()

    expect(response.status).toBe(409)
    expect(data.error).toContain('disponivel')
  })
})
