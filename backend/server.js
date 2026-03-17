const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/boards');
const taskRoutes = require('./routes/tasks');
const { authenticateSocket } = require('./middleware/auth');

const app = express();
const server = http.createServer(app);
const io = socketio(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// ── Database ──────────────────────────────────────────────────────────────────
mongoose.connect(process.env.MONGO_URI || 'mongodb://mongo:27017/taskflow', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api/tasks', taskRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Socket.io ─────────────────────────────────────────────────────────────────
io.use(authenticateSocket);

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.user?.username} (${socket.id})`);

  // Join a board room
  socket.on('join_board', (boardId) => {
    socket.join(`board:${boardId}`);
    console.log(`${socket.user?.username} joined board ${boardId}`);
  });

  socket.on('leave_board', (boardId) => {
    socket.leave(`board:${boardId}`);
  });

  // Task events
  socket.on('task_moved', (data) => {
    socket.to(`board:${data.boardId}`).emit('task_moved', data);
  });

  socket.on('task_created', (data) => {
    socket.to(`board:${data.boardId}`).emit('task_created', data);
  });

  socket.on('task_updated', (data) => {
    socket.to(`board:${data.boardId}`).emit('task_updated', data);
  });

  socket.on('task_deleted', (data) => {
    socket.to(`board:${data.boardId}`).emit('task_deleted', data);
  });

  // Typing indicator
  socket.on('user_typing', (data) => {
    socket.to(`board:${data.boardId}`).emit('user_typing', {
      username: socket.user?.username,
      taskId: data.taskId
    });
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.user?.username}`);
  });
});

// Make io accessible in routes
app.set('io', io);

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`TaskFlow server running on port ${PORT}`);
});
