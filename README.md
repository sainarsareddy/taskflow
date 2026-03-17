# ⚡ TaskFlow — Real-time Kanban Project Board

TaskFlow is a full-stack real-time project management board (like Trello) built with Node.js, Socket.io, Vanilla JS, MongoDB, Redis, and Nginx — all containerized with Docker.

![Node.js](https://img.shields.io/badge/Node.js-20-green)
![Socket.io](https://img.shields.io/badge/Socket.io-4.7-black)
![MongoDB](https://img.shields.io/badge/MongoDB-7.0-green)
![Docker](https://img.shields.io/badge/Docker-Compose-blue)
![Nginx](https://img.shields.io/badge/Nginx-1.25-orange)

---

## 🚀 Features

- 📋 **Kanban Board** — Drag & drop tasks across columns (To Do / In Progress / Review / Done)
- ⚡ **Real-time Sync** — Changes instantly reflected across all connected clients via WebSockets
- 🔐 **JWT Auth** — Secure register/login with bcrypt password hashing
- 📌 **Rich Tasks** — Title, description, priority, due date, tags, assignee, checklist
- 📊 **Board Stats** — Completion rate, overdue tasks, priority breakdown
- 🌐 **Nginx** — Reverse proxy, rate limiting, gzip, WebSocket upgrade, security headers
- 🐳 **Docker** — 4-container setup: Nginx + Node.js + MongoDB + Redis
- 🔄 **Health Checks** — All containers have Docker health checks

---

## 🏗️ Architecture

```
Browser
   │
   ▼
Nginx (port 80)
   ├── Static files (frontend/) → served directly
   ├── /api/* → proxy_pass → Node.js backend :3000
   ├── /socket.io/ → WebSocket upgrade → Node.js :3000
   └── Rate limiting (30 req/min API, 10 req/min auth)

Node.js + Express + Socket.io
   ├── REST API: /api/auth, /api/boards, /api/tasks
   ├── WebSocket: join_board, task_created, task_moved, task_deleted
   └── MongoDB (Mongoose models: User, Board, Task)

MongoDB — persistent storage
Redis — session store + pub/sub
```

---

## ⚙️ Setup

### Prerequisites
- Docker & Docker Compose installed

### Run
```bash
git clone https://github.com/yourusername/taskflow.git
cd taskflow
cp .env.example .env
docker-compose up --build
```

Open **http://localhost** in your browser.

### Stop
```bash
docker-compose down
```

### Stop and remove volumes
```bash
docker-compose down -v
```

---

## 🐳 Docker Services

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| nginx | nginx:1.25-alpine | 80 | Reverse proxy + static files |
| backend | custom Node.js | 3000 (internal) | Express API + Socket.io |
| mongo | mongo:7.0 | 27017 (internal) | Database |
| redis | redis:7.2-alpine | 6379 (internal) | Cache + pub/sub |

---

## 🌐 Nginx Configuration

- **Reverse proxy** — all `/api/` and `/socket.io/` proxied to Node.js
- **Rate limiting** — 30 req/min for API, 10 req/min for auth endpoints
- **Gzip compression** — enabled for JS, CSS, JSON, SVG
- **Security headers** — X-Frame-Options, X-Content-Type-Options, XSS-Protection
- **WebSocket support** — `Upgrade` header handling for Socket.io
- **Static caching** — 7-day cache for assets, 1-hour for HTML

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register new user |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Get current user |
| GET | /api/boards | List user's boards |
| POST | /api/boards | Create board |
| GET | /api/boards/:id | Get board details |
| GET | /api/boards/:id/stats | Board statistics |
| GET | /api/tasks/board/:id | Get tasks for board |
| POST | /api/tasks | Create task |
| PUT | /api/tasks/:id | Update task |
| PATCH | /api/tasks/:id/move | Move task to column |
| DELETE | /api/tasks/:id | Delete task |

---

## 📁 Project Structure

```
taskflow/
├── backend/
│   ├── server.js           # Express + Socket.io
│   ├── package.json
│   ├── middleware/
│   │   └── auth.js         # JWT middleware
│   ├── models/
│   │   ├── User.js         # Mongoose User model
│   │   ├── Board.js        # Mongoose Board model
│   │   └── Task.js         # Mongoose Task model
│   └── routes/
│       ├── auth.js         # Auth routes
│       ├── boards.js       # Board CRUD
│       └── tasks.js        # Task CRUD + move
├── frontend/
│   ├── index.html          # App shell
│   ├── app.js              # Vanilla JS + Socket.io client
│   └── styles.css          # Dark theme UI
├── nginx/
│   └── nginx.conf          # Full Nginx config
├── Dockerfile              # Node.js app container
├── docker-compose.yml      # 4-service orchestration
├── .env.example
├── .gitignore
└── README.md
```

---

## 🛠️ Tech Stack

- **Node.js + Express** — REST API backend
- **Socket.io** — Real-time WebSocket communication
- **MongoDB + Mongoose** — Document database with schemas
- **Redis** — In-memory cache and pub/sub
- **Nginx** — Production-grade reverse proxy and static server
- **Docker + Docker Compose** — Container orchestration
- **Vanilla JavaScript** — Zero-framework frontend
- **JWT + bcryptjs** — Authentication and password security
