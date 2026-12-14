// Supabase-Verbindung, beides aus dem Supabase-Dashboard:
// supabaseUrl     = Project URL (https://<id>.supabase.co)
// supabaseAnonKey = der "Publishable key" (beginnt mit sb_publishable_). Er ist öffentlich.
// Den "Secret key" NIE hier eintragen.
// Solange beide leer sind, läuft die App im Demo-Modus mit Beispieldaten auf dem Gerät.
window.BVI_CONFIG = {
  supabaseUrl: "https://gbldbimvastkwyuubawo.supabase.co",
  supabaseAnonKey: "sb_publishable_O1mmGipLFXWfzMz-5n01OQ_8206HS3N",
  // PostHog (EU), öffentlicher Projekt-Token: kann nur Ereignisse senden, nichts lesen
  posthogKey: "phc_xTqe7dVP5Vif3grhNBgmVvUSswvg6w9kCNeSoVt3ZnqZ"
};
