# ZeroMs

Site em Next.js para login e armazenamento de projetos (arquivos `.zip`, `.exe` e pastas) usando **Vercel Blob**.

## Recursos
- Tela de login (usuário + senha) com sessão via cookie HTTP-only.
- Dashboard com listagem, busca, upload e exclusão de arquivos.
- Upload de múltiplos arquivos e de pastas (via seleção de pasta).
- Tema preto e roxo, responsivo.

## Configuração

Crie um arquivo `.env.local` (ou configure as variáveis na Vercel):

```env
APP_USER=seu_usuario
APP_PASSWORD=sua_senha
SESSION_SECRET=uma_chave_longa_aleatoria

# Criado automaticamente ao conectar um Blob Store na Vercel
BLOB_READ_WRITE_TOKEN=...
```

### Vercel Blob (obrigatório para uploads)
1. Na Vercel, abra o projeto.
2. Vá em **Storage** > **Create Database/Store** > **Blob**.
3. Conecte o Blob Store ao projeto (isso adiciona `BLOB_READ_WRITE_TOKEN`).
4. Faça o deploy.

## Rodando localmente

```bash
npm install
npm run dev
```

Acesse http://localhost:3000

## Nota importante sobre `.exe`
A Vercel é uma plataforma serverless e **não executa binários `.exe`** como um servidor de aplicação/host de processo.  
Este projeto permite **hospedar/armazenar e baixar** seus `.exe` com segurança. Para executar um `.exe` continuamente na nuvem, use um servidor Windows (VPS) dedicado.

