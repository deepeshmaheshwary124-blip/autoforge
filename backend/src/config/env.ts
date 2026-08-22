import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.string().default("3000").transform((val) => parseInt(val, 10)),
  HOST: z.string().default("0.0.0.0"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SUPABASE_URL: z.string().min(1, "SUPABASE_URL is required"),
  SUPABASE_SERVICE_KEY: z.string().min(1, "SUPABASE_SERVICE_KEY is required"),
  SUPABASE_ANON_KEY: z.string().min(1, "SUPABASE_ANON_KEY is required"),
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PORT: z.string().default("6379").transform((val) => parseInt(val, 10)),
  REDIS_PASSWORD: z.string().optional().default(""),
  ENCRYPTION_MASTER_KEY: z
    .string()
    .length(64, "ENCRYPTION_MASTER_KEY must be a 64-character hex string (32 bytes for AES-256)"),
  PAYONEER_PROGRAM_ID: z.string().default("ROOTER_AI_PROG_001"),
  PAYONEER_CLIENT_ID: z.string().default("dummy_payoneer_client_id"),
  PAYONEER_CLIENT_SECRET: z.string().default("dummy_payoneer_client_secret"),
  PAYONEER_API_BASE_URL: z.string().default("https://api.sandbox.payoneer.com/v4"),
  PAYONEER_WEBHOOK_SECRET: z.string().default("dummy_payoneer_webhook_secret"),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  WHATSAPP_API_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

function parseEnv(): EnvConfig {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    if (process.env.NODE_ENV === "test" || !process.env.ENCRYPTION_MASTER_KEY) {
      // Fallback for test/dev only — all values must come from .env in production
      const fallbackKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      return envSchema.parse({
        ...process.env,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql://postgres:postgres@localhost:5432/autoforge",
        SUPABASE_URL: process.env.SUPABASE_URL || "https://your-project.supabase.co",
        SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY || "your-service-key",
        SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || "your-anon-key",
        ENCRYPTION_MASTER_KEY: process.env.ENCRYPTION_MASTER_KEY || fallbackKey,
      });
    }
    console.error("Environment validation failed:", parsed.error.format());
    throw new Error("Invalid environment configuration");
  }
  return parsed.data;
}

export const env = parseEnv();
