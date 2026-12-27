import { z } from 'zod';

/** Treats blank entries from a copied env template as unset. */
const optionalSecret = z
  .string()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

/** Published in the repository so that the project runs without any setup. */
const LOCAL_SESSION_SECRET = 'local-development-only-session-secret';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    WEB_ORIGIN: z.string().default('http://localhost:5173'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    DATABASE_URL: z.string().min(1),
    SESSION_SECRET: z.string().min(32, 'must be at least 32 characters'),
    MAPS_PROVIDER: z.enum(['fake', 'google']).default('fake'),
    GOOGLE_MAPS_SERVER_KEY: optionalSecret,
    AI_PROVIDER: z.enum(['fake', 'openai']).default('fake'),
    OPENAI_API_KEY: optionalSecret,
    AI_MODEL: z.string().min(1).default('gpt-6.1-terra'),
    AI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(10_000).default(10_000),
  })
  .superRefine((env, ctx) => {
    const requireKey = (path: string, message: string) => {
      ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (env.NODE_ENV === 'production' && env.SESSION_SECRET === LOCAL_SESSION_SECRET) {
      requireKey('SESSION_SECRET', 'must be a new, private value in production');
    }
    if (env.MAPS_PROVIDER === 'google' && !env.GOOGLE_MAPS_SERVER_KEY) {
      requireKey('GOOGLE_MAPS_SERVER_KEY', 'is required when MAPS_PROVIDER=google');
    }
    if (env.AI_PROVIDER === 'openai' && !env.OPENAI_API_KEY) {
      requireKey('OPENAI_API_KEY', 'is required when AI_PROVIDER=openai');
    }
  });

export interface Config {
  isProduction: boolean;
  port: number;
  webOrigins: string[];
  trustProxyHops: number;
  databaseUrl: string;
  sessionSecret: string;
  /** Set only when Google is the selected mapping provider. */
  googleMapsKey: string | undefined;
  /** The key is set only when OpenAI is the selected model provider. */
  ai: { openAiKey: string | undefined; model: string; timeoutMs: number };
}

/**
 * Fills in what Vercel already knows: the addresses of the deployment, and that its proxy sets the
 * client IP. Values set by hand win.
 */
export function withVercelDefaults(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const hosts = [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_BRANCH_URL, env.VERCEL_URL];
  const origins = new Set(hosts.filter(Boolean).map((host) => `https://${host ?? ''}`));
  return { WEB_ORIGIN: [...origins].join(','), TRUST_PROXY_HOPS: '1', ...env };
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    // Name the variables only; echoing values could write secrets to the console.
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n- ${problems.join('\n- ')}`);
  }
  const { data } = result;
  return {
    isProduction: data.NODE_ENV === 'production',
    port: data.API_PORT,
    webOrigins: data.WEB_ORIGIN.split(',').map((origin) => origin.trim()),
    trustProxyHops: data.TRUST_PROXY_HOPS,
    databaseUrl: data.DATABASE_URL,
    sessionSecret: data.SESSION_SECRET,
    ai: {
      openAiKey: data.AI_PROVIDER === 'openai' ? data.OPENAI_API_KEY : undefined,
      model: data.AI_MODEL,
      timeoutMs: data.AI_TIMEOUT_MS,
    },
    googleMapsKey: data.MAPS_PROVIDER === 'google' ? data.GOOGLE_MAPS_SERVER_KEY : undefined,
  };
}
