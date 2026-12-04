import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { isOriginAllowed } from '../config/cors';
import { verifyAccessToken } from '../utils/jwt';
import { logger } from '../utils/logger';

let io: SocketServer | null = null;

export const initializeSocket = (server: HttpServer) => {
  io = new SocketServer(server, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS policy'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  io.on('connection', (socket: Socket) => {
    logger.debug('Socket client connected', { socketId: socket.id });

    // Join authenticated user's personal room derived from verified JWT
    socket.on('join_room', (data: { userId?: string; token?: string }) => {
      const handshakeToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      const token = data?.token || handshakeToken;

      if (!token) {
        logger.warn('Socket join_room rejected: missing auth token', {
          socketId: socket.id,
        });
        socket.emit('auth_error', { error: 'Authentication token is required.' });
        return;
      }

      try {
        const payload = verifyAccessToken(token);
        const room = `user_${payload.userId}`;
        socket.join(room);
        logger.debug('Socket joined authenticated room', {
          socketId: socket.id,
          room,
        });
      } catch {
        logger.warn('Socket join_room rejected: invalid token', {
          socketId: socket.id,
        });
        socket.emit('auth_error', { error: 'Invalid or expired authentication token.' });
      }
    });

    socket.on('disconnect', () => {
      logger.debug('Socket client disconnected', { socketId: socket.id });
    });
  });

  return io;
};

export const getIO = () => io;

export const emitToUser = (userId: string, event: string, data: unknown) => {
  if (io) {
    io.to(`user_${userId}`).emit(event, data);
    logger.debug('Emitted real-time event', { event, userId });
  } else {
    logger.warn('Socket.IO not initialized; skipping real-time emit', {
      event,
      userId,
    });
  }
};
