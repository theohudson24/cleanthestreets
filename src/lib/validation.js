import { z } from "zod";

import { validUS } from "./geography.mjs";
import { categories } from "./road.mjs";
export const ISSUE_TYPES = Object.keys(categories);

export const REPORT_STATUSES = ["reported", "in_progress", "fixed"];

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .refine((v) => Buffer.byteLength(v) <= 72, "Password exceeds 72 bytes.")
  .refine((value) => /[A-Z]/.test(value), {
    message: "Password must include at least one uppercase letter.",
  })
  .refine((value) => /[a-z]/.test(value), {
    message: "Password must include at least one lowercase letter.",
  })
  .refine((value) => /\d/.test(value), {
    message: "Password must include at least one number.",
  })
  .refine((value) => /[^A-Za-z0-9]/.test(value), {
    message: "Password must include at least one special character.",
  });

const trimmedOptionalString = (maxLength) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .transform((value) => value || null)
    .optional();

const nullableHttpsUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) =>
      value === "" ||
      (URL.canParse(value) &&
        new URL(value).protocol === "https:" &&
        !new URL(value).username &&
        !new URL(value).password),
    {
      message: "Avatar URL must use https.",
    },
  )
  .transform((value) => value || null)
  .optional();

export const signinSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(8)
      .max(72)
      .refine((v) => Buffer.byteLength(v) <= 72, "Password exceeds 72 bytes."),
  })
  .strict();

export const signupSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    password: passwordSchema,
    displayName: z.string().trim().min(2).max(60),
  })
  .strict();

export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().min(2).max(60),
    bio: trimmedOptionalString(280),
    location: trimmedOptionalString(120),
    avatarUrl: nullableHttpsUrl,
  })
  .strict();

export const passwordChangeSchema = z
  .object({
    currentPassword: z
      .string()
      .min(8)
      .max(72)
      .refine((v) => Buffer.byteLength(v) <= 72, "Password exceeds 72 bytes."),
    newPassword: passwordSchema,
  })
  .strict()
  .refine(
    (v) => v.currentPassword !== v.newPassword,
    "Choose a different password.",
  );
export const createReportSchema = z
  .object({
    issueType: z.enum(ISSUE_TYPES),
    description: trimmedOptionalString(500),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    severity: z.number().int().min(1).max(5).nullable().optional(),
    address: trimmedOptionalString(200),
    submissionId: z.string().uuid().optional(),
    images: z.array(z.uuid()).max(5).optional().default([]),
  })
  .strict()
  .refine(
    (r) => validUS(r.latitude, r.longitude),
    "Choose a US road location.",
  );

export const updateReportSchema = z
  .object({
    description: trimmedOptionalString(500),
    address: trimmedOptionalString(200),
    severity: z.number().int().min(1).max(5).optional(),
    issueType: z.enum(ISSUE_TYPES).optional(),
    hidden: z.boolean().optional(),
    status: z.enum(REPORT_STATUSES).optional(),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    { message: "No valid changes submitted." },
  );

export const reportsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    issueType: z.enum(ISSUE_TYPES).optional(),
    status: z.enum(REPORT_STATUSES).optional(),
    mine: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
  })
  .strict();

export const reportIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .pipe(z.number().max(2147483647));

export const myReportsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(250).default(100),
  })
  .strict();
