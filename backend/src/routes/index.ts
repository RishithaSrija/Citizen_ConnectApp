import { Router } from 'express';
import authRoutes from './auth.routes';
import complaintsRoutes from './complaints.routes';
import usersRoutes from './users.routes';
import notificationsRoutes from './notifications.routes';
import aiRoutes from './ai.routes';
import healthRoutes from './health.routes';
import dashboardRoutes from './dashboard.routes';
import analyticsRoutes from './analytics.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/auth', authRoutes);
router.use('/complaints', complaintsRoutes);
router.use('/users', usersRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/ai', aiRoutes);

export default router;
