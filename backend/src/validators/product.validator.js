const { z } = require('zod');

const createProductSchema = z.object({
  name: z.string().min(3, 'Product name must be at least 3 characters'),
  category_id: z.string().min(1, 'Category ID is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  short_description: z.string().optional(),
  price: z.coerce.number().min(0, 'Price must be a positive number'),
  stock_quantity: z.coerce.number().int().min(0, 'Stock cannot be negative'),
  attributes: z.string().optional(), // Expected to be JSON string from FormData
  brand: z.string().optional(),
  condition: z.string().optional(),
  warranty: z.string().optional(),
  features: z.string().optional(), // JSON string or comma-separated
});

const updateProductSchema = z.object({
  name: z.string().min(3).optional(),
  category_id: z.string().optional(),
  description: z.string().min(10).optional(),
  short_description: z.string().optional(),
  price: z.coerce.number().min(0).optional(),
  stock_quantity: z.coerce.number().int().min(0).optional(),
  attributes: z.string().optional(),
  brand: z.string().optional(),
  condition: z.string().optional(),
  warranty: z.string().optional(),
  features: z.string().optional(),
  existing_images: z.string().optional(), // JSON array of kept image URLs
});

module.exports = {
  createProductSchema,
  updateProductSchema,
};
