# Chatbot multiusuário

Trabalho final da disciplina Tópicos em Computação Aplicada (UFPI, 2026.2).

Aplicação de chatbot em que vários usuários conversam ao mesmo tempo. Cada usuário recebe um ID de sessão único (UUID) quando se conecta, e o histórico de cada conversa fica isolado das demais.

## Sumário

1. [Acesso rápido](#acesso-rápido)
2. [Como funciona](#como-funciona)
3. [Tecnologias e decisões técnicas](#tecnologias-e-decisões-técnicas)
4. [Estrutura do repositório](#estrutura-do-repositório)
5. [Como rodar localmente](#como-rodar-localmente)
6. [Autenticação e perfil](#autenticação-e-perfil)
7. [Documentação da API](#documentação-da-api)
8. [Teste de concorrência](#teste-de-concorrência)
9. [Publicação](#publicação)
10. [Limitações conhecidas](#limitações-conhecidas)
11. [Equipe](#equipe)

## Acesso rápido

| O quê | Endereço |
|---|---|
| Interface de chat (AWS) | http://18.118.163.6:8000/ |
| Endpoint público da API (AWS) | http://18.118.163.6:8000 |
| Documentação interativa (Swagger) | http://18.118.163.6:8000/docs |
| Alternativa: interface e API no Render | https://chatbot-tca.onrender.com/ |
| Código-fonte | https://github.com/rafaell-mns/chatbot-tca |

> A publicação principal está em uma instância EC2 da AWS. O Render fica como alternativa: no plano gratuito dele, o serviço entra em repouso depois de um tempo sem acessos, e a primeira requisição depois disso pode levar mais de meio minuto.

### Teste rápido pela API

Em três comandos (no Prompt de Comando, Linux ou Mac):

```bash
# 1. Criar uma sessão e copiar o session_id da resposta
curl -X POST http://18.118.163.6:8000/sessions

# 2. Fazer uma pergunta (troque COLE-O-ID-AQUI pelo session_id)
curl -X POST http://18.118.163.6:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"session_id": "COLE-O-ID-AQUI", "message": "Olá!"}'

# 3. Ver o histórico da sessão
curl http://18.118.163.6:8000/sessions/COLE-O-ID-AQUI/history
```

## Como funciona

1. O cliente chama `POST /sessions` e recebe um `session_id` (UUID).
2. A cada pergunta, o cliente chama `POST /chat` com o `session_id` e a mensagem.
3. O servidor acrescenta a mensagem ao histórico daquela sessão, envia o histórico ao modelo de linguagem e devolve a resposta.
4. Sessões diferentes nunca compartilham histórico.

## Tecnologias e decisões técnicas

### Escolhas

| Parte | Escolha | Por quê |
|---|---|---|
| Backend | Python + FastAPI | Suporta concorrência com `async`, gera a documentação da API automaticamente e valida os dados. |
| Servidor | Uvicorn | Servidor ASGI que acompanha o FastAPI. |
| LLM | OpenRouter | Uma única API dá acesso a vários modelos, inclusive gratuitos, sem custo para o projeto. |
| Modelo | `openrouter/free` | Roteador que escolhe um modelo gratuito disponível. A lista pode ser fixada pela variável `LLM_MODELS`. |
| Sessões | UUID + dicionário em memória | O enunciado aceita histórico efêmero, e a solução evita dependências extras. |
| Frontend | HTML, CSS e JavaScript puros | Interface simples, sem etapa de build. |

### Decisões técnicas

- **Concorrência:** a chamada ao LLM roda em `asyncio.to_thread`, então uma resposta lenta de um usuário não trava os outros.
- **Lock por sessão:** mensagens da mesma sessão são processadas em ordem, e sessões diferentes não se bloqueiam.
- **Tolerância a falhas:** se um modelo falhar ou responder vazio, o servidor tenta o próximo da lista `LLM_MODELS`. Se todos falharem, a API devolve o erro 502.
- **Limite de contexto:** só as últimas 20 mensagens do histórico são enviadas ao modelo, com timeout de 45 segundos por chamada.
- **Sessão perdida:** se a sessão deixar de existir, a API responde 404 e o frontend cria uma nova automaticamente.

## Estrutura do repositório

```text
chatbot-tca/
├── backend/
│   ├── main.py               # app FastAPI, CORS e rota /health
│   ├── routes.py             # rotas da API
│   ├── session_manager.py    # sessões em memória (UUID, histórico, lock)
│   ├── llm_service.py        # integração com o OpenRouter
│   ├── test_concorrencia.py  # teste com vários usuários simultâneos
│   └── requirements.txt
├── frontend/
│   └── index.html            # interface de chat (escolhe o backend: AWS ou Render)
├── .env.example
└── README.md
```

## Como rodar localmente

Pré-requisito: Python 3.11 ou superior.

### 1. Clonar o repositório

```bash
git clone https://github.com/rafaell-mns/chatbot-tca.git
cd chatbot-tca
```

### 2. Criar o arquivo `.env` na raiz do projeto

Copie o `.env.example` para `.env` e preencha as chaves (depois de alterar o `.env`, reinicie o servidor):

```text
OPENROUTER_API_KEY=sua_chave_aqui
LLM_MOCK=0
LLM_MODELS=openrouter/free
SECRET_KEY=troque-por-um-texto-longo-e-aleatorio
```

| Variável | Para que serve |
|---|---|
| `OPENROUTER_API_KEY` | Chave da API do OpenRouter (https://openrouter.ai). |
| `LLM_MOCK` | Com `1`, o servidor responde com texto simulado, sem chamar o LLM. Útil para testes de carga. |
| `LLM_MODELS` | Modelos separados por vírgula, em ordem de prioridade. |
| `SECRET_KEY` | Chave que assina os tokens de login. **Obrigatória**: sem ela o login responde erro 500. Para gerar: `python -c "import secrets; print(secrets.token_hex(32))"`. |
| `CORS_ORIGINS` | Opcional. Endereços extras autorizados a chamar a API pelo navegador, separados por vírgula. Por padrão: `http://127.0.0.1:8000` e `http://localhost:8000`. |

O arquivo `.env` não vai para o GitHub (está no `.gitignore`).

### 3. Instalar as dependências e iniciar o backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Linux/Mac: source venv/bin/activate
pip install -r ../requirements.txt
uvicorn main:app --reload
```

O servidor sobe em `http://127.0.0.1:8000`, e a documentação interativa fica em `http://127.0.0.1:8000/docs`.

### 4. Abrir a interface

Com o backend rodando, abra `http://127.0.0.1:8000/` no navegador. O próprio backend entrega a interface (`frontend/index.html`), e a página usa o mesmo endereço da API.

A interface também pode ser aberta direto do computador (dois cliques no arquivo). Nesse caso, ela usa o backend da AWS por padrão. Para escolher o backend, acrescente um parâmetro ao endereço:

| Endereço | Backend usado |
|---|---|
| `index.html?api=aws` | AWS (http://18.118.163.6:8000) |
| `index.html?api=render` | Render (https://chatbot-tca.onrender.com) |

## Autenticação e perfil

Cadastro, login, proteção de rotas e edição de perfil (RF-001 e parte do RF-006). Para rodar, siga a seção anterior; lembre de definir a `SECRET_KEY` no `.env`.

### Rotas

| Método | Rota | Proteção | Descrição |
|---|---|---|---|
| POST | `/auth/register` | pública | Cadastro (JSON). Retorna `201` |
| POST | `/auth/login` | pública | Login (formulário). Retorna o token |
| GET | `/auth/me` | token | Dados do usuário logado |
| GET | `/users/me` | token | Perfil do usuário logado |
| PATCH | `/users/me` | token | Edita nome e/ou descrição |
| POST | `/users/me/imagem` | token | Envia a imagem de perfil (campo `arquivo`) |
| DELETE | `/users/me/imagem` | token | Remove a imagem de perfil |
| GET | `/media/perfil/<arquivo>` | pública | Serve as imagens de perfil |

#### Cadastro

Corpo JSON: `nome_completo`, `username`, `email`, `senha` (obrigatórios) e `descricao` (opcional).

- `username`: 3 a 50 caracteres (letras, números e `_`), salvo em minúsculas.
- `senha`: 8 a 72 bytes.
- `nome_completo`: de 2 a 150 caracteres.
- `409` se o username ou o e-mail já existirem; `422` se os dados forem inválidos.

#### Login

Os dados vão como **formulário** (`application/x-www-form-urlencoded`), não como JSON:

- `username`: o username ou o e-mail
- `password`: a senha

Resposta: `{"access_token": "...", "token_type": "bearer"}`. O token vale 60 minutos. Usuário inexistente e senha errada retornam a mesma mensagem (`401`).

#### Usando o token

Em toda rota protegida, enviar o cabeçalho:

```
Authorization: Bearer <access_token>
```

Exemplo em JavaScript:

```js
const resp = await fetch("/auth/login", {
  method: "POST",
  body: new URLSearchParams({ username, password }),
});
const { access_token } = await resp.json();
localStorage.setItem("token", access_token);

// requisição protegida
fetch("/users/me", { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
```

#### Perfil

- `PATCH /users/me` altera só os campos enviados: `nome_completo` (não pode ficar vazio) e `descricao` (até 500 caracteres; `null` apaga). Tentar alterar `email`, `username` ou `senha` por essa rota retorna `422`.
- Imagem de perfil: PNG, JPG ou WEBP, com no máximo 2 MB. O formato é verificado pelo conteúdo do arquivo (`400` se inválido, `413` se grande demais). O nome salvo é gerado pelo sistema, e a imagem anterior é apagada ao trocar. No banco fica só o caminho (`/media/perfil/...`).

### Como proteger uma rota nova

```python
from fastapi import Depends
from dependencies import get_current_user
from models import User

@router.get("/arquivos")
def listar(usuario: User = Depends(get_current_user)):
    # usuario.id é o dono; filtrar sempre por ele
    ...
```

Sem token, ou com token inválido ou expirado, a rota responde `401` automaticamente.

### Arquivos

| Arquivo | Função |
|---|---|
| `database.py` | Conexão com o banco (SQLite por padrão, em `backend/app.db`) e `get_db` |
| `models.py` | Tabela `users` |
| `schemas.py` | Formatos de entrada e saída da API (a resposta nunca inclui senha) |
| `security.py` | Hash de senha (bcrypt) e criação/validação do token (JWT) |
| `dependencies.py` | `get_current_user`, que entrega o usuário logado |
| `auth_routes.py` | Cadastro, login e `/auth/me` |
| `profile_routes.py` | Perfil e imagem de perfil |

### Decisões de segurança

- A senha nunca é guardada: o banco guarda só o hash (bcrypt).
- A resposta da API nunca devolve senha nem hash.
- O token é assinado com a `SECRET_KEY` e expira em 60 minutos.
- Uploads de imagem são validados por conteúdo e tamanho, e salvos com nome gerado pelo sistema.

### Avisos para o grupo

- **PDFs não podem ir para `uploads/perfil`**, pois essa pasta é pública (`/media/perfil`). Os PDFs devem ficar em outra pasta, sem URL pública, e ser entregues por uma rota protegida que confira o dono.
- O projeto não usa migrações. Se uma coluna da tabela `users` mudar, apague `backend/app.db` e suba o servidor de novo.
- No deploy (EC2), definir a `SECRET_KEY` no `.env` do servidor.

## Documentação da API

URL base: `http://18.118.163.6:8000` (AWS). A mesma API também responde no Render, em `https://chatbot-tca.onrender.com`.

| Método | Rota | Descrição |
|---|---|---|
| POST | `/sessions` | Cria uma sessão |
| POST | `/chat` | Envia uma pergunta e recebe a resposta |
| GET | `/sessions/{session_id}/history` | Devolve o histórico da sessão |
| DELETE | `/sessions/{session_id}` | Apaga a sessão |
| GET | `/health` | Verifica se o servidor está no ar |

### POST /sessions

Cria uma sessão e devolve o ID único.

```bash
curl -X POST http://18.118.163.6:8000/sessions
```

Resposta (200):

```json
{ "session_id": "04daf7df-8d3a-4c26-930c-2f24a0eefcf6" }
```

### POST /chat

Envia uma pergunta dentro de uma sessão e recebe a resposta do modelo.

Corpo da requisição:

```json
{ "session_id": "04daf7df-8d3a-4c26-930c-2f24a0eefcf6", "message": "Olá! Pode me ajudar a organizar meus estudos?" }
```

```bash
curl -X POST http://18.118.163.6:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"session_id": "COLE-O-ID-AQUI", "message": "Olá!"}'
```

Resposta (200):

```json
{ "session_id": "04daf7df-8d3a-4c26-930c-2f24a0eefcf6", "reply": "Olá! Claro, vamos organizar..." }
```

### GET /sessions/{session_id}/history

Devolve o histórico da sessão.

```bash
curl http://18.118.163.6:8000/sessions/COLE-O-ID-AQUI/history
```

Resposta (200):

```json
{
  "history": [
    { "role": "user", "content": "Olá!" },
    { "role": "assistant", "content": "Olá! Como posso ajudar?" }
  ]
}
```

### DELETE /sessions/{session_id}

Apaga a sessão e o histórico dela.

```bash
curl -X DELETE http://18.118.163.6:8000/sessions/COLE-O-ID-AQUI
```

Resposta (200):

```json
{ "deleted": true }
```

### GET /health

Verifica se o servidor está no ar.

```json
{ "status": "ok" }
```

### Códigos de erro

As respostas de erro vêm no formato `{ "detail": "mensagem explicando o problema" }`.

| Código | Quando acontece |
|---|---|
| 404 | A sessão não existe (ID errado, ou o servidor reiniciou). Crie outra com `POST /sessions`. |
| 422 | Corpo inválido, por exemplo `message` vazia ou ausente. |
| 502 | O modelo de linguagem falhou. A pergunta é removida do histórico, e o cliente pode tentar de novo. |

> **Windows:** os exemplos com `curl` funcionam no Prompt de Comando (cmd), no Linux e no Mac. No PowerShell, o `curl` é um apelido de outro comando e as aspas do JSON são alteradas. Nele, use o Swagger em `/docs` ou o comando `Invoke-RestMethod`.

## Teste de concorrência

O script `backend/test_concorrencia.py` simula vários usuários ao mesmo tempo e confere se cada sessão tem UUID próprio e histórico isolado.

```bash
cd backend
python test_concorrencia.py http://127.0.0.1:8000 20
```

O último número é a quantidade de usuários simultâneos. Para testar sem gastar chamadas ao LLM, inicie o servidor com `LLM_MOCK=1` no `.env`.

## Publicação

### AWS EC2 (principal)

O backend está publicado em uma instância EC2 da AWS e acessível pela internet em http://18.118.163.6:8000.

- O servidor roda com o Uvicorn do ambiente virtual do projeto, escutando em todos os endereços (`0.0.0.0`) na porta 8000: `uvicorn main:app --host 0.0.0.0 --port 8000`, a partir da pasta `backend`.
- O processo é gerenciado como serviço do systemd (`chatbot.service`), habilitado para iniciar junto com a instância e com reinício automático (`Restart=always`). Ele continua rodando mesmo sem nenhum terminal aberto.
- A porta 8000 está liberada no Security Group da instância.
- A chave do OpenRouter, a `SECRET_KEY` e as demais variáveis ficam em um arquivo `.env` na pasta `backend/` da instância, fora do repositório. Sem a `SECRET_KEY`, o login não funciona.
- Ao atualizar o código na instância (`git pull`), rode também `pip install -r ../requirements.txt` dentro de `backend/` e reinicie o serviço (`sudo systemctl restart chatbot`).
- Mantenha **um único worker**, porque as sessões ficam na memória do processo.

### Render (alternativa)

O mesmo backend também está publicado como Web Service no Render, em https://chatbot-tca.onrender.com. As variáveis (`OPENROUTER_API_KEY`, `LLM_MODELS`) ficam configuradas no painel do Render, e não no repositório.

## Limitações conhecidas

- O histórico fica em memória: ele é perdido quando o servidor reinicia ou entra em repouso. Nesse caso, a interface cria uma sessão nova e avisa o usuário.
- O modelo `openrouter/free` escolhe modelos gratuitos, então a velocidade e o estilo das respostas podem variar entre uma mensagem e outra.
- O endereço da AWS usa HTTP, sem criptografia. Por isso, a página servida pelo Render (que usa HTTPS) usa o próprio Render, e não a AWS, para não ser bloqueada pelo navegador.
- A instância não usa IP elástico, então o IP público (`18.118.163.6`) muda se ela for parada e iniciada de novo (reiniciar não muda). Se isso acontecer, o endereço da AWS neste README e no `index.html` precisa ser atualizado.
- No plano gratuito do Render, a primeira requisição depois de um período parado é lenta.

## Equipe

- Bernardo Cavalcante
- Cauã Martins
- Francisco Rafael
- Samara Feitosa
