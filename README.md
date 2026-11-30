# Hiperdinâmica App — Sistema de Vistorias Fotovoltaicas

Aplicativo completo para gestão de vistorias técnicas de usinas fotovoltaicas, com processamento por IA (OpenAI), geração de PDF premium e integração com Google Drive e RD Station.

---

## 🏗️ Arquitetura

```
├── backend/           → Django + DRF + Celery + PostgreSQL
├── frontend-web/      → React + Vite + Tailwind (Painel Vendedor)
├── frontend-mobile/   → React Native + Expo (App Cliente)
├── docker-compose.yml → Deploy completo
└── nginx.conf         → Reverse proxy
```

---

## ⚙️ Variáveis de Ambiente (backend/.env)

```env
SECRET_KEY=gere-uma-chave-segura-aqui
DEBUG=False
ALLOWED_HOSTS=seudominio.com.br,localhost
DB_NAME=hiperdinamica
DB_USER=postgres
DB_PASSWORD=senha_segura
DB_HOST=db
DB_PORT=5432
REDIS_URL=redis://redis:6379/0
MEDIA_ROOT=/app/media
OPENAI_API_KEY=sk-proj-...          # Obrigatório
CORS_ALLOWED_ORIGINS=https://seudominio.com.br

# Opcionais
GDRIVE_OUTPUT_FOLDER_ID=            # ID da pasta no Drive
GDRIVE_SERVICE_ACCOUNT_JSON=        # JSON da service account (stringify)
RD_STATION_TOKEN=                   # Token Bearer do RD Station CRM
RD_FUNNEL_ID=                       # ID do funil
RD_STAGE_VISTORIA_ID=               # ID da etapa "Vistoria"
FIREBASE_CREDENTIALS_PATH=          # Caminho para o credentials.json Firebase
```

---

## 🚀 Deploy (Hostinger VPS)

### Pré-requisitos
- Ubuntu 22.04 com Docker + Docker Compose instalados
- Domínio apontando para o servidor

### 1. Clonar e configurar
```bash
git clone <repo> hiperdinamica-app
cd hiperdinamica-app
cp backend/.env.example backend/.env
# Editar backend/.env com suas credenciais
nano backend/.env
```

### 2. Subir os containers
```bash
docker-compose up -d --build
```

### 3. Criar superusuário (admin)
```bash
docker-compose exec backend python manage.py createsuperuser
```

### 4. Criar usuários vendedor
Acesse `https://seudominio.com.br/admin/` e crie usuários com tipo `vendedor`.

---

## 📱 App Mobile (Expo)

### Desenvolvimento
```bash
cd frontend-mobile
npm install
npx expo start
```

### Build para produção
```bash
npx eas build --platform android
npx eas build --platform ios
```

**Configurar** `EXPO_PUBLIC_API_URL` no `.env` do projeto mobile:
```
EXPO_PUBLIC_API_URL=https://seudominio.com.br/api
```

---

## 🌐 Painel Web

### Desenvolvimento
```bash
cd frontend-web
npm install
npm run dev
```

**Configurar** `VITE_API_URL` em `.env.local`:
```
VITE_API_URL=https://seudominio.com.br/api
```

---

## 🤖 Fluxo de Processamento com IA

Quando o vendedor clica em **"Processar com IA"**:

1. **GPT-4o Vision** analisa o RG/CNH → extrai nome, CPF, RG
2. **GPT-4o Vision** analisa a conta de energia → extrai dados técnicos e endereço
3. **GPT-4o Vision** analisa até 6 fotos de vistoria → identifica transformador, padrão de entrada, tipo de telhado, etc.
4. **GPT-4o-mini** gera o **Relatório de Vistoria Técnica** completo (9 seções, norma DIS-NOR-030)
5. **GPT-4o-mini** gera a **Lista de Materiais** do padrão de entrada (tabela)
6. **GPT-4o-mini** gera a **Orientação Técnica Preliminar** (8 seções)
7. **ReportLab** monta o **PDF premium** com:
   - Header verde Hiperdinâmica
   - Tabela de identificação do proprietário
   - Conteúdo dos 3 documentos
   - Grid de fotos de vistoria
   - Tabela de lista de materiais
   - Assinatura do Eng. Affonso de Genaro Junior / CREA-BA 18.373
   - Paginação automática
8. *(Opcional)* PDF enviado ao **Google Drive**
9. *(Opcional)* Deal criado no **RD Station CRM** com nota técnica
10. **Push notification** enviada ao cliente via Firebase

---

## 📋 Checklist de Fotos (13 obrigatórias — Galpão Industrial)

| # | Foto | Descrição |
|---|------|-----------|
| 1 | Vista Aérea (Drone/Google Maps) | Imagem aérea completa |
| 2 | Frente do Galpão | Fachada principal com portão |
| 3 | Lateral do Galpão | Esquerda ou direita |
| 4 | Quadro de Distribuição (QD) | Tampa aberta |
| 5 | Medidor de Energia | Padrão Coelba |
| 6 | Entrada de Energia | Poste e ramal de ligação |
| 7 | Poste de Ligação | Se sistema aéreo |
| 8 | Transformador | Placa de identificação visível |
| 9 | Cobertura – Detalhe | Telhas/estrutura |
| 10 | Interior do Galpão | Espaço e obstáculos |
| 11 | Sombreamentos | Árvores, construções |
| 12 | Conta de Energia | Frente completa e legível |
| 13 | Documento do Titular | RG/CNH frente |

---

## 🔐 Perfis de Usuário

| Perfil | Acesso |
|--------|--------|
| `cliente` | Cria vistorias, faz uploads, vê seus docs |
| `vendedor` | Vê todas as vistorias, processa IA, altera status |
| `admin` | Acesso total + Django admin |

---

## 📊 Status das Solicitações

```
rascunho → enviada → em_analise → documentacao_gerada → finalizada
                                                       → cancelada
```

---

## 🛠️ APIs Principais

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/auth/login/` | Login JWT |
| POST | `/api/users/register/` | Cadastro cliente |
| GET | `/api/solicitacoes/` | Listar vistorias |
| POST | `/api/solicitacoes/` | Criar vistoria |
| GET | `/api/solicitacoes/{id}/` | Detalhe |
| POST | `/api/solicitacoes/{id}/upload/` | Upload arquivo |
| POST | `/api/solicitacoes/{id}/processar/` | Disparar IA |
| POST | `/api/solicitacoes/{id}/alterar-status/` | Mudar status |
| GET | `/api/documentos/` | Listar docs gerados |
| GET | `/api/documentos/{id}/download/` | Baixar PDF |

---

## 📁 Estrutura de Armazenamento

```
media/
└── solicitacoes/
    └── {id}/
        ├── arquivos/        → Fotos e docs do cliente
        └── gerados/         → PDFs gerados pela IA
```

---

## 🔧 Tecnologias

| Camada | Stack |
|--------|-------|
| Backend | Django 4.2 + DRF + Celery + Redis |
| Banco | PostgreSQL 16 |
| IA | OpenAI GPT-4o (visão) + GPT-4o-mini (texto) |
| PDF | ReportLab (geração programática) |
| Mobile | React Native + Expo 51 |
| Web | React 18 + Vite + Tailwind CSS |
| Deploy | Docker Compose + Nginx + Hostinger VPS |
| Notif. | Firebase Cloud Messaging |
| CRM | RD Station (opcional) |
| Drive | Google Drive API v3 (opcional) |

---

## 📞 Suporte

Hiperdinâmica Engenharia  
Rua Arthur de Azevedo Machado, 317, Sala 102, Costa Azul, Salvador-BA  
CNPJ: 26.874.430/0001-26  
Eng. Affonso de Genaro Junior | CREA-BA 18.373
