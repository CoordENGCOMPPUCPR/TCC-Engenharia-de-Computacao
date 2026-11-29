import type { NextRequest } from 'next/server'
import type { ProfileMetadata } from '@/types/dashboard'
import { createServiceRoleClient } from '@/utils/supabase/admin'
import { createClient } from '@/utils/supabase/server'

const AVATAR_BUCKET = 'hewa-avatars'
const MAX_AVATAR_SIZE = 2 * 1024 * 1024
const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp']

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return Response.json({ error: 'Sessao invalida.' }, { status: 401 })
  }

  const formData = await request.formData()
  const file = formData.get('avatar')

  if (
    !(file instanceof File) ||
    !allowedMimeTypes.includes(file.type) ||
    file.size > MAX_AVATAR_SIZE
  ) {
    return Response.json(
      { error: 'Envie uma imagem JPEG, PNG ou WebP de ate 2 MB.' },
      { status: 400 },
    )
  }

  const supabaseAdmin = createServiceRoleClient()
  await supabaseAdmin.storage.createBucket(AVATAR_BUCKET, {
    public: true,
    fileSizeLimit: String(MAX_AVATAR_SIZE),
    allowedMimeTypes,
  })

  const path = `empresas/${user.id}/avatar`
  const { error: uploadError } = await supabaseAdmin.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '3600',
    })

  if (uploadError) {
    console.error('[API Perfil Avatar ERRO]', uploadError.message)
    return Response.json({ error: 'Nao foi possivel enviar a foto.' }, { status: 500 })
  }

  const { data: publicUrlData } = supabaseAdmin.storage.from(AVATAR_BUCKET).getPublicUrl(path)
  const avatarUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`

  const { error: metadataError } = await supabase.auth.updateUser({
    data: { ...(user.user_metadata as ProfileMetadata), avatar_url: avatarUrl },
  })

  if (metadataError) {
    console.error('[API Perfil Avatar Metadata ERRO]', metadataError.message)
    return Response.json(
      { error: 'A foto foi enviada, mas nao foi possivel vincula-la ao perfil.' },
      { status: 500 },
    )
  }

  return Response.json({ avatarUrl })
}
