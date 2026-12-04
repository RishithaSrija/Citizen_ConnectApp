import { Request, Response } from 'express';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { AuthenticatedRequest } from '../middleware/auth';
import { CloudinaryService } from '../services/cloudinary.service';
import { BadRequestError, NotFoundError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export class UsersController {
  static async getProfile(req: Request, res: Response) {
    const authUser = (req as AuthenticatedRequest).user!;

    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        departmentId: true,
        profileImage: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found.', 'USER_NOT_FOUND');
    }

    return sendSuccess(res, {
      user: {
        ...user,
        name: user.fullName,
      },
    });
  }

  static async updateProfile(req: Request, res: Response) {
    const authUser = (req as AuthenticatedRequest).user!;
    const validated = req.body;

    const updateData: Prisma.UserUpdateInput = {};

    if (validated.fullName) {
      updateData.fullName = validated.fullName;
    }

    if (validated.email) {
      const lowerEmail = validated.email.toLowerCase();
      if (lowerEmail !== authUser.email) {
        const emailCheck = await prisma.user.findUnique({
          where: { email: lowerEmail },
        });
        if (emailCheck) {
          throw new BadRequestError('Email address is already in use.', 'EMAIL_IN_USE');
        }
        updateData.email = lowerEmail;
      }
    }

    if (validated.phone) {
      updateData.phone = validated.phone;
    }

    if (validated.password) {
      updateData.password = await bcrypt.hash(validated.password, 12);
    }

    if (validated.profileImage) {
      if (validated.profileImage.startsWith('data:image')) {
        updateData.profileImage = await CloudinaryService.uploadImage(
          validated.profileImage,
          'avatars'
        );
      } else {
        updateData.profileImage = validated.profileImage;
      }
    }

    const updated = await prisma.user.update({
      where: { id: authUser.id },
      data: updateData,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        departmentId: true,
        profileImage: true,
        createdAt: true,
      },
    });

    return sendSuccess(res, {
      message: 'Profile updated successfully.',
      user: {
        ...updated,
        name: updated.fullName,
      },
    });
  }

  // Admin-only: list all user accounts without sensitive fields
  static async listUsers(_req: Request, res: Response) {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        departmentId: true,
        department: {
          select: { id: true, name: true },
        },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, {
      users: users.map((u) => ({
        ...u,
        name: u.fullName,
      })),
    });
  }

  // Admin-only: update user role & optional department assignment
  static async updateUserRole(req: Request, res: Response) {
    const { id } = req.params;
    const { role, departmentId } = req.body;

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundError('User not found.', 'USER_NOT_FOUND');
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept) {
        throw new BadRequestError('Assigned department does not exist.', 'DEPARTMENT_NOT_FOUND');
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        role,
        departmentId: role === 'officer' ? (departmentId ?? target.departmentId) : null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        departmentId: true,
        createdAt: true,
      },
    });

    return sendSuccess(res, {
      message: 'User role updated successfully.',
      user: {
        ...updated,
        name: updated.fullName,
      },
    });
  }
}
