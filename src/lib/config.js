const env = import.meta.env;

const resolveSupabaseProjectId = (url, explicitId) => {
  if (explicitId) {
    return explicitId;
  }

  if (!url) {
    return '';
  }

  try {
    return new URL(url).hostname.split('.')[0] ?? '';
  } catch {
    return '';
  }
};

const supabaseProjectId = resolveSupabaseProjectId(
  env.VITE_SUPABASE_URL ?? '',
  env.VITE_SUPABASE_PROJECT_ID ?? '',
);

const supabaseOrganizationSlug = env.VITE_SUPABASE_ORGANIZATION_SLUG ?? '';
const githubRepo = env.VITE_GITHUB_REPO ?? '';

export const config = {
  supabaseUrl: env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  supabaseProjectId,
  supabaseOrganizationSlug,
  githubRepo,
  supabaseDashboardUrl: supabaseProjectId
    ? `https://supabase.com/dashboard/project/${supabaseProjectId}`
    : 'https://supabase.com/dashboard/projects',
  supabaseGithubIntegrationUrl: supabaseProjectId
    ? `https://supabase.com/dashboard/project/${supabaseProjectId}/settings/integrations`
    : 'https://supabase.com/dashboard',
  githubRepoUrl: githubRepo ? `https://github.com/${githubRepo}` : 'https://github.com/',
  vercelDeployHook: env.VITE_VERCEL_DEPLOY_HOOK ?? '',
  vercelAiGatewayApiKey: env.VITE_VERCEL_AI_GATEWAY_API_KEY ?? '',
  financialUsername: env.VITE_FINANCIAL_USERNAME ?? 'David-bajo',
  financialPassword: env.VITE_FINANCIAL_PASSWORD ?? '',
  paypalClientId: env.VITE_PAYPAL_CLIENT_ID ?? '',
  paypalClientSecret: env.VITE_PAYPAL_CLIENT_SECRET ?? '',
  paypalMode:
    env.VITE_PAYPAL_MODE === 'production' || env.VITE_PAYPAL_ENVIRONMENT === 'production'
      ? 'production'
      : 'sandbox',
  paypalSandboxBuyerEmail: env.VITE_PAYPAL_SANDBOX_BUYER_EMAIL ?? '',
  paypalSandboxUrl:
    env.VITE_PAYPAL_MODE === 'production' || env.VITE_PAYPAL_ENVIRONMENT === 'production'
      ? 'https://www.paypal.com'
      : 'https://www.sandbox.paypal.com',
  paypalDeveloperUrl: 'https://developer.paypal.com/dashboard/',
  pushApiUrl: env.VITE_PUSH_API_URL ?? '',
};
export const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);
export const hasVercelHook = Boolean(config.vercelDeployHook);
export const hasVercelAiGateway = Boolean(config.vercelAiGatewayApiKey);
export const hasPayPalApi = Boolean(config.paypalClientId && config.paypalClientSecret);
export const hasPayPal = hasPayPalApi;
export const hasPushApi = Boolean(config.pushApiUrl);
export const hasGithubRepo = Boolean(config.githubRepo);
