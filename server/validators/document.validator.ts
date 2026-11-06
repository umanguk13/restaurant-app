import Joi from 'joi';

export const uploadDocumentSchema = Joi.object({
  document_name: Joi.string().min(2).max(200).required(),
  document_type: Joi.string().valid('AGREEMENT', 'INVOICE', 'RECEIPT', 'REGISTRATION', 'OTHER').required(),
  sale_id: Joi.number().integer().optional(),
  notes: Joi.string().max(500).optional(),
  file_url: Joi.string().uri().required(),
});
