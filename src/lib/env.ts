// Server-side settings. Read from Vercel env vars (process.env) with Astro's import.meta.env as a fallback.
const get = (k: string): string => (process.env[k] ?? (import.meta.env as any)[k] ?? '').toString().trim();

export const env = {
  siteUrl: () => (get('SITE_URL') || 'http://localhost:4321').replace(/\/$/, ''),
  supabaseUrl: () => get('PUBLIC_SUPABASE_URL'),
  supabaseAnon: () => get('PUBLIC_SUPABASE_ANON_KEY'),
  supabaseService: () => get('SUPABASE_SERVICE_ROLE_KEY'),
  squareToken: () => get('SQUARE_ACCESS_TOKEN'),
  squareEnv: () => (get('SQUARE_ENV') === 'production' ? 'production' : 'sandbox'),
  squareLocation: () => get('SQUARE_LOCATION_ID'),
  squareAppId: () => get('PUBLIC_SQUARE_APP_ID'),
  squareWebhookKey: () => get('SQUARE_WEBHOOK_SIGNATURE_KEY'),
  squareWebhookUrl: () => get('SQUARE_WEBHOOK_URL'),
  squareMembershipPlanVariation: () => get('SQUARE_MEMBERSHIP_PLAN_VARIATION_ID'),
  resendKey: () => get('RESEND_API_KEY'),
  mailFrom: () => get('MAIL_FROM') || 'F.I.T. <noreply@firstintraininglv.com>',
  mailReplyTo: () => get('MAIL_REPLY_TO') || 'inquiries@firstintraininglv.com',
};

export const configured = {
  supabase: () => !!(env.supabaseUrl() && env.supabaseAnon() && env.supabaseService()),
  square: () => !!(env.squareToken() && env.squareLocation() && env.squareAppId()),
  squareMembership: () => configured.square() && !!env.squareMembershipPlanVariation(),
  resend: () => !!env.resendKey(),
};
