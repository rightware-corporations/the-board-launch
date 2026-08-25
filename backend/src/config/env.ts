import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().default(4000),
    API_BASE_URL: z.string().url().default("http://localhost:4000"),
    WEB_APP_URL: z.string().url().default("http://localhost:8080"),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1).optional(),
    JWT_SECRET: z.string().min(32),
    JWT_ISSUER: z.string().min(1).default("the-board-api"),
    JWT_AUDIENCE: z.string().min(1).default("the-board-web"),
    JWT_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(86_400).default(60 * 60 * 8),
    ADMIN_OWNER_EMAIL: z.string().email(),
    ADMIN_OWNER_PASSWORD: z.string().min(8),
    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().default("THE BOARD <no-reply@theboard.co.mz>"),
    COMMERCIAL_EMAIL: z.string().email().optional(),
    GATEWAY_PROVIDER: z.enum(["mock", "paysuite", "gateway_rw", "verox"]).default("mock"),
    GATEWAY_BASE_URL: z.string().url().optional(),
    GATEWAY_API_KEY: z.string().optional(),
    GATEWAY_WEBHOOK_SECRET: z.string().min(12),
    VEROX_WEBHOOK_SIGNING_SECRET: z.string().min(12).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.GATEWAY_PROVIDER !== "verox") {
      return;
    }

    if (!value.GATEWAY_BASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GATEWAY_BASE_URL"],
        message: "GATEWAY_BASE_URL is required when GATEWAY_PROVIDER=verox",
      });
    }

    if (!value.GATEWAY_API_KEY?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GATEWAY_API_KEY"],
        message: "GATEWAY_API_KEY is required when GATEWAY_PROVIDER=verox",
      });
    }

    if (!value.VEROX_WEBHOOK_SIGNING_SECRET?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["VEROX_WEBHOOK_SIGNING_SECRET"],
        message: "VEROX_WEBHOOK_SIGNING_SECRET is required when GATEWAY_PROVIDER=verox",
      });
    }
  });

export const env = envSchema.parse(process.env);
export type Env = typeof env;
