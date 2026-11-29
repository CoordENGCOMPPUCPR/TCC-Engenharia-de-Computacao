import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/relatorios/route'

const mockGetUser = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}))

describe('Relatórios API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('bloqueia a geração sem usuário autenticado', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const response = await GET(new NextRequest('http://localhost:3000/api/relatorios'))

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Usuário não autenticado.' })
  })
})
