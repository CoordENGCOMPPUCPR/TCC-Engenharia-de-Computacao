import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/gateways/activate/route'

const mockGatewayLookup = vi.fn()
const mockGatewayInsert = vi.fn()
const mockGatewayUpdate = vi.fn()
const mockContactUpdate = vi.fn()
const mockActivationUpdate = vi.fn()

vi.mock('@/utils/supabase/admin', () => ({
  createServiceRoleClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: mockGatewayLookup })),
      })),
      insert: mockGatewayInsert,
      update: mockGatewayUpdate,
    })),
  })),
}))

describe('Gateway activation API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGatewayInsert.mockResolvedValue({ error: null })
    mockGatewayUpdate.mockReturnValue({
      eq: vi.fn().mockReturnThis(),
      is: mockContactUpdate,
      select: vi.fn(() => ({ maybeSingle: mockActivationUpdate })),
    })
    mockContactUpdate.mockResolvedValue({ error: null })
  })

  it('deve recusar uma requisicao sem MAC valido', async () => {
    const response = await POST(
      new Request('http://localhost:3000/api/gateways/activate', { method: 'POST' }),
    )

    expect(response.status).toBe(400)
  })

  it('deve registrar um gateway desconhecido como pendente', async () => {
    mockGatewayLookup.mockResolvedValue({ data: null, error: null })

    const response = await POST(
      new Request('http://localhost:3000/api/gateways/activate', {
        method: 'POST',
        headers: { 'X-Gateway-MAC': 'aa-bb-cc-dd-ee-ff' },
      }),
    )

    expect(response.status).toBe(202)
    expect(await response.json()).toEqual({
      status: 'aguardando_vinculo',
      mac_address: 'AA:BB:CC:DD:EE:FF',
    })
    expect(mockGatewayInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id_empresa: null,
        mac_address: 'AA:BB:CC:DD:EE:FF',
        provisionado: false,
      }),
    )
  })

  it('deve manter um gateway sem empresa como pendente', async () => {
    mockGatewayLookup.mockResolvedValue({
      data: {
        id: 'gateway-1',
        id_empresa: null,
        gateway_secret: 'segredo-do-gateway',
        ativo: true,
        provisionado: false,
      },
      error: null,
    })

    const response = await POST(
      new Request('http://localhost:3000/api/gateways/activate', {
        method: 'POST',
        headers: { 'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF' },
      }),
    )

    expect(response.status).toBe(202)
    expect(mockContactUpdate).toHaveBeenCalledWith('id_empresa', null)
  })

  it('deve entregar a credencial depois do vinculo com a empresa', async () => {
    mockGatewayLookup.mockResolvedValue({
      data: {
        id: 'gateway-1',
        id_empresa: 'empresa-1',
        gateway_secret: 'segredo-do-gateway',
        ativo: true,
        provisionado: false,
      },
      error: null,
    })
    mockActivationUpdate.mockResolvedValue({ data: { id: 'gateway-1' }, error: null })

    const response = await POST(
      new Request('http://localhost:3000/api/gateways/activate', {
        method: 'POST',
        headers: { 'X-Gateway-MAC': 'aa-bb-cc-dd-ee-ff' },
      }),
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('segredo-do-gateway')
  })

  it('nao deve expor novamente a credencial de um gateway provisionado', async () => {
    mockGatewayLookup.mockResolvedValue({
      data: {
        id: 'gateway-1',
        id_empresa: 'empresa-1',
        gateway_secret: 'segredo-do-gateway',
        ativo: true,
        provisionado: true,
      },
      error: null,
    })

    const response = await POST(
      new Request('http://localhost:3000/api/gateways/activate', {
        method: 'POST',
        headers: { 'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF' },
      }),
    )

    expect(response.status).toBe(409)
  })
})
