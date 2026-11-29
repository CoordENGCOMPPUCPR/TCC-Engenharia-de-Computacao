/**
 * PATCH /api/telemetria/[id]
 * Atualiza parcialmente um registro de telemetria.
 * Útil para corrigir campos ou vincular um id_colaborador posteriormente.
 */
export async function PATCH() {
  console.error('[API Telemetria PATCH ERRO] Tentativa bloqueada de alterar telemetria.')
  return Response.json(
    { error: 'Operação não permitida por razões de auditoria.' },
    { status: 405 },
  )
}

/**
 * DELETE /api/telemetria/[id]
 * Remove um registro de telemetria pelo ID.
 */
export async function DELETE() {
  console.error('[API Telemetria DELETE ERRO] Tentativa bloqueada de deletar telemetria.')
  return Response.json(
    { error: 'Operação não permitida por razões de auditoria.' },
    { status: 405 },
  )
}
