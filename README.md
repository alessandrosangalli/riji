# Tarefas

Tarefas diárias, minimalistas, com timer. Web app instalável (PWA) que roda no celular, sem servidor:
os dados ficam no próprio aparelho ou num arquivo `Tarefas.json` no Google Drive de quem faz login.

- **Com timer**: ▶ inicia uma contagem; ao fim apita, vibra e marca como feita.
- **Só checkbox**: marcar e desmarcar.
- **Horários por dia da semana**: a mesma tarefa pode ter horários e durações diferentes em dias diferentes.
- **Um dia só**: tarefa avulsa numa data.

## Stack

Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · Zustand 5 · Zod 4 · vite-plugin-pwa · Vitest.
Login com Google Identity Services e Drive REST via `fetch` (escopo `drive.file`: o app só enxerga os arquivos que ele mesmo criou).

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm run test:run
npm run build
```

Sem `VITE_GOOGLE_CLIENT_ID` o app roda só no modo sem login (localStorage).

## Ativar o Google Drive

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **Google Drive API**.
2. Em *Google Auth Platform → Branding/Audience*, configure a tela de consentimento (tipo **External**) e adicione seu e-mail como usuário de teste.
   O escopo `drive.file` não é sensível, então dá para publicar o app sem verificação do Google.
3. Em *Clients*, crie um **OAuth client ID** do tipo *Web application* com estas origens JavaScript autorizadas:
   - `http://localhost:5173`
   - `https://<seu-usuario>.github.io`
4. Local: copie `.env.example` para `.env.local` e preencha `VITE_GOOGLE_CLIENT_ID`.
5. GitHub: em *Settings → Secrets and variables → Actions*, crie o secret `VITE_GOOGLE_CLIENT_ID`.

Não é preciso API key nem client secret.

## Publicar no GitHub Pages

O workflow `.github/workflows/deploy.yml` testa, compila e publica a cada push na `main`.
No repositório, em *Settings → Pages*, escolha **Source: GitHub Actions**.

## Como os dados são salvos

- Sempre em `localStorage` (funciona offline).
- No modo Google, também em `Tarefas.json` no Drive, ~1 s depois de cada mudança.
  Ao abrir o app ou voltar para ele, a versão mais recente (por `updatedAt`) vence.
- O token do Google dura 1 hora; quando expira aparece **Reconectar** ao lado da data.
