import { v2 as cloudinary } from 'cloudinary';
import { env } from './env';
import { logger } from './logger';
import { ServiceUnavailableError } from '../common/errors';

const isConfigured = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);

if (isConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
}

/**
 * Cloud-only media storage via Cloudinary.
 * Never persists uploaded image files on local filesystem.
 */
export const cloudinaryService = {
  isConfigured(): boolean {
    return isConfigured;
  },

  generateSignedUploadParams(folderSuffix = 'evidence'): {
    configured: boolean;
    cloudName: string;
    apiKey: string;
    timestamp: number;
    folder: string;
    signature: string;
  } {
    if (!isConfigured) {
      throw new ServiceUnavailableError(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      );
    }
    const timestamp = Math.round(Date.now() / 1000);
    const folder = `${env.CLOUDINARY_UPLOAD_FOLDER}/${folderSuffix}`;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder },
      env.CLOUDINARY_API_SECRET
    );
    return {
      configured: true,
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      timestamp,
      folder,
      signature,
    };
  },

  async uploadBase64Image(
    dataUri: string,
    folderSuffix = 'evidence'
  ): Promise<CloudinaryUploadResult> {
    if (!isConfigured) {
      throw new ServiceUnavailableError(
        'Cloudinary image storage is not configured. Local image storage is disabled.'
      );
    }
    if (!dataUri.startsWith('data:image/')) {
      throw new Error('Only valid base64 image data URIs are accepted for upload.');
    }

    const folder = `${env.CLOUDINARY_UPLOAD_FOLDER}/${folderSuffix}`;
    const result = await cloudinary.uploader.upload(dataUri, {
      folder,
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
    });

    logger.info({ publicId: result.public_id, folder }, 'Uploaded image directly to Cloudinary');
    return {
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
    };
  },

  async deleteImage(publicId: string): Promise<void> {
    if (!isConfigured || !publicId) return;
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  },
};
