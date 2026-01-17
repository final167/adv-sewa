import { z } from 'zod';

// Phone number validation
export const phoneSchema = z.string()
  .length(10, 'Phone number must be 10 digits')
  .regex(/^\d+$/, 'Phone number must contain only digits');

// OTP validation
export const otpSchema = z.string()
  .length(6, 'OTP must be 6 digits')
  .regex(/^\d+$/, 'OTP must contain only digits');

// Email validation (optional field)
export const emailSchema = z.string()
  .email('Invalid email address')
  .optional()
  .or(z.literal(''));

// Enrollment number validation
export const enrollmentSchema = z.string()
  .regex(/^[A-Z]{1,3}\/\d+\/\d{4}$/, 'Format: D/1234/2020')
  .optional()
  .or(z.literal(''));

// Order creation validation
export const orderSchema = z.object({
  court_id: z.string().uuid('Please select a court'),
  work_type_id: z.string().uuid('Please select a work type'),
  description: z.string().min(10, 'Description must be at least 10 characters').max(500, 'Description too long'),
  instructions: z.string().max(500, 'Instructions too long').optional(),
  is_urgent: z.boolean(),
});

// Work type validation
export const workTypeSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(100, 'Name too long'),
  description: z.string().max(500, 'Description too long').optional(),
  normal_price: z.number().min(1, 'Price must be at least ₹1').max(100000, 'Price too high'),
  urgent_price: z.number().min(1, 'Price must be at least ₹1').max(100000, 'Price too high'),
  is_active: z.boolean(),
}).refine(data => data.urgent_price >= data.normal_price, {
  message: 'Urgent price must be equal or higher than normal price',
  path: ['urgent_price'],
});

// Payment settings validation
export const paymentSettingsSchema = z.object({
  upi_id: z.string().regex(/^[\w.-]+@[\w]+$/, 'Invalid UPI ID format').optional().or(z.literal('')),
  bank_name: z.string().max(100, 'Bank name too long').optional(),
  account_number: z.string().regex(/^\d{9,18}$/, 'Account number must be 9-18 digits').optional().or(z.literal('')),
  ifsc_code: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code format').optional().or(z.literal('')),
  account_holder: z.string().max(100, 'Account holder name too long').optional(),
  commission_percent: z.number().min(0, 'Commission cannot be negative').max(50, 'Commission too high'),
});

// Profile update validation
export const profileSchema = z.object({
  full_name: z.string().min(2, 'Name too short').max(100, 'Name too long').optional(),
  email: emailSchema,
  enrollment_number: enrollmentSchema,
});

// Validation helper function
export function validateField<T>(schema: z.ZodSchema<T>, value: unknown): { success: boolean; error?: string; data?: T } {
  const result = schema.safeParse(value);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error.errors[0]?.message };
}

// Format validation errors for display
export function formatZodError(error: z.ZodError): string {
  return error.errors.map(e => e.message).join(', ');
}
