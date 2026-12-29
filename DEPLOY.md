# Publicação do NeuroDrive 2.0

Este guia cobre o jogo web. Para hospedar uma partida na rede local, consulte [Jogar no pendrive](JOGAR-NO-PENDRIVE.md). Os instaladores de Windows e Linux têm um ciclo de publicação separado.

## Atualizar uma instalação existente

1. Escolha o mesmo commit para o frontend e o backend. Confira se há um backup recuperável do PostgreSQL antes de aplicar mudanças no banco.
2. Execute os testes abaixo. Se mudar a física, a IA ou as recompensas, valide também uma corrida completa em um ambiente de teste.
3. Combine uma janela sem corridas ou recompensas pendentes. O servidor mantém as salas e as validações em andamento na memória. Reiniciá-lo interrompe essas operações.
4. Publique o backend e confira `GET /health` no serviço. O [Blueprint](render.yaml) desativa o deploy automático. Confira a revisão efetivamente publicada no painel.
5. Publique o frontend com as funções de `api/`. Se a Vercel estiver configurada para publicar a cada push, coordene essa etapa antes de enviar a mudança. Confirme que as duas revisões coincidem.
6. Faça as verificações de produção e peça aos jogadores com abas antigas que recarreguem o jogo.

### Testes locais

Use Node.js 22 a partir de 22.13.0, conforme [package.json](package.json). Execute na raiz do repositório. No PowerShell, use `npm.cmd` se a execução de scripts estiver bloqueada.

```sh
npm ci
npm run test:cloud
node output/tests/solo-rewards.cjs
node output/tests/bot-learning.cjs
node output/tests/online-stages.cjs
node output/tests/online-stages.cjs --rally
node output/tests/downloads.cjs
npm run build
```

O teste de nuvem usa PostgreSQL local via PGlite. Ele não acessa o banco de produção. Para jogar localmente com SQLite, use `npm start`. Para iniciar o servidor PostgreSQL com as variáveis configuradas, use `npm run start:cloud`.

## Configurar um ambiente novo

### Banco de dados

O backend usa PostgreSQL e contas próprias do jogo. A inicialização aplica [cloud-schema.sql](server/cloud-schema.sql) no esquema privado `neurodrive`. A conexão precisa das permissões para criar e atualizar os objetos desse esquema. Mantenha-o fora dos esquemas expostos pela Data API.

Confira as permissões em um console privado. As consultas abaixo leem somente metadados. Espere uma linha por tabela com `rowsecurity` verdadeiro e acesso ao esquema falso para os dois papéis da API, quando existirem.

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'neurodrive'
ORDER BY tablename;

SELECT rolname, has_schema_privilege(rolname, 'neurodrive', 'USAGE') AS acesso
FROM pg_roles
WHERE rolname IN ('anon', 'authenticated');
```

A publicação não importa contas SQLite. A importação é uma operação separada para um destino vazio. Consulte [o script de migração](scripts/migrate-accounts.cjs) antes de planejar uma transferência.

### Backend no Render

Use o diretório raiz, uma instância, build `npm ci`, inicialização `node server/cloud.cjs` e verificação de saúde em `/health`. Confira o plano e a região no painel antes de provisionar. O servidor usa a porta fornecida em `PORT`.

| Variável | Configuração no backend |
| --- | --- |
| `NODE_ENV` | `production` |
| `FRONTEND_ORIGIN` | Origem HTTPS do site que enviará os pedidos e abrirá o WebSocket. |
| `BACKEND_ORIGIN` | Origem HTTPS pública do serviço do jogo. |
| `DATABASE_URL` | Conexão PostgreSQL privada com usuário, senha, host e banco. No Supabase, use o Session pooler. |
| `DATABASE_CA` | Certificado da autoridade em PEM, se necessário para validar a cadeia TLS. |
| `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` | Opcionais para fotos dos pilotos. Configure ambas no backend e o bucket `neurodrive-avatars` com leitura pública dos avatares. |

Use apenas protocolo e domínio nas origens, sem caminho, parâmetros ou credenciais. Uma URL de prévia é uma origem diferente. As validações estão em [startup-config.cjs](server/startup-config.cjs).

### Frontend na Vercel

Use a raiz do repositório e o [vercel.json](vercel.json). O build executa `node scripts/build-frontend.cjs` e gera `dist/`. Configure `BACKEND_ORIGIN` com a mesma origem HTTPS do backend. Publique novamente ao alterar essa variável.

O navegador chama a API HTTP na origem do site. O [proxy](api/%5B...path%5D.js) encaminha as requisições e preserva parâmetros e cookies. Conserve os arquivos das rotas aninhadas em `api/solo/`, `api/drift/`, `api/races/` e `api/tutorial/`. O WebSocket conecta diretamente ao backend em `/online`.

**Credenciais ficam no ambiente privado do backend.** Não coloque a conexão do banco ou a chave de serviço no frontend, nos instaladores, em exemplos, capturas de tela ou logs. Consulte as [orientações do Supabase sobre chaves](https://supabase.com/docs/guides/getting-started/api-keys). Se uma credencial real for publicada, [revogue ou substitua a credencial exposta](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) antes de avaliar a limpeza do histórico.

## Conferir a publicação

| Verificação | Resultado esperado |
| --- | --- |
| Backend, `GET /health` | HTTP 200 e `{"ok":true}`. Indica que o processo iniciou, sem testar cada consulta ao banco. |
| Site, `GET /api/config` | JSON com `online` verdadeiro e endereço WebSocket seguro terminado em `/online`. |
| Site, `GET /api/drift/board?track=arena` sem sessão | HTTP 401 em JSON. Uma página HTML ou texto com 404 sugere que a rota aninhada não chegou ao backend. |
| Site, `GET /api/catalog` | Catálogo em JSON. O proxy atende essa rota localmente, por isso ela sozinha não valida o backend. |
| Conta de teste | Entrar, recarregar e conferir saldo, garagem e perfil. |
| Corrida solo com conta | Verificar início, chegada e consulta da recompensa em `/api/solo/start`, `/api/solo/finish` e `/api/solo/result`. Confirmar o resultado após recarregar. |
| Online | Com duas contas de teste, criar sala, entrar, classificar, correr e verificar o resultado e a revanche. |

O servidor reproduz a corrida solo para validar os comandos. O aprendizado dos bots usa essa mesma simulação. Nas provas elegíveis, o resumo fica em `workshop.botPaceV1` após a corrida. No online com bots, o servidor tenta salvar o resumo na conta do anfitrião ao encerrar a prova. Essa mudança usa o campo existente e dispensa um serviço de treinamento separado.

## Diagnóstico e retorno à versão anterior

- **503 no proxy** — Confira se a origem do backend está definida no ambiente correto da Vercel e começa com HTTPS.
- **502 ou resposta inválida** — Verifique a saúde do serviço, a revisão publicada e os logs privados. O proxy espera JSON e limita a espera a 15 segundos.
- **403 ao enviar dados** — Compare a origem da página aberta com `FRONTEND_ORIGIN`. Confira também a origem usada pelo WebSocket.
- **Erro de certificado** — Confira o host e a CA do banco. Mantenha a validação TLS habilitada.
- **Regressão** — Interrompa novas partidas, confira a compatibilidade do esquema e restaure as revisões compatíveis do backend e frontend. Se houve troca de serviço, restaure a origem anterior na Vercel e publique novamente. Repita as verificações acima. Reverter o código não desfaz alterações no banco.

---

© 2026 NeuroDrive — Todos os direitos reservados.
