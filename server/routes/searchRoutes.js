import { Router } from 'express';
import { getSearchSuggestions } from '../controllers/projectController.js';
import { validate } from '../middleware/validate.js';
import { searchSuggestionsQuerySchema } from '../validators/projectValidator.js';

const router = Router();

router.get('/suggestions', validate(searchSuggestionsQuerySchema, 'query'), getSearchSuggestions);

export default router;
