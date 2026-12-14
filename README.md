<div align="center">

# ATHENA

**Planejamento de marketing e organização**

![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)
![Site estático](https://img.shields.io/badge/site-est%C3%A1tico-brightgreen)
![Sem build](https://img.shields.io/badge/build-nenhum-lightgrey)

</div>

![Tela inicial do ATHENA com dados fictícios](docs/img/inicio.jpg)

## O que é

O ATHENA é um hub de planejamento de marketing para equipes pequenas. Tudo em um só lugar, num site de uma página só (HTML, CSS e JavaScript puros, sem framework e sem etapa de build). Os dados ficam num banco que você controla e são compartilhados entre as pessoas da equipe: quem entra com o código da equipe vê e edita o mesmo conteúdo, e as mudanças aparecem para os outros em até 20 segundos.

As telas do aplicativo:

| Aba | Para que serve |
| --- | --- |
| **Início** | Resumo: ações concluídas, conteúdos em andamento, verba de mídia, próxima data, gráficos, calendário do mês e próximas datas. |
| **Planejamento** | Visão do ano (objetivo, público, posicionamento, mensagem, verba) e um bloco para cada trimestre: tema, objetivos, verba, metas com progresso e principais ações com responsável e status. |
| **Calendário editorial** | Feriados e datas comemorativas de 2027, mês a mês, com os conteúdos planejados em cada data, filtro por canal e botão para criar pautas. |
| **Cronograma de conteúdo (Kanban)** | Colunas Ideia, Em produção, Em revisão, Aprovado e Publicado. Arraste os cartões; filtros por mês e canal. |
| **Briefings** | Formulário padrão de projeto (empresa, projeto, público e mensagem, entregas, prazo, verba, aprovação). Copiar texto, baixar em `.md` ou imprimir/PDF. |
| **Plano de mídia** | Linhas de mídia por canal, tipo, período, verba, alcance estimado e resultado esperado, com totais por trimestre e por canal. |
| **Estoque** | Itens de marketing (brindes, impressos, materiais), entradas e saídas, saldo calculado, alerta de estoque mínimo, valor em estoque e exportação em `.csv`. |
| **Projeção** | Estimativa de crescimento e metas do próximo ano a partir da receita mensal, de premissas de PIB e inflação (pode buscar as expectativas do mercado na API pública do Banco Central), do setor e da tendência própria; tabela mensal e funil reverso opcional. É uma estimativa de planejamento, não uma previsão. |
| **Equipe e acesso** | Link de compartilhamento e informações sobre o código de acesso. |

Extras: busca e atalhos (`Ctrl K`), tema claro e escuro, layout para celular, impressão/PDF.

Limitação conhecida: o ano de referência (2027) está fixo no código do front-end.

## Como funciona

```mermaid
flowchart LR
    A[Navegador<br/>index.html] -->|HTTPS + código da equipe| B[Hospedagem estática<br/>serve os arquivos]
    A -->|chamadas à API| C[Edge function hub<br/>confere o código]
    C -->|chave de serviço, só no servidor| D[(Banco de dados<br/>hub_docs, hub_history)]
```

- A hospedagem estática só entrega os arquivos (`index.html`, `config.js`, `demo-data.js`).
- O navegador chama a edge function `hub`. Ela confere o código de acesso e só então lê ou grava no banco.
- As tabelas têm RLS ligado e nenhuma política pública: o banco não é acessível diretamente pelo navegador.

## Pré-requisitos (importante)

O ATHENA **não funciona só com os arquivos**. Para ter dados compartilhados e salvos, você precisa de:

1. **Um banco de dados.** O projeto foi feito para o [Supabase](https://supabase.com) (o plano gratuito serve para começar), usando uma tabela e uma edge function.
2. **Um lugar para hospedar o site estático**, por exemplo Netlify, Vercel, Cloudflare Pages, GitHub Pages ou uma hospedagem comum (Hostinger etc.).

Sem banco configurado, o site abre uma tela pedindo a configuração e oferece o [modo demonstração](#dados-de-exemplo).

## Instalação passo a passo

1. **Crie um projeto no Supabase** (gratuito) em supabase.com.
2. **Crie as tabelas.** No painel, abra *SQL Editor*, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e execute.
3. **Publique a edge function `hub`.** Com a [Supabase CLI](https://supabase.com/docs/guides/cli) instalada e logada:
   ```bash
   supabase link --project-ref SEU_REF_DO_PROJETO
   supabase functions deploy hub --no-verify-jwt --project-ref SEU_REF_DO_PROJETO
   ```
   O código está em [`supabase/functions/hub/index.ts`](supabase/functions/hub/index.ts). O `--no-verify-jwt` é necessário porque o acesso é protegido pelo código da equipe (passo 4), não por login do Supabase. Se preferir criar a função pelo painel, copie o conteúdo do arquivo e desative a opção de verificar JWT.
4. **Defina o código de acesso da equipe** (variável `HUB_ACCESS_KEY`). Escolha algo longo e difícil de adivinhar:
   ```bash
   supabase secrets set HUB_ACCESS_KEY="escolha-um-codigo-longo" --project-ref SEU_REF_DO_PROJETO
   ```
   (Ou em *Edge Functions > Secrets* no painel.) Opcionais: `HUB_AGENT_KEY` (chave de somente leitura para integrações) e `HUB_ALLOWED_ORIGIN` (endereço do seu site, para restringir o CORS).
5. **Configure o front-end.** Copie o arquivo de exemplo e preencha o endereço da função:
   ```bash
   cp config.example.js config.js
   ```
   ```js
   window.ATHENA_CONFIG = {
     API_URL: "https://SEU-PROJETO.supabase.co/functions/v1/hub",
     API_KEY: ""   // opcional, veja os comentários no arquivo
   };
   ```
6. **Hospede os arquivos estáticos** (`index.html`, `config.js`, `demo-data.js`) no serviço de sua escolha. Não há build: basta enviar os arquivos. Para testar localmente, rode `python -m http.server 8000` na pasta e abra `http://localhost:8000`.
7. **Entre.** Abra o site, informe seu nome e o código definido no passo 4. Compartilhe o endereço e o código com a equipe por um canal privado.

## Segurança

- **Nunca faça commit de chaves.** O `config.js` está no `.gitignore`; `.env` também. Não coloque `HUB_ACCESS_KEY`, `HUB_AGENT_KEY` nem a chave de serviço (service role) em nenhum arquivo do repositório.
- A única chave que pode ir no `config.js` é a chave **pública** do Supabase (`API_KEY`), e só se você optar por publicar a função com verificação de JWT. Ela não dá acesso às tabelas.
- O código da equipe é digitado por cada pessoa no navegador; ele **dá acesso total de leitura e edição**. Quem o tiver, edita tudo. O link "Copiar link de acesso" da aba *Equipe e acesso* embute o código no endereço: use só em canais privados.
- Se o site for público na internet, considere colocar a hospedagem atrás de acesso restrito (senha do provedor, Cloudflare Access ou similar) e restringir `HUB_ALLOWED_ORIGIN`.
- A função limita tentativas erradas por IP, mas esse limite fica na memória da instância e é simples. Não substitui um bom código de acesso.
- Para trocar o código, altere `HUB_ACCESS_KEY` no Supabase; todas as pessoas precisam entrar de novo.
- O front-end busca expectativas de mercado na API pública do Banco Central na aba *Projeção* (pode ser desligado na própria aba, escolhendo "Não, usar meus valores").

## Dados de exemplo

Sem `API_URL` no `config.js`, a tela inicial mostra o aviso "Configure o banco" e o botão **Ver demonstração (dados fictícios)**. Ele carrega o conteúdo de [`demo-data.js`](demo-data.js) (uma marca fictícia, "Athena (exemplo)") **somente na memória do navegador**: nada é enviado nem salvo, e ao recarregar a página tudo volta ao início. Se não quiser a demonstração, apague `demo-data.js` e a linha que o carrega no `index.html`.

| Cronograma (Kanban) | Estoque |
| --- | --- |
| ![Kanban com dados fictícios](docs/img/kanban.jpg) | ![Estoque com dados fictícios](docs/img/estoque.jpg) |

## Estrutura de pastas

```
athena-hub/
├── index.html              # o aplicativo (página única)
├── config.example.js       # modelo de configuração (copie para config.js)
├── config.js               # sua configuração (não vai para o Git)
├── demo-data.js            # dados fictícios do modo demonstração
├── supabase/
│   ├── schema.sql          # tabelas hub_docs e hub_history, RLS ligado
│   └── functions/hub/
│       └── index.ts        # edge function (porta de entrada do banco)
├── docs/img/               # capturas de tela (dados fictícios)
├── LICENSE
└── README.md
```

## Licença

[MIT](LICENSE). Use, copie e modifique à vontade.

## Contribuição

Contribuições são bem-vindas: abra uma issue para relatar problemas ou sugerir melhorias e envie pull requests pequenos e focados. Não inclua dados reais, chaves ou endereços de projetos nas contribuições e nas capturas de tela.
