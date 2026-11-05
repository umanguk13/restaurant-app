import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const decimal = Joi.string().pattern(/^(?=.*[1-9])(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/);
const nonNegativeDecimal = Joi.string().pattern(/^(?:0|[1-9]\d{0,2})(?:\.\d{1,6})?$/);
const component = Joi.object({
  inventoryItemId: uuid.required(),
  quantity: decimal.required(),
  unitId: uuid.required(),
  wastePercent: nonNegativeDecimal.default('0'),
  notes: Joi.string().trim().max(500).allow(null, '').optional(),
}).unknown(false);

export const recipeListSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
  menuItemId: uuid.optional(),
  status: Joi.string().valid('DRAFT', 'ACTIVE', 'ARCHIVED').optional(),
  search: Joi.string().trim().max(120).optional(),
  sortBy: Joi.string().valid('name', 'version', 'status', 'updatedAt').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
}).unknown(false);

export const recipeParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);

export const recipeInputSchema = Joi.object({
  menuItemId: uuid.required(),
  name: Joi.string().trim().min(1).max(200).required(),
  description: Joi.string().trim().max(1000).allow(null, '').optional(),
  yieldQuantity: decimal.required(),
  yieldUnitId: uuid.required(),
  effectiveFrom: Joi.string().isoDate().allow(null).optional(),
  effectiveTo: Joi.string().isoDate().allow(null).optional(),
  components: Joi.array().items(component).min(1).max(100).required(),
}).unknown(false);

export const recipePreviewSchema = Joi.object({
  quantity: decimal.required(),
}).unknown(false);
