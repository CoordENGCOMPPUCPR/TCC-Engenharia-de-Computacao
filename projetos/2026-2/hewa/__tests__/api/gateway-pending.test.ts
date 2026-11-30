import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/gateways/pending/route'

const mockGetUser = vi.fn()
const mockOrder = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}))

vi.mock('@/utils/supabase/admin', () => ({
  createServiceRoleClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      order: mockOrder,
    })),
  })),
}))

describe('Gateways pendentes API (GET)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deve exigir uma empresa autenticada', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const response = await GET()

    expect(response.status).toBe(401)
  })

  it('deve listar os gateways detectados recentemente', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'empresa-1' } } })
    mockOrder.mockResolvedValue({
      data: [
        {
          id: 'gateway-1',
          mac_address: 'AA:BB:CC:DD:EE:FF',
          ultimo_contato: '2026-08-02T00:00:00Z',
        },
      ],
      error: null,
    })

    const response = await GET()
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data).toHaveLength(1)
    expect(data[0].mac_address).toBe('AA:BB:CC:DD:EE:FF')
  })
})
