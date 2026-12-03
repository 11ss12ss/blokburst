// Blokburst site settings.
// Fill these two values in from Supabase: Project Settings > API (or Data API).
// The anon key is safe to put here: the database's security rules decide what anyone can do.
window.BB_CONFIG = {
  SUPABASE_URL: 'https://qfhesjtdkhzslkgnncuq.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_YvphyEkyHr9yWGI4-Jqhgw_UkQeOE7f',
  // Set to true after you turn on Google sign-in in Supabase (Authentication > Providers > Google).
  GOOGLE_LOGIN: false,
  // Legal: a contact email you control (for privacy and copyright requests), and where you operate.
  // Leave the email blank to route requests through "Report a concern" in the app.
  LEGAL_CONTACT: '',          // e.g. 'support@yourdomain.com'
  LEGAL_PLACE: '[your country or state]',  // e.g. 'California, USA'
  // Google Analytics 4 Measurement ID. Paste yours from Google Analytics (Admin > Data Streams > your web
  // stream > Measurement ID). It looks like 'G-XXXXXXXXXX'. Leave blank to turn analytics off.
  GA_ID: 'G-CLWZYQKRHT'
};
