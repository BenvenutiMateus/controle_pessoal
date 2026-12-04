# Controle Pessoal no GitHub Pages

Este repositório agora tem uma interface estática em `index.html`, com login e dados hospedados no Supabase. O GitHub Pages publica o site, mas não executa Python nem guarda segredos de servidor. A versão HTML usa o novo banco Supabase e não copia dados do Turso automaticamente.

## O que está incluído

- Cadastro, login e redefinição de senha por e-mail com Supabase Auth.
- Painel mensal, cadastro/edição/exclusão de receitas e despesas.
- Tarefas e acompanhamento diário de rotinas.
- Isolamento de dados por usuário usando Row Level Security (RLS).
- Interface responsiva em um único `index.html`.

O orçamento ainda não estava implementado no app anterior. A inserção inteligente por Gemini não está incluída nesta versão estática: uma chave Gemini não pode ser colocada no navegador com segurança; para isso é necessário um backend ou função serverless.

## Configuração do Supabase

1. Crie um projeto em [supabase.com](https://supabase.com/) e guarde a senha do banco em local seguro.
2. No painel do projeto, abra **SQL Editor**, crie uma consulta e execute todo o conteúdo de [`supabase-schema.sql`](./supabase-schema.sql). Isso cria as tabelas e ativa as políticas RLS para que cada conta veja e altere somente os próprios dados.
3. Para encontrar os valores, no painel do projeto abra **Connect**. Na opção **Framework**, escolha **JavaScript** (ou Vanilla JavaScript) se disponível. O exemplo de configuração mostra o **Project URL** e a chave pública `publishable` (ou `anon` em projetos antigos). Alternativamente, abra **Project Settings → API Keys** e copie o **Project URL** e a chave **Publishable key**. Não use a opção **Direct connection string**.
4. No GitHub, abra o repositório e vá a **Settings → Secrets and variables → Actions → New repository secret**. Cadastre:
   - `SUPABASE_URL`: o Project URL, no formato `https://....supabase.co`.
   - `SUPABASE_PUBLISHABLE_KEY`: a chave `sb_publishable_...`. Em projetos antigos, pode usar temporariamente a chave pública `anon`.
5. O workflow `.github/workflows/pages.yml` lê esses valores ao publicar o site e os insere no HTML gerado. Não é necessário editar `index.html` com as chaves. Por compatibilidade, o workflow também aceita o secret antigo `SUPABASE_ANON_KEY` se `SUPABASE_PUBLISHABLE_KEY` não existir.

O URL e a chave `publishable`/`anon` são públicos por natureza em um frontend: depois da publicação, qualquer visitante pode vê-los no código do site. Guardá-los em Actions Secrets só evita colocá-los no repositório; **não os torna secretos no site publicado**. A chave publicável não é uma senha administrativa; a proteção depende das políticas RLS instaladas pelo SQL. **Nunca** coloque no HTML, no workflow ou em Actions Secrets uma chave `service_role`/`sb_secret_`, senha do banco, token Turso ou chave Gemini.

## Login e endereços de redirecionamento

No Supabase, abra **Authentication → URL Configuration**:

- Defina **Site URL** como o endereço do site, por exemplo `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.
- Em **Redirect URLs**, adicione também esse endereço. Se usar domínio próprio, adicione o domínio correspondente.
- Em **Authentication → Providers → Email**, mantenha habilitado o provedor de e-mail.

O cadastro usa e-mail e senha (mínimo de 8 caracteres); se a confirmação de e-mail estiver habilitada, confirme a mensagem recebida antes de entrar. O link de redefinição de senha volta para o endereço do site configurado.

## Publicar no GitHub Pages

1. Cadastre os dois Actions Secrets descritos acima (`SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`).
2. Faça commit e push de `index.html`, `supabase-schema.sql` e `.github/workflows/pages.yml` para a branch `main`.
3. No GitHub, abra **Settings → Pages** e, em **Build and deployment**, selecione **GitHub Actions** como fonte.
4. Abra a aba **Actions** e acompanhe o workflow **Deploy static site to GitHub Pages**. Se for a primeira publicação, confirme também que o repositório permite GitHub Actions em **Settings → Actions → General**.
5. Quando o deploy terminar, abra o endereço mostrado em **Settings → Pages**. Em um repositório de projeto, normalmente será `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.
6. Configure esse endereço em **Authentication → URL Configuration** no Supabase, depois teste o cadastro, confirmação de e-mail, login e gravação de um registro.

### Sobre variáveis de ambiente e GitHub Secrets

GitHub Pages entrega HTML, CSS e JavaScript ao navegador; não há variáveis de ambiente privadas em tempo de execução. O workflow usa Actions Secrets como configuração de build, mas os dois valores são incorporados ao JavaScript gerado para o navegador e podem ser inspecionados após o deploy. Isso é esperado para o URL e a chave publicável do Supabase. Segredos de servidor exigiriam um backend separado ou função serverless.

## Dados que já estão no Turso

Os registros Turso existentes não são importados automaticamente. Exporte as tabelas necessárias do Turso para CSV e importe-as nas tabelas do Supabase, preenchendo `user_id` com o ID da conta Supabase correta. Faça uma cópia de segurança antes da migração e não compartilhe tokens Turso. Cada usuário precisa receber seus próprios registros; não importe dados pessoais sem definir a conta proprietária.
