const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'taskflow_secret_change_in_prod';

const authenticate = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = header.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const authenticateSocket = (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) {
    socket.user = { username: 'Anonymous' };
    return next();
  }
  try {
    socket.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    socket.user = { username: 'Anonymous' };
    next();
  }
};

module.exports = { authenticate, authenticateSocket, JWT_SECRET };
