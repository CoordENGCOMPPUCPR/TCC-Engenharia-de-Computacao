import type { NextRequest } from 'next/server'
import type {
  ColaboradorListItem,
  ColaboradorRequestBody,
  ColaboradorWearable,
} from '@/types/colaboradores'
import { createClient } from '@/utils/supabase/server'

/**
 * GET /api/colaboradores
 * Retorna todos os colaboradores cadastrados.
 */
export async function GET(_request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  const { data: colaboradores, error } = await supabase
    .from('colaboradores')
    .select('id, nome, idade, cargo, setor, id_empresa, criado_em, avatar_url')
    .eq('id_empresa', user.id)
    .order('nome', { ascending: true })

  if (error) {
    console.error('[API Colaboradores GET ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao buscar colaboradores.' }, { status: 500 })
  }

  const { data: wearables, error: wearablesError } = await supabase
    .from('wearables')
    .select('id, id_colaborador, mac_address, ultimo_contato, ativo')
    .eq('id_empresa', user.id)
    .not('id_colaborador', 'is', null)
    .order('ultimo_contato', { ascending: false, nullsFirst: false })

  if (wearablesError) {
    console.error('[API Colaboradores GET ERRO - Wearables]', wearablesError.message)
    return Response.json({ error: 'Erro interno ao buscar os wearables.' }, { status: 500 })
  }

  const wearablesPorColaborador = new Map<string, ColaboradorWearable>()
  for (const wearable of wearables ?? []) {
    if (wearable.id_colaborador && !wearablesPorColaborador.has(wearable.id_colaborador)) {
      wearablesPorColaborador.set(wearable.id_colaborador, {
        id: wearable.id,
        mac_address: wearable.mac_address,
        ultimo_contato: wearable.ultimo_contato,
        ativo: wearable.ativo,
      })
    }
  }

  const resultado: ColaboradorListItem[] = (colaboradores ?? []).map((colaborador) => ({
    ...colaborador,
    wearable: wearablesPorColaborador.get(colaborador.id) ?? null,
  }))

  return Response.json(resultado)
}

/**
 * POST /api/colaboradores
 * Cria um novo colaborador.
 * Body: { nome: string, idade: number, cargo?: string, setor?: string, wearable_id?: string }
 */
export async function POST(request: NextRequest) {
  const body = (await request.json()) as ColaboradorRequestBody

  const { nome, cargo, setor, wearable_id } = body
  const idade = Number(body.idade)

  if (!nome) {
    return Response.json({ error: 'O campo "nome" é obrigatório.' }, { status: 400 })
  }

  if (!Number.isInteger(idade) || idade < 18 || idade > 100) {
    return Response.json(
      { error: 'Informe uma idade valida entre 18 e 100 anos.' },
      { status: 400 },
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { data: gateway, error: gatewayError } = await supabase
    .from('gateways')
    .select('id')
    .eq('id_empresa', user.id)
    .eq('ativo', true)
    .eq('provisionado', true)
    .limit(1)
    .maybeSingle()

  if (gatewayError) {
    console.error('[API Colaboradores POST ERRO - Gateway]', gatewayError.message)
    return Response.json({ error: 'Nao foi possivel validar o gateway.' }, { status: 500 })
  }

  if (!gateway) {
    return Response.json(
      { error: 'Cadastre e ative um gateway antes de adicionar colaboradores.' },
      { status: 409 },
    )
  }

  if (wearable_id) {
    const { data: wearable, error: wearableError } = await supabase
      .from('wearables')
      .select('id, id_colaborador')
      .eq('id', wearable_id)
      .eq('id_empresa', user.id)
      .maybeSingle()

    if (wearableError) {
      console.error('[API Colaboradores POST ERRO - Wearable]', wearableError.message)
      return Response.json({ error: 'Nao foi possivel validar o wearable.' }, { status: 500 })
    }

    if (!wearable) {
      return Response.json({ error: 'Wearable nao encontrado para esta empresa.' }, { status: 404 })
    }

    if (wearable.id_colaborador) {
      return Response.json({ error: 'Este wearable ja esta vinculado.' }, { status: 409 })
    }
  }

  const { data, error } = await supabase
    .from('colaboradores')
    .insert({ nome, idade, cargo, setor, id_empresa: user.id })
    .select('id, nome, idade, cargo, setor, id_empresa, criado_em, avatar_url')
    .single()

  if (error) {
    console.error('[API Colaboradores POST ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao processar o cadastro.' }, { status: 500 })
  }

  if (wearable_id) {
    const { data: linkedWearable, error: linkError } = await supabase
      .from('wearables')
      .update({ id_colaborador: data.id })
      .eq('id', wearable_id)
      .eq('id_empresa', user.id)
      .is('id_colaborador', null)
      .select('id')
      .maybeSingle()

    if (linkError || !linkedWearable) {
      const { error: rollbackError } = await supabase
        .from('colaboradores')
        .delete()
        .eq('id', data.id)
        .eq('id_empresa', user.id)

      if (rollbackError) {
        console.error('[API Colaboradores POST ERRO - Rollback]', rollbackError.message)
      }

      return Response.json(
        { error: 'O wearable deixou de estar disponivel. Tente novamente.' },
        { status: 409 },
      )
    }
  }

  return Response.json(data, { status: 201 })
}
