// =====================================================================
// Auriverde Posto 66 · configuração do banco compartilhado (Supabase)
//   - supabaseUrl: endereço do projeto no Supabase
//   - supabaseKey: chave publicável (feita para ficar no app)
// NUNCA coloque aqui a "service_role" / "secret key" nem a senha do banco.
// Se deixar em branco, o app funciona só no aparelho (sem compartilhar).
// =====================================================================
window.AURIVERDE_CONFIG = {
  supabaseUrl: 'https://udhktokpkquupxcupeij.supabase.co',
  supabaseKey: 'sb_publishable_trMbL2MnXQZ1px8VrfF9Cw_EEjRrxxz',
  // avisos no celular: a chave PÚBLICA VAPID (a privada fica só nos segredos da Edge Function; veja o README)
  vapidPublicKey: 'BCp2MVUFTIQAh_oxMyYDS7vUfECXoeSWAynQpDgJGqMrTbzcmavrUw5DnqU-88PPJzaeLqcEQ-i9MowSF6nQ_tw'
};
