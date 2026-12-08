import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const signupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters')
    .max(40, 'Username cannot exceed 40 characters')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Use letters, numbers, dots, underscores, or hyphens'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters'),
});

export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(40, 'Display name cannot exceed 40 characters'),
  heightCm: z
    .number()
    .min(80, 'Height must be at least 80 cm')
    .max(260, 'Height must be at most 260 cm')
    .nullable(),
  weightKg: z
    .number()
    .min(25, 'Weight must be at least 25 kg')
    .max(350, 'Weight must be at most 350 kg')
    .nullable(),
});

export const workoutSubmissionSchema = z.object({
  startedAtIso: z.string().min(1),
  endedAtIso: z.string().min(1),
  totalDurationSeconds: z.number().int().min(0),
  activeDurationSeconds: z.number().int().min(0),
  restDurationSeconds: z.number().int().min(0),
  clientSubmissionId: z.string().min(8),
  sets: z
    .array(
      z.object({
        setNumber: z.number().int().min(1),
        exerciseId: z.enum(['squats', 'pushups', 'bicep_curls', 'shoulder_press', 'lunges']),
        durationSeconds: z.number().int().min(0),
        reps: z.array(
          z.object({
            repNumber: z.number().int().min(1),
            isValid: z.boolean(),
            formScore: z.number().min(0).max(100),
          })
        ),
      })
    )
    .min(1, 'At least one exercise set is required to save'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
