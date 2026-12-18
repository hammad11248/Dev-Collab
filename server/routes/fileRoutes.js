import { Router } from 'express';
import { streamPublicFile } from '../controllers/fileController.js';

const router = Router();

router.get('/:bucket/:id', streamPublicFile);

export default router;
