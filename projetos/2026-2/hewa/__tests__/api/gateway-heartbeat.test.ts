import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/gateways/heartbeat/route'

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  contact: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
}))

vi.mock('@/utils/supabase/admin', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => {
        const query = { eq: mocks.eq, maybeSingle: mocks.lookup }
        mocks.eq.mockReturnValue(query)
        return query
      },
      update: mocks.update,
    }),
  }),
}))

const gateway = { id: 'gateway-1', id_empresa: 'empresa-1', ativo: true, provisionado: true }
const request = (
  headers = { Authorization: 'Bearer secret', 'X-Gateway-MAC': 'aa-bb-cc-dd-ee-ff' },
) => new Request('http://localhost/api/gateways/heartbeat', { method: 'POST', headers })

describe('presenca do gateway', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.lookup.mockResolvedValue({ data: gateway, error: null })
    mocks.contact.mockResolvedValue({ data: { id: gateway.id }, error: null })
    const query = {
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: mocks.contact,
    }
    mocks.update.mockReturnValue(query)
  })

  it('registra contato sem exigir medicao e sem retornar credenciais', async () => {
    const response = await POST(request())
    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect(mocks.eq).toHaveBeenCalledWith('gateway_secret', 'secret')
    expect(mocks.eq).toHaveBeenCalledWith('mac_address', 'AA:BB:CC:DD:EE:FF')
    const contact = mocks.update.mock.calls[0][0].ultimo_contato
    expect(Math.abs(Date.now() - Date.parse(contact))).toBeLessThan(1000)
  })

  it.each([
    { Authorization: '', 'X-Gateway-MAC': 'AA:BB:CC:DD:EE:FF' },
    { Authorization: 'Bearer secret', 'X-Gateway-MAC': 'invalido' },
  ])('recusa headers invalidos antes de consultar o banco', async (headers) => {
    expect((await POST(request(headers))).status).toBe(401)
    expect(mocks.lookup).not.toHaveBeenCalled()
  })

  it('recusa secret ou MAC desconhecido', async () => {
    mocks.lookup.mockResolvedValue({ data: null, error: null })
    expect((await POST(request())).status).toBe(401)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it.each([
    { ...gateway, ativo: false },
    { ...gateway, id_empresa: null },
    { ...gateway, provisionado: false },
  ])('recusa gateway indisponivel', async (data) => {
    mocks.lookup.mockResolvedValue({ data, error: null })
    expect((await POST(request())).status).toBe(403)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('informa falha ao consultar o banco', async () => {
    mocks.lookup.mockResolvedValue({ data: null, error: { message: 'erro' } })
    expect((await POST(request())).status).toBe(500)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('nao confirma presenca se a atualizacao falhar', async () => {
    mocks.contact.mockResolvedValue({ data: null, error: { message: 'erro' } })
    expect((await POST(request())).status).toBe(500)
  })

  it('nao confirma presenca se o gateway foi desativado durante a requisicao', async () => {
    mocks.contact.mockResolvedValue({ data: null, error: null })
    expect((await POST(request())).status).toBe(403)
  })
})
