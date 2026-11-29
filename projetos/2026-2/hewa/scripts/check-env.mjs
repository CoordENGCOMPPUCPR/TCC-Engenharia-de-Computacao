const required = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_PUBLISHABLE_KEY', 'BYPASS_SUPABASE_KEY']

const missing = required.filter((key) => !process.env[key])

if (missing.length > 0) {
  console.error(`❌ Variáveis de ambiente obrigatórias ausentes: ${missing.join(', ')}`)
  console.error(
    `Certifique-se de configurar essas variáveis no GitHub Actions ou no seu .env.local`,
  )
  process.exit(1)
}

console.log('✅ Todas as variáveis de ambiente obrigatórias estão presentes.')
