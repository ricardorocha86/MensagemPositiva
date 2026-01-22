# Mensagem OI 🦉

Uma aplicação web moderna que utiliza IA para gerar mensagens personalizadas (e sarcásticas) do "Oráculo", com integração de pagamentos via Stripe (PIX) e persistência de dados no Firebase.

## ✨ Funcionalidades

- **Login com Google**: Autenticação segura via Firebase Auth.
- **Mensagens Geradas por IA**: Uso da API Gemini da Google para criar respostas dinâmicas.
- **Histórico de Mensagens**: Salve e visualize suas mensagens anteriores.
- **Pagamentos via PIX**: Integração com Stripe para cobrança de serviços.
- **Design Premium**: Interface responsiva, moderna e com animações fluidas.

## 🚀 Tecnologias

- **Frontend**: React + Vite
- **Estilização**: Vanilla CSS (Moderno)
- **Backend/Database**: Firebase (Firestore, Cloud Functions, Hosting)
- **IA**: Google Gemini API
- **Pagamentos**: Stripe API

## 🛠️ Configuração do Projeto

### 1. Clonar o repositório
```bash
git clone https://github.com/seu-usuario/mensagem-oi.git
cd mensagem-oi
```

### 2. Instalar dependências
```bash
# Frontend
npm install

# Cloud Functions
cd functions
npm install
cd ..
```

### 3. Variáveis de Ambiente
Crie um arquivo `.env` na raiz do projeto e outro em `./functions/.env` baseando-se nos arquivos `.env.example`:

**Pasta Raiz (.env):**
- `VITE_GEMINI_API_KEY`: Sua chave da API Google AI.
- `VITE_FIREBASE_*`: Suas credenciais do projeto Firebase.

**Pasta Functions (functions/.env):**
- `STRIPE_SECRET_KEY`: Sua Secret Key do Stripe.
- `STRIPE_WEBHOOK_SECRET`: Secret do Webhook do Stripe (opcional para testes locais via CLI).

### 4. Configuração Firebase
- Ative o **Google Sign-in** no Firebase Console.
- Ative o **Firestore Database** e faça o deploy das regras:
```bash
firebase deploy --only firestore:rules
```
- Faça o deploy das funções e do hosting:
```bash
firebase deploy
```

## 💻 Desenvolvimento Local

Para rodar o frontend:
```bash
npm run dev
```

Para testar as Cloud Functions localmente (requer Firebase CLI):
```bash
firebase emulators:start
```

## 📄 Licença

Este projeto está sob a licença [MIT](LICENSE).
