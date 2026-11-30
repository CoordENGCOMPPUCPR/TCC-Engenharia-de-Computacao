import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/telemetria/historico/route'

const mocks = vi.hoisted(() => ({ user: vi.fn(), from: vi.fn(), range: vi.fn(), in: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: mocks.user }, from: mocks.from })),
}))
const id = '11111111-1111-4111-8111-111111111111'
const url = `http://localhost/api/telemetria/historico?colaborador=${id}`

describe('API de histórico', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.user.mockResolvedValue({ data: { user: { id: 'company' } } })
    const query = {
      select: vi.fn().mockReturnThis(),
      in: mocks.in.mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: mocks.range,
    }
    mocks.from.mockReturnValue(query)
    mocks.range.mockResolvedValue({ data: [], error: null })
  })

  it('exige autenticação antes de consultar os dados', async () => {
    mocks.user.mockResolvedValue({ data: { user: null } })
    expect((await GET(new Request(url))).status).toBe(401)
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('recusa seleção acima de 10 colaboradores e identificadores inválidos', async () => {
    const query = new URLSearchParams(
      Array.from({ length: 11 }, (_, i) => [
        'colaborador',
        `${i.toString().padStart(8, '0')}-1111-4111-8111-111111111111`,
      ]),
    )
    expect(
      (await GET(new Request(`http://localhost/api/telemetria/historico?${query}`))).status,
    ).toBe(400)
    expect(
      (await GET(new Request('http://localhost/api/telemetria/historico?colaborador=invalid')))
        .status,
    ).toBe(400)
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('carrega páginas adicionais sem limitar o histórico aos primeiros mil registros', async () => {
    const row = {
      id_colaborador: id,
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: 1,
      frequencia_cardiaca: 80,
      temperatura_corporal: 34,
      temperatura_ambiente: 28,
      umidade_relativa: 50,
      frequencia_cardiaca_valida: true,
      temperatura_contato_valida: true,
      ambiente_valido: true,
    }
    mocks.range
      .mockResolvedValueOnce({ data: Array.from({ length: 1000 }, () => row), error: null })
      .mockResolvedValueOnce({ data: [{ ...row, nivel_alerta: 2 }], error: null })
    const response = await GET(new Request(url))
    const result = await response.json()
    expect(response.status).toBe(200)
    expect(mocks.in).toHaveBeenCalledWith('id_colaborador', [id])
    expect(mocks.range).toHaveBeenNthCalledWith(2, 1000, 1999)
    expect(result.points[0].values.nivel_alerta).toBe(2)
    expect(result.to - result.from).toBe(30 * 60_000)
  })

  it('não retorna histórico parcial quando uma página falha', async () => {
    mocks.range.mockResolvedValue({ data: null, error: { message: 'connection failed' } })
    expect((await GET(new Request(url))).status).toBe(500)
  })
})
