import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const submitAttemptSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        optionId: z.string().min(1).nullable(),
      })
    )
    .max(500),
});

const dateInput = z
  .string()
  .min(1, "Required")
  .refine(
    (value) => !Number.isNaN(new Date(value).getTime()),
    "Invalid date/time"
  );

export const quizDetailsSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(160),
    description: z.string().trim().max(2000).optional().or(z.literal("")),
    startAt: dateInput,
    endAt: dateInput,
  })
  .refine((data) => new Date(data.endAt) > new Date(data.startAt), {
    message: "End time must be after the start time",
    path: ["endAt"],
  });

export const questionSchema = z
  .object({
    text: z.string().trim().min(3, "Question text is too short").max(1000),
    explanation: z.string().trim().max(1000).optional().or(z.literal("")),
    points: z.coerce.number().int().min(1, "At least 1 point").max(1000),
  })
  .strict();

export const optionSchema = z.object({
  text: z.string().trim().min(1, "Option text is required").max(500),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}
