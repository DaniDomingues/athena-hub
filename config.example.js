// Copie este arquivo para config.js e preencha os valores.
//   cp config.example.js config.js
// O config.js NAO vai para o Git (esta no .gitignore).
window.ATHENA_CONFIG = {
  // Endereco da edge function "hub". Exemplo (troque pelo seu projeto):
  // "https://SEU-PROJETO.supabase.co/functions/v1/hub"
  API_URL: "",
  // Opcional. Chave publica (anon/publishable) do Supabase, necessaria so se
  // voce publicar a funcao COM verificacao de JWT. Nunca coloque aqui a
  // HUB_ACCESS_KEY nem a service role.
  API_KEY: ""
};
