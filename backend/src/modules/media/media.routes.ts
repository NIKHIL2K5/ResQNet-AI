import { Request, Response, NextFunction, Router } from 'express';
import { z } from 'zod';
import { RoleName } from '@resqnet/shared-contracts';
import { authenticate, requireRole } from '../../middleware/auth';
import { cloudinaryService } from '../../config/cloudinary';
import { sendSuccess } from '../../common/response';

const uploadImageSchema = z.object({
  dataUri: z.string().min(20).max(8_000_000),
  folder: z.enum(['incidents', 'warehouses', 'vehicles', 'deliveries', 'avatars']).default('incidents'),
});

const router = Router();
router.use(authenticate);

router.get('/cloudinary-signature', (req: Request, res: Response, next: NextFunction) => {
  try {
    const folder = typeof req.query.folder === 'string' ? req.query.folder : 'evidence';
    if (!cloudinaryService.isConfigured()) {
      sendSuccess(req, res, {
        configured: false,
        message: 'Cloudinary is not configured. Set CLOUDINARY_* environment variables to enable cloud image uploads.',
      });
      return;
    }
    const params = cloudinaryService.generateSignedUploadParams(folder);
    sendSuccess(req, res, params);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/upload',
  requireRole(
    RoleName.SUPER_ADMIN,
    RoleName.EMERGENCY_COORDINATOR,
    RoleName.LOGISTICS_MANAGER,
    RoleName.WAREHOUSE_MANAGER,
    RoleName.FIELD_OPERATOR
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = uploadImageSchema.parse(req.body);
      const uploaded = await cloudinaryService.uploadBase64Image(payload.dataUri, payload.folder);
      sendSuccess(req, res, uploaded, 201);
    } catch (err) {
      next(err);
    }
  }
);

export const mediaRoutes = router;
