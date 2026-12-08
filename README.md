# Aplicação Web de Resumo de Documentos

Projeto final da disciplina Tópicos em Computação Aplicada (UFPI, 2026.2).

Aplicação web para gerenciar documentos PDF e gerar resumos individuais e integrados (vários PDFs em um só resumo) com modelos de LLM. O projeto parte do chatbot multiusuário entregue antes na disciplina e reaproveita a integração com o LLM (`llm_service.py`).

## Sumário

1. [Acesso rápido](#acesso-rápido)
2. [Funcionalidades](#funcionalidades)
3. [Tecnologias e decisões técnicas](#tecnologias-e-decisões-técnicas)
4. [Estrutura do repositório](#estrutura-do-repositório)
5. [Como rodar localmente](#como-rodar-localmente)
6. [API](#api)
7. [Desempenho dos resumos](#desempenho-dos-resumos)
8. [Deploy na AWS](#deploy-na-aws)
9. [Como atualizar o servidor](#como-atualizar-o-servidor)
10. [Limitações conhecidas](#limitações-conhecidas)
11. [Equipe](#equipe)

## Acesso rápido

| O quê | Endereço |
|---|---|
| Aplicação (AWS) | http://18.189.188.10/ |
| Documentação interativa (Swagger) | http://18.189.188.10/docs |
| Código-fonte | https://github.com/rafaell-mns/chatbot-tca |

> O IP público da instância muda se ela for parada e iniciada de novo (reiniciar não muda). Veja [Limitações conhecidas](#limitações-conhecidas).

## Funcionalidades

| Código | Funcionalidade |
|---|---|
| RF-001 | Cadastro e login de usuários, com proteção de dados sensíveis |
| RF-002 | Upload de PDF (até 50 MB, validação de formato, acesso restrito ao dono) |
| RF-003 | Listagem e seleção (individual e múltipla) dos arquivos do usuário |
| RF-004 | Resumo de um único PDF, com armazenamento do resultado |
| RF-005 | Resumo integrado de vários PDFs, com armazenamento do resultado |
| RF-006 | Dashboard pós-login: navegação, edição de perfil, upload, listagem e visualização de documentos e resumos |

## Tecnologias e decisões técnicas

| Parte | Escolha | Por quê |
|---|---|---|
| Backend | Python + FastAPI | Suporta `async`, gera a documentação da API automaticamente e valida os dados. |
| Servidor de aplicação | Uvicorn | Servidor ASGI que acompanha o FastAPI. |
| Banco de dados | SQLite + SQLAlchemy | Guarda usuários e metadados dos arquivos e dos resumos, sem serviço extra para manter. |
| Autenticação | JWT (`pyjwt`) + `bcrypt` | Token de acesso nas rotas protegidas e senhas armazenadas apenas como hash. |
| PDFs | `pypdf` | Extração de texto das páginas. |
| LLM | OpenRouter | Uma única API dá acesso a vários modelos, inclusive gratuitos. |
| Modelo | `openrouter/free` | Roteador que escolhe um modelo gratuito disponível. Pode ser fixado por `LLM_MODELS`. |
| Proxy reverso | Nginx | Publica a aplicação na porta 80 e libera uploads de até 50 MB. |

### Como o resumo é gerado

1. O texto é extraído do PDF, até `RESUMO_MAX_PAGINAS` páginas.
2. Em arquivos grandes, o texto é dividido em partes de `RESUMO_CHUNK_CHARS` caracteres.
3. As partes são resumidas em paralelo (até `RESUMO_MAX_PARALELO` chamadas ao mesmo tempo) e depois consolidadas em um único resumo.
4. No resumo integrado, o texto dos arquivos selecionados é combinado, respeitando o limite `RESUMO_MAX_CHARS`.
5. O resumo é salvo no banco, junto com o modelo usado e o tempo de geração.
6. Se um modelo falha ou demora mais que `RESUMO_TIMEOUT_S`, o servidor tenta outro. Passando de `RESUMO_PRAZO_S`, a API responde com erro 504.

## Estrutura do repositório

```text
chatbot-tca/
├── backend/
│   ├── main.py               # app FastAPI, CORS, /health e entrega do frontend
│   ├── database.py           # conexão com o banco (SQLAlchemy)
│   ├── models.py             # modelos de usuário
│   ├── security.py           # hash de senha e JWT
│   ├── dependencies.py       # dependências de autenticação
│   ├── auth_routes.py        # cadastro e login
│   ├── profile_routes.py     # perfil do usuário
│   ├── arquivo_models.py     # modelos de arquivo
│   ├── arquivo_schemas.py
│   ├── arquivo_service.py    # armazenamento dos PDFs
│   ├── arquivo_routes.py     # upload e listagem
│   ├── pdf_service.py        # extração de texto e divisão em partes
│   ├── llm_service.py        # integração com o OpenRouter
│   ├── resumo_schemas.py
│   ├── resumo_service.py     # resumo individual e integrado
│   ├── resumo_routes.py      # rotas de resumo
│   ├── routes.py             # rotas do chatbot (herdadas do trabalho anterior)
│   ├── session_manager.py    # sessões do chatbot
│   ├── test_arquivos.py
│   ├── test_resumos.py
│   └── test_concorrencia.py
├── frontend/
│   ├── index.html            # login e cadastro
│   ├── dashboard.html        # painel principal e menu de navegação
│   ├── profile.html          # edição do perfil (nome, descrição e imagem)
│   ├── documentos.html       # upload e listagem de PDFs
│   ├── selecao.html          # seleção de arquivos e geração de resumos
│   ├── resumos.html          # visualização dos resumos salvos
│   ├── chatbot.html          # chatbot (herdado do trabalho anterior)
│   ├── css/                  # folhas de estilo das páginas
│   └── js/
│       ├── api.js            # chamadas à API (fetch) e funções compartilhadas
│       ├── auth.js           # login, cadastro e gerenciamento do token
│       ├── dashboard.js      # lógica do painel e gerenciamento de documentos
│       └── profile.js        # lógica de edição do perfil
├── requirements.txt          # dependências (na raiz do repositório)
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

```text
SECRET_KEY=uma_chave_longa_e_aleatoria
OPENROUTER_API_KEY=sua_chave_aqui
LLM_MOCK=0
LLM_MODELS=openrouter/free
```

Para gerar uma `SECRET_KEY`:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

| Variável | Obrigatória | Para que serve |
|---|---|---|
| `SECRET_KEY` | Sim | Assina os tokens de login (JWT). Sem ela, o servidor não inicia. |
| `OPENROUTER_API_KEY` | Sim (com `LLM_MOCK=0`) | Chave da API do OpenRouter (https://openrouter.ai). |
| `LLM_MOCK` | Não | Com `1`, o servidor responde com texto simulado, sem chamar o LLM. |
| `LLM_MODELS` | Não | Modelos separados por vírgula, em ordem de prioridade. Padrão: `openrouter/free`. |
| `LLM_TENTATIVAS` | Não | Tentativas por modelo. Padrão: 3. |
| `DATABASE_URL` | Não | URL do banco. Padrão: SQLite em `backend/app.db`. |
| `PDF_STORAGE_DIR` | Não | Pasta dos PDFs enviados. Padrão: `backend/storage/pdfs`. |
| `RESUMO_CHUNK_CHARS` | Não | Tamanho de cada parte enviada ao LLM, em caracteres. Padrão: 12000. |
| `RESUMO_MAX_PAGINAS` | Não | Máximo de páginas lidas por PDF. Padrão: 80. |
| `RESUMO_MAX_CHARS` | Não | Texto máximo enviado ao LLM em um resumo. Padrão: 72000. |
| `RESUMO_MAX_PARALELO` | Não | Chamadas simultâneas ao LLM. Padrão: 5. |
| `RESUMO_TIMEOUT_S` | Não | Timeout de cada chamada ao LLM, em segundos. Padrão: 25. |
| `RESUMO_PRAZO_S` | Não | Limite total de um resumo, em segundos (erro 504 se passar). Padrão: 90. |

O arquivo `.env` não vai para o GitHub (está no `.gitignore`).

### 3. Instalar as dependências e iniciar o backend

```bash
python -m venv .venv
.venv\Scripts\activate          # Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cd backend
uvicorn main:app --reload
```

O servidor sobe em `http://127.0.0.1:8000`, e a documentação interativa fica em `http://127.0.0.1:8000/docs`.

### 4. Abrir a interface

Com o backend rodando, abra `http://127.0.0.1:8000/` no navegador.

### 5. Testes

```bash
cd backend
pytest
```

## API

A lista completa e atualizada de rotas, com os campos de cada uma, está no Swagger: `http://18.189.188.10/docs`. Para testar as rotas protegidas, faça login e use o botão **Authorize**.

### Rotas de resumo

| Método | Rota | Descrição |
|---|---|---|
| POST | `/resumos/individual` | Resumo de um PDF |
| POST | `/resumos/integrado` | Resumo consolidado de vários PDFs |
| GET | `/health` | Verifica se o servidor está no ar |

### POST /resumos/individual

Corpo da requisição:

```json
{ "arquivo_id": 2, "regenerar": false }
```

### POST /resumos/integrado

Corpo da requisição:

```json
{ "arquivo_ids": [2, 3], "regenerar": false }
```

Resposta (200), nas duas rotas:

```json
{
  "id": 1,
  "tipo": "individual",
  "conteudo": "texto do resumo...",
  "modelo": "nome-do-modelo",
  "tempo_geracao_s": 11.38,
  "criado_em": "2026-12-08T15:56:14.409699",
  "arquivos": [
    { "id": 2, "nome_original": "arquivo.pdf", "tamanho_bytes": 82246, "criado_em": "2026-12-08T15:55:43.131944" }
  ],
  "dentro_da_meta": true
}
```

`dentro_da_meta` indica se o tempo de geração ficou abaixo de 30 segundos. Com `regenerar: true`, o resumo é gerado de novo em vez de reaproveitar o já salvo.

### Códigos de erro

As respostas de erro vêm no formato `{ "detail": "mensagem explicando o problema" }`.

| Código | Quando acontece |
|---|---|
| 401 | Token ausente, inválido ou expirado. |
| 404 | Arquivo ou recurso não encontrado (ou de outro usuário). |
| 422 | Corpo inválido. |
| 502 | O modelo de linguagem falhou. |
| 504 | O resumo passou do prazo máximo (`RESUMO_PRAZO_S`). |

## Desempenho dos resumos

Meta do projeto: tempo de geração menor que 30 segundos.

| Teste | Tempo |
|---|---|
| Resumo individual (1 PDF) | cerca de 11 s |
| Resumo integrado (2 PDFs), medições iniciais | 29,7 s e 32,2 s |
| Resumo integrado, depois de ajustar `RESUMO_MAX_CHARS=40000` e `RESUMO_TIMEOUT_S=15` | dentro da meta |

O tempo varia entre execuções porque o `openrouter/free` escolhe modelos gratuitos diferentes a cada chamada. Para mais estabilidade, fixe um modelo rápido em `LLM_MODELS`.

## Deploy na AWS

### Arquitetura

```text
Internet ──► Security Group (80/443; 22 restrito) ──► EC2 t3.micro (Ubuntu)
                                                       ├── Nginx (porta 80)
                                                       └── Uvicorn (127.0.0.1:8000, systemd)
                                                            ├── SQLite (backend/app.db)
                                                            └── PDFs (backend/storage/pdfs)
```

| Recurso | Configuração |
|---|---|
| Região | us-east-2 (Ohio) |
| VPC | `resumo-pdf-vpc`, dedicada à aplicação (INF-001) |
| Subnet | `resumo-pdf-subnet-public1-us-east-2a`, pública, com tabela de rotas para o Internet Gateway (INF-001) |
| Security Group | `resumo-pdf-sg` (INF-002) |
| Entrada | HTTP 80 e HTTPS 443 abertos; SSH 22 restrito ao IP do administrador |
| Saída | Liberada (necessária para chamar o OpenRouter e instalar pacotes) |
| Instância | EC2 `t3.micro` (2 vCPU, 1 GB de RAM), Ubuntu, IPv4 público (INF-003) |
| Memória extra | Swap de 1 GB, porque a instância tem pouca RAM |

### Passo a passo

**1. Rede e instância (console da AWS)**

1. Criar a VPC `resumo-pdf-vpc` com uma subnet pública e o Internet Gateway (assistente "VPC e muito mais").
2. Criar o Security Group `resumo-pdf-sg` com as regras de entrada da tabela acima.
3. Criar a instância EC2 `t3.micro` (Ubuntu) nessa subnet, com IP público automático e o Security Group acima.
4. Criar um par de chaves (`resumo-pdf-key.pem`) e baixar o arquivo.

**2. Conectar por SSH (PowerShell)**

```powershell
cd "$env:USERPROFILE\Downloads"
icacls .\resumo-pdf-key.pem /inheritance:r
icacls .\resumo-pdf-key.pem /grant:r "$($env:USERNAME):(R)"
ssh -i .\resumo-pdf-key.pem ubuntu@IP_PUBLICO_DA_INSTANCIA
```

**3. Preparar o servidor**

```bash
sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo apt update && sudo apt install -y python3-venv python3-pip git nginx
```

**4. Baixar o código e instalar as dependências**

```bash
git clone https://github.com/rafaell-mns/chatbot-tca.git
cd chatbot-tca
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**5. Criar o `.env` na raiz do repositório**

```bash
echo "SECRET_KEY=$(python3 -c 'import secrets;print(secrets.token_hex(32))')" > .env
printf "LLM_MOCK=0\nLLM_MODELS=openrouter/free\n" >> .env
nano .env        # acrescente a linha OPENROUTER_API_KEY=sua_chave_aqui
chmod 600 .env
```

**6. Serviço systemd**

```bash
sudo tee /etc/systemd/system/resumo.service > /dev/null << 'EOF'
[Unit]
Description=Resumo de PDFs (FastAPI)
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/chatbot-tca/backend
ExecStart=/home/ubuntu/chatbot-tca/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now resumo
sudo systemctl status resumo --no-pager
```

O serviço inicia junto com a instância e reinicia sozinho se cair.

**7. Nginx**

```bash
sudo tee /etc/nginx/sites-available/resumo > /dev/null << 'EOF'
server {
    listen 80 default_server;
    server_name _;
    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 120s;
    }
}
EOF
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sf /etc/nginx/sites-available/resumo /etc/nginx/sites-enabled/resumo
sudo nginx -t && sudo systemctl reload nginx
curl http://127.0.0.1/health
```

`client_max_body_size 50M` libera o upload de PDFs de até 50 MB, e `proxy_read_timeout` evita que o Nginx corte resumos demorados.

**8. Conferir**

Abra `http://IP_PUBLICO_DA_INSTANCIA/` no navegador e `http://IP_PUBLICO_DA_INSTANCIA/docs` para testar a API.

## Como atualizar o servidor

No computador, envie as mudanças:

```bash
git add .
git commit -m "descrição da mudança"
git push
```

No servidor (via SSH):

```bash
cd ~/chatbot-tca
git pull
source .venv/bin/activate
pip install -r requirements.txt
sudo systemctl restart resumo
```

O `.env`, o banco (`app.db`) e os PDFs enviados ficam no servidor e não são afetados pelo `git pull`.

Comandos úteis:

```bash
sudo systemctl status resumo --no-pager   # estado do serviço
sudo journalctl -u resumo -n 50 --no-pager # últimos logs
sudo systemctl status nginx --no-pager
```

## Limitações conhecidas

- O acesso é por HTTP, sem criptografia. Em produção, o ideal é um domínio com HTTPS (por exemplo, Let's Encrypt).
- A instância não usa IP elástico, então o IP público muda se ela for parada e iniciada de novo. Se isso acontecer, atualize o endereço neste README e no frontend.
- O banco SQLite e os PDFs ficam no disco da própria instância. Se a instância for apagada, os dados são perdidos.
- O `openrouter/free` usa modelos gratuitos, então a velocidade e o estilo dos resumos variam, e o resumo integrado pode ficar perto do limite de 30 s.
- A instância `t3.micro` tem 1 GB de RAM. Muitos resumos simultâneos podem deixar o servidor lento, mesmo com o swap.
- Mantenha um único worker do Uvicorn, porque as sessões do chatbot ficam na memória do processo.

## Equipe

- Bernardo Cavalcante
- Cauã Martins
- Francisco Rafael
- Samara Feitosa

### Divisão de responsabilidades

| Integrante | Responsabilidade |
|---|---|
| Bernardo Cavalcante | Autenticação, perfil e banco de dados |
| Samara Feitosa | Upload, listagem e tabelas de arquivos e resumos | 
| Francisco Rafael | LLM (resumos individual e integrado) e infraestrutura AWS |
| Cauã Martins | Frontend e dashboard |

