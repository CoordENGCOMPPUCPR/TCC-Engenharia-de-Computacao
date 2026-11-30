import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/colaboradores/route'

const mockGetUser = vi.fn()
const mockGatewayMaybeSingle = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: mockGatewayMaybeSingle,
    })),
  })),
}))

describe('Colaboradores API (POST)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({ data: { user: { id: 'empresa-1' } } })
  })

  it('deve bloquear o cadastro quando a empresa nao possui gateway ativo', async () => {
    mockGatewayMaybeSingle.mockResolvedValue({ data: null, error: null })

    const response = await POST(
      new NextRequest('http://localhost:3000/api/colaboradores', {
        method: 'POST',
        body: JSON.stringify({ nome: 'Maria', idade: 35 }),
      }),
    )
    const data = await response.json()

    expect(response.status).toBe(409)
    expect(data.error).toContain('gateway')
  })
})
