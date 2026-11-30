import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DELETE } from '@/app/api/gateways/[id]/route'
import { POST } from '@/app/api/gateways/route'

const mockGetUser = vi.fn()
const mockUpdate = vi.fn()
const mockMaybeSingle = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}))

vi.mock('@/utils/supabase/admin', () => ({
  createServiceRoleClient: vi.fn(() => ({
    from: vi.fn(() => ({ update: mockUpdate })),
  })),
}))

describe('Gateways API (POST)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({ data: { user: { id: 'empresa-1' } } })
    mockUpdate.mockReturnValue({
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: mockMaybeSingle,
    })
  })

  it('deve exigir a selecao de um gateway detectado', async () => {
    const request = new Request('http://localhost:3000/api/gateways', {
      method: 'POST',
      body: JSON.stringify({ nome: 'Gateway Teste' }),
    })

    const response = await POST(request)

    expect(response.status).toBe(400)
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('deve vincular o gateway detectado a empresa autenticada', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'gateway-1',
        nome: 'Gateway Teste',
        mac_address: 'AA:BB:CC:DD:EE:FF',
        provisionado: false,
        ativo: true,
        criado_em: '2026-08-01T00:00:00Z',
        ultimo_contato: '2026-08-02T00:00:00Z',
      },
      error: null,
    })

    const request = new Request('http://localhost:3000/api/gateways', {
      method: 'POST',
      body: JSON.stringify({ nome: 'Gateway Teste', gateway_id: 'gateway-1' }),
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(201)
    expect(data).not.toHaveProperty('gateway_secret')
    expect(mockUpdate).toHaveBeenCalledWith({
      id_empresa: 'empresa-1',
      nome: 'Gateway Teste',
    })
  })

  it('deve remover o gateway da empresa sem apagar seu registro', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { id: 'gateway-1' }, error: null })

    const response = await DELETE(new Request('http://localhost:3000/api/gateways/gateway-1'), {
      params: Promise.resolve({ id: 'gateway-1' }),
    })

    expect(response.status).toBe(204)
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        id_empresa: null,
        nome: 'Gateway detectado',
        provisionado: false,
        ultimo_contato: null,
      }),
    )
  })
})
