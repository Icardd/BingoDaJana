# 🎄 Natal da Jana — Bingo de Natal em Família

Bingo online em tempo real: o anfitrião sorteia, a família joga pelo celular com um simples link.
Front em **React + Vite**, backend em **uma função serverless da Vercel** (`/api/game`) e banco/tempo real no **Supabase**.

## Como funciona (resumo)

- **Anfitrião**: clica em *Criar sala*, recebe um código de 5 letras e o painel do sorteador (sorteio com animação, histórico, participantes online, pedidos de bingo).
- **Participantes**: abrem o link (ou digitam o código), informam só o nome e ganham uma cartela 5×5 exclusiva. Marcam os números **manualmente**.
- **GRITAR BINGO!**: o jogo **para para todos**. A tela de todo mundo é tomada por *“Fulano gritou BINGO! — Validando a cartela…”* e o sorteio fica travado. O servidor confere a cartela **original** contra os números **realmente sorteados** (as marcações do participante não contam; linha, coluna, diagonal ou cartela cheia; o centro LIVRE vale como preenchido) e mostra o resultado **só ao anfitrião**, em tela cheia, com a cartela. Ele então escolhe:
  - **🏆 Confirmar BINGO** (só aparece se a cartela realmente confere): celebra para todos e mantém a partida pausada;
  - **▶ Retomar o jogo**: volta a sortear com os mesmos números e cartelas (a pessoa não bingou, ou vocês querem seguir jogando — por exemplo, trocar para *cartela cheia* e continuar).
  - Se duas pessoas gritarem no mesmo instante, vale quem chegou primeiro ao servidor; a outra recebe um aviso.
- **Segurança**: sorteio, pausa, encerramento e modalidade só funcionam com a chave secreta do anfitrião (guardada no navegador de quem criou a sala). Todas as escritas passam pelo servidor; o navegador só *lê* o tempo real.
- **Sem repetição**: o banco tem `unique (room_id, number)`, então um número nunca sai duas vezes na mesma partida.

## 1. Criar o banco no Supabase (≈5 min)

1. Crie uma conta em <https://supabase.com> e um projeto novo (plano gratuito basta).
2. Menu **SQL Editor → New query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Isso cria as tabelas, as regras de segurança (RLS) e ativa o Realtime.
3. Menu **Project Settings → API** e anote:
   - **Project URL**
   - **anon public** key
   - **service_role** key (⚠️ secreta — nunca coloque no front nem publique)

## 2. Subir no GitHub

```bash
git init && git add . && git commit -m "Bingo de Natal"
# crie um repositório no GitHub e faça o push
```

## 3. Hospedar na Vercel

1. <https://vercel.com> → **Add New → Project** → importe o repositório. O preset *Vite* é detectado sozinho.
2. Em **Environment Variables**, cadastre as 4 variáveis:

| Nome | Valor |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | chave **service_role** |
| `VITE_SUPABASE_URL` | Project URL (a mesma) |
| `VITE_SUPABASE_ANON_KEY` | chave **anon public** |

3. Clique em **Deploy**. Pronto: o link `https://seu-projeto.vercel.app` já é o bingo.
   (Se mudar variáveis depois, faça um *Redeploy*.)

### Já tinha o banco criado antes da conferência de bingo?

Rode **uma vez** o arquivo [`supabase/migracao-conferencia-bingo.sql`](supabase/migracao-conferencia-bingo.sql) no SQL Editor do Supabase **antes** de fazer o deploy da nova versão (ele só adiciona o estado *validating* e a coluna `resolution`; não apaga nada). Quem cria o banco agora já recebe tudo pelo `schema.sql`.

## 4. No dia do almoço 🎁

1. Abra o site, toque em **Criar sala** e depois em **📲 Convidar** para mandar o link no WhatsApp da família.
2. A família abre o link, digita o nome e já tem cartela.
3. Toque em **Começar e sortear**. Se alguém gritar bingo, todos veem a tela de conferência e o seu painel abre a cartela para você confirmar ou retomar.
4. Guarde o **link de recuperação** do painel caso precise trocar de aparelho.

Dicas: *Nova partida* zera tudo e dá cartelas novas; a modalidade (linha ou cartela cheia) pode ser trocada a qualquer momento.

## Rodar localmente

```bash
npm install
cp .env.example .env.local   # preencha com as chaves do Supabase
npx vercel dev               # roda o front e o /api juntos (http://localhost:3000)
npm test                     # testes da lógica do jogo (sorteio, cartelas, validação, permissões)
```

> Sem as variáveis `VITE_...` o app continua funcionando, apenas atualizando por consulta a cada ~3 s em vez de tempo real instantâneo.

## Estrutura

```
api/game.js            função serverless (única rota POST)
api/_lib/cards.js      geração de cartelas e validação do bingo
api/_lib/logic.js      regras: salas, entrada, sorteio, marcação, bingo, permissões
api/_lib/store.js      acesso ao Supabase
supabase/schema.sql    tabelas + RLS + realtime
supabase/migracao-*.sql  migração para bancos já criados
src/                   interface (Home, Participante, Anfitrião)
test/                  testes automatizados
```
