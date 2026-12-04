import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

if (env.cloudinary.isConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
  });
  logger.info('Cloudinary storage configured.');
} else {
  logger.warn('Cloudinary config keys are missing or placeholders. Using mock image upload fallback.');
}

export class CloudinaryService {
  static async uploadImage(base64Image: string, folder = 'civiclink'): Promise<string> {
    if (/^https:\/\//i.test(base64Image)) return base64Image;
    if (!env.cloudinary.isConfigured) {
      if (env.isProduction) {
        throw new AppError('Image storage is not configured.', 503, 'MEDIA_STORAGE_UNAVAILABLE');
      }
      return base64Image;
    }

    try {
      const uploadResponse = await cloudinary.uploader.upload(base64Image, {
        folder,
        resource_type: 'image',
      });

      return uploadResponse.secure_url;
    } catch (error) {
      logger.error('Cloudinary upload failure', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      throw new AppError('Image uploading failed.', 502, 'MEDIA_UPLOAD_ERROR');
    }
  }
}
