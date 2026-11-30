import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GET, POST } from '@/app/api/telemetria/route'
import { NextRequest } from 'next/server'

// Mock global do Supabase Server Client (GET)
vi.mock('@/utils/supabase/server', () => {
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({
        data: [{ id: 1, nivel_alerta: 0 }],
        error: null,
      }),
    })),
  }
})

// Mock global do Supabase Admin Client (POST)
const mockSingle = vi.fn()
const mockGatewayUpdate = vi.fn(() => ({
  eq: vi.fn().mockResolvedValue({ error: null }),
}))
const mockInsert = vi.fn()
const mockWearableMaybeSingle = vi.fn()
const mockWearableInsert = vi.fn()
const mockColaboradorSingle = vi.fn()
const mockWearableUpdate = vi.fn(() => ({
  eq: vi.fn().mockResolvedValue({ error: null }),
}))

vi.mock('@/utils/supabase/admin', () => {
  return {
    createServiceRoleClient: vi.fn(() => ({
      from: vi.fn((table) => {
        if (table === 'gateways') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: mockSingle,
            update: mockGatewayUpdate,
          }
        }
        if (table === 'wearables') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: mockWearableMaybeSingle,
            insert: mockWearableInsert,
            update: mockWearableUpdate,
          }
        }
        if (table === 'telemetria') {
          return {
            insert: mockInsert,
          }
        }
        if (table === 'colaboradores') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: mockColaboradorSingle,
          }
        }
      }),
    })),
  }
})

describe('Telemetria API (GET / POST)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('GET /api/telemetria', () => {
    it('deve retornar a lista de telemetrias com status 200', async () => {
      const request = new NextRequest('http://localhost:3000/api/telemetria?limit=10')
      const response = await GET(request)
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toHaveLength(1)
      expect(data[0].nivel_alerta).toBe(0)
    })
  })

  describe('POST /api/telemetria', () => {
    it.each(['hi', 'psi', 'fc'])(
      'preserva a origem simulada %s no historico',
      async (criterion) => {
        mockSingle.mockResolvedValueOnce({
          data: { id: 1, id_empresa: 'empresa-1', ativo: true },
          error: null,
        })
        mockWearableMaybeSingle.mockResolvedValueOnce({
          data: { id: 2, id_empresa: 'empresa-1', id_colaborador: 3, ativo: true },
          error: null,
        })
        mockColaboradorSingle.mockResolvedValueOnce({ data: { idade: 30 }, error: null })
        mockInsert.mockReturnValue({
          select: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { id: 10 }, error: null }),
        })
        const response = await POST(
          new NextRequest('http://localhost:3000/api/telemetria', {
            method: 'POST',
            headers: { Authorization: 'Bearer super-secret', 'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF' },
            body: JSON.stringify({
              mac_address: '00:11:22:33:44:55',
              nivel_alerta: 2,
              simulacao: true,
              criterio_simulado: criterion,
            }),
          }),
        )
        expect(response.status).toBe(201)
        expect(mockInsert).toHaveBeenCalledWith(
          expect.objectContaining({
            nivel_alerta: 2,
            status_alerta: `sim_critico_${criterion}`,
          }),
        )
      },
    )

    it('rejeita simulacao sem criterio conhecido', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { id: 1, id_empresa: 'empresa-1', ativo: true },
        error: null,
      })
      const response = await POST(
        new NextRequest('http://localhost:3000/api/telemetria', {
          method: 'POST',
          headers: { Authorization: 'Bearer super-secret', 'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF' },
          body: JSON.stringify({
            mac_address: '00:11:22:33:44:55',
            nivel_alerta: 1,
            simulacao: true,
          }),
        }),
      )
      expect(response.status).toBe(400)
      expect(mockInsert).not.toHaveBeenCalled()
    })

    it('deve retornar 401 se nao enviar o Authorization Header', async () => {
      const request = new NextRequest('http://localhost:3000/api/telemetria', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      const response = await POST(request)
      expect(response.status).toBe(401)
    })

    it('deve retornar 401 se nao enviar o MAC do gateway', async () => {
      const request = new NextRequest('http://localhost:3000/api/telemetria', {
        method: 'POST',
        headers: { Authorization: 'Bearer super-secret' },
        body: JSON.stringify({ mac_address: '00:11:22:33:44:55' }),
      })

      const response = await POST(request)
      expect(response.status).toBe(401)
    })

    it('deve retornar 201 Created quando o payload e autenticacao estao corretos', async () => {
      // Configura os mocks para fingir que achou o gateway e o wearable
      mockSingle.mockResolvedValueOnce({
        data: { id: 1, id_empresa: 'empresa-1', ativo: true },
        error: null,
      }) // Gateway
      mockWearableMaybeSingle.mockResolvedValueOnce({
        data: { id: 2, id_empresa: 'empresa-1', id_colaborador: 3, ativo: true },
        error: null,
      }) // Wearable
      mockColaboradorSingle.mockResolvedValueOnce({
        data: { idade: 35 },
        error: null,
      })
      mockInsert.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { id: 10, temperatura_corporal: 37 },
          error: null,
        }),
      })

      const request = new NextRequest('http://localhost:3000/api/telemetria', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer super-secret',
          'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF',
        },
        body: JSON.stringify({
          mac_address: '00:11:22:33:44:55',
          nivel_alerta: 2,
          status_alerta: 'normal',
          frequencia_cardiaca: 82,
          temperatura_corporal: 31.2,
          temperatura_ambiente: 27.4,
          umidade_relativa: 61.5,
          frequencia_cardiaca_valida: false,
          temperatura_contato_valida: true,
          ambiente_valido: true,
          risco_fisiologico_disponivel: false,
          detalhes_risco: {
            heat_index: { nivel: 2, valor: 42 },
            pseudo_psi: null,
            fc_sustentada: null,
          },
        }),
      })

      const response = await POST(request)
      expect(response.status).toBe(201)
      expect(response.headers.get('X-Worker-Age')).toBe('35')
      expect(mockGatewayUpdate).toHaveBeenCalledWith({ ultimo_contato: expect.any(String) })
      expect(mockInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          nivel_alerta: 2,
          status_alerta: 'critico',
          frequencia_cardiaca: 82,
          detalhes_risco: {
            heat_index: { nivel: 2, valor: 42 },
            pseudo_psi: null,
            fc_sustentada: null,
          },
          frequencia_cardiaca_valida: false,
          temperatura_contato_valida: true,
          ambiente_valido: true,
          risco_fisiologico_disponivel: false,
        }),
      )
    })

    it('deve rejeitar nivel de alerta fora do intervalo permitido', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { id: 1, id_empresa: 'empresa-1', ativo: true },
        error: null,
      })

      const request = new NextRequest('http://localhost:3000/api/telemetria', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer super-secret',
          'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF',
        },
        body: JSON.stringify({
          mac_address: '00:11:22:33:44:55',
          nivel_alerta: 3,
          status_alerta: 'critico',
        }),
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(400)
      expect(data).toEqual({
        error: 'Invalid nivel_alerta. Expected an integer between 0 and 2.',
      })
      expect(mockWearableMaybeSingle).not.toHaveBeenCalled()
      expect(mockInsert).not.toHaveBeenCalled()
    })

    it('deve registrar um wearable desconhecido como aguardando vinculo', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { id: 1, id_empresa: 'empresa-1', ativo: true },
        error: null,
      })
      mockWearableMaybeSingle.mockResolvedValueOnce({ data: null, error: null })
      mockWearableInsert.mockResolvedValueOnce({ error: null })

      const request = new NextRequest('http://localhost:3000/api/telemetria', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer super-secret',
          'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF',
        },
        body: JSON.stringify({
          mac_address: '00-11-22-33-44-55',
          nivel_alerta: 0,
        }),
      })

      const response = await POST(request)
      const data = await response.json()

      expect(response.status).toBe(202)
      expect(data).toEqual({
        status: 'aguardando_vinculo',
        mac_address: '00:11:22:33:44:55',
      })
    })
  })
})
