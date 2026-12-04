// Prisca Biyogo — secrétaire de séance IA (démo Timmy)
// Cloudflare Worker : sert la page (dossier public/) et les routes /api/*.
// Les clés restent ici, côté serveur (secrets Cloudflare), jamais dans le navigateur.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const EMAIL_RX = /^[^\s@<>,;:]+@[^\s@<>,;:]+\.[a-z]{2,}$/i;

function authorized(req, env) {
  if (!env.DEMO_CODE) return true; // pas de code configuré : accès libre (à éviter en production)
  return req.headers.get("x-demo-code") === env.DEMO_CODE;
}

async function readJson(req, max = 400_000) {
  const text = await req.text();
  if (text.length > max) throw new Error("payload_too_large");
  return JSON.parse(text || "{}");
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (!p.startsWith("/api/")) return env.ASSETS.fetch(req);

    try {
      // ---- Routes publiques (formulaire d'inscription des invités) ----
      if (p === "/api/session-info" && req.method === "GET") return sessionInfo(url, env);
      if (p === "/api/guests" && req.method === "POST") return registerGuest(req, env);

      // ---- Routes opérateur (code d'accès) ----
      if (!authorized(req, env)) return json({ ok: false, error: "code" }, 401);
      if (p === "/api/status") return status(env);
      if (p === "/api/session" && req.method === "POST") return createSession(req, env);
      if (p === "/api/guests" && req.method === "GET") return listGuests(url, env);
      if (p === "/api/redact" && req.method === "POST") return redact(req, env);
      if (p === "/api/send" && req.method === "POST") return sendMail(req, env);
      if (p === "/api/tts" && req.method === "POST") return tts(req, env);
      if (p === "/api/stt-token" && req.method === "POST") return sttToken(env);
      if (p === "/api/history" && req.method === "POST") return saveHistory(req, env);
      if (p === "/api/history" && req.method === "GET") return getHistory(url, env);
      return json({ ok: false, error: "not_found" }, 404);
    } catch (e) {
      return json({ ok: false, error: String(e.message || e) }, 500);
    }
  },
};

// ------------------------------------------------------------------ statut
function status(env) {
  const email = env.RESEND_API_KEY ? "Resend" : env.BREVO_API_KEY ? "Brevo" : null;
  return json({
    code: true,
    claude: !!env.ANTHROPIC_API_KEY,
    model: env.MODEL || "claude-opus-5-5",
    email,
    from: env.MAIL_FROM || null,
    voice: !!env.ELEVENLABS_API_KEY,
    stt: env.DEEPGRAM_API_KEY ? "Deepgram" : null,
    guests: !!env.PRISCA_KV,
  });
}

// ------------------------------------------------------------------ inscriptions
function sid() {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (const b of crypto.getRandomValues(new Uint8Array(6))) s += a[b % a.length];
  return s;
}

async function createSession(req, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const b = await readJson(req);
  const id = sid();
  const meta = { title: String(b.title || "Séance").slice(0, 160), date: String(b.date || "").slice(0, 60), place: String(b.place || "").slice(0, 80), created: Date.now() };
  await env.PRISCA_KV.put(`s:${id}`, JSON.stringify(meta), { expirationTtl: 60 * 60 * 24 * 3 });
  return json({ ok: true, id });
}

async function sessionInfo(url, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const id = (url.searchParams.get("s") || "").toLowerCase();
  const meta = id && (await env.PRISCA_KV.get(`s:${id}`, "json"));
  if (!meta) return json({ ok: false, error: "session" }, 404);
  return json({ ok: true, title: meta.title, date: meta.date, place: meta.place });
}

async function registerGuest(req, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const b = await readJson(req, 4000);
  const id = String(b.session || "").toLowerCase();
  if (!id || !(await env.PRISCA_KV.get(`s:${id}`))) return json({ ok: false, error: "session" }, 404);
  const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
  const g = { prenom: clean(b.prenom, 60), nom: clean(b.nom, 60), email: clean(b.email, 120).toLowerCase(), entreprise: clean(b.entreprise, 100), fonction: clean(b.fonction, 80), at: Date.now() };
  if (!g.prenom || !g.nom || !EMAIL_RX.test(g.email)) return json({ ok: false, error: "champs" }, 400);
  await env.PRISCA_KV.put(`g:${id}:${g.email}`, JSON.stringify(g), { expirationTtl: 60 * 60 * 24 * 3 });
  return json({ ok: true });
}

async function listGuests(url, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const id = (url.searchParams.get("session") || "").toLowerCase();
  if (!id) return json({ ok: false, error: "session" }, 400);
  const out = [];
  let cursor;
  do {
    const r = await env.PRISCA_KV.list({ prefix: `g:${id}:`, cursor });
    const vals = await Promise.all(r.keys.map((k) => env.PRISCA_KV.get(k.name, "json")));
    vals.forEach((v) => v && out.push(v));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  out.sort((a, b) => a.at - b.at);
  return json({ ok: true, guests: out });
}

// ------------------------------------------------------------------ rédaction (Claude)
const FORMAT = `Réponds UNIQUEMENT avec des lignes au format ci-dessous, une information par ligne, sans Markdown, sans autre texte. Les champs d'une même ligne sont séparés par " || ".
TITRE: intitulé de la séance
SYNTHESE: l'essentiel à retenir, 3 phrases maximum
DECISION: intitulé court || une phrase de détail
ARBITRAGE: sujet || options débattues || option retenue || motif
ACTION: responsable || tâche concrète commençant par un verbe || échéance datée ou "À préciser" || Haute, Moyenne ou Basse
SUSPENS: point resté ouvert
PROCHAINE: date et heure ou "À préciser" || point 1 ; point 2
Ordre : TITRE, SYNTHESE, toutes les DECISION, ARBITRAGE, ACTION, SUSPENS, puis PROCHAINE. Omets une rubrique vide (sauf TITRE et SYNTHESE).`;

function buildPrompt(b) {
  const people = Array.isArray(b.participants) ? b.participants.slice(0, 200).map(String).join(", ") : "";
  return `Tu es Prisca Biyogo, Office Manager et secrétaire de séance chez Timmy (Libreville, Gabon, zone OHADA). Tu as assisté à la réunion ci-dessous. Rédige son compte-rendu décisionnel, en français soutenu et concis, pour des dirigeants d'entreprise.

Séance : ${b.title || "(intitulé à déduire de la transcription)"}
Date : ${b.date || "non précisée"} (date de référence pour convertir « vendredi prochain », « fin du mois », etc. en dates précises)
Lieu : ${b.place || "non précisé"}
Participants inscrits : ${people || "non précisés"}

Règles :
- La transcription est automatique : elle peut contenir des erreurs de mots. Corrige-les d'après le contexte. Les intervenants sont étiquetés « Intervenant 1, 2… » par la reconnaissance des voix, sans nom ; ces étiquettes peuvent parfois se tromper. Ne nomme une personne que si son nom est dit dans l'échange ou s'il est évident ; sinon désigne-la par sa fonction ou « À préciser ».
- N'invente jamais un fait, un chiffre, une date ou un responsable.
- Montants en francs CFA (FCFA) tels qu'énoncés.
- Une décision = ce qui a été acté. Un arbitrage = un choix entre options, avec l'option retenue et le motif.

${FORMAT}

Transcription :
"""
${String(b.transcript || "").slice(0, 300_000)}
"""`;
}

async function callClaude(env, prompt, withFallbacks) {
  const headers = { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" };
  const body = {
    model: env.MODEL || "claude-opus-5-5",
    max_tokens: 16000,
    stream: true,
    output_config: { effort: env.EFFORT || "low" },
    messages: [{ role: "user", content: prompt }],
  };
  if (withFallbacks) {
    headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
    body.fallbacks = "default";
  }
  return fetch((env.ANTHROPIC_BASE_URL || "https://api.anthropic.com") + "/v1/messages", { method: "POST", headers, body: JSON.stringify(body) });
}

async function redact(req, env) {
  if (!env.ANTHROPIC_API_KEY) return json({ ok: false, error: "ANTHROPIC_API_KEY manquante" }, 501);
  const b = await readJson(req, 1_500_000);
  const prompt = buildPrompt(b);
  let up = await callClaude(env, prompt, true);
  if (up.status === 400) up = await callClaude(env, prompt, false); // repli si l'option de secours est refusée
  if (!up.ok || !up.body) return json({ ok: false, error: `claude_${up.status}`, detail: (await up.text()).slice(0, 500) }, 502);

  // Transforme le flux SSE d'Anthropic en texte brut, au fil de l'eau.
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  (async () => {
    const reader = up.body.getReader();
    let buf = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          let ev;
          try { ev = JSON.parse(line.slice(5)); } catch { continue; }
          if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") await w.write(enc.encode(ev.delta.text));
          else if (ev.type === "error") await w.write(enc.encode("\n[[ERREUR]]"));
          else if (ev.type === "message_delta" && ev.delta?.stop_reason === "refusal") await w.write(enc.encode("\n[[ERREUR]]"));
        }
      }
    } catch {
      await w.write(enc.encode("\n[[ERREUR]]")).catch(() => {});
    } finally {
      await w.close().catch(() => {});
    }
  })();
  return new Response(readable, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

// ------------------------------------------------------------------ emails
async function sendMail(req, env) {
  const b = await readJson(req, 3_000_000);
  const to = String(b.to || "").trim().toLowerCase();
  // Pièce jointe facultative (le compte-rendu en PDF, base64), 2 Mo maximum.
  let att = null;
  if (b.attachment && b.attachment.content) {
    const content = String(b.attachment.content).replace(/\s/g, "");
    if (content.length > 2_800_000 || !/^[A-Za-z0-9+/=]+$/.test(content)) return json({ ok: false, error: "piece_jointe_invalide" }, 400);
    const filename = String(b.attachment.filename || "compte-rendu.pdf").replace(/[\\/:*?"<>|\r\n]/g, "").slice(0, 120) || "compte-rendu.pdf";
    att = { filename: filename.toLowerCase().endsWith(".pdf") ? filename : filename + ".pdf", content };
  }
  if (!EMAIL_RX.test(to)) return json({ ok: false, error: "email_invalide" }, 400);
  const subject = String(b.subject || "Compte-rendu de séance").slice(0, 200);
  const html = String(b.html || "");
  const text = String(b.text || "");
  const fromEmail = env.MAIL_FROM;
  const fromName = env.MAIL_FROM_NAME || "Prisca Biyogo · Timmy";
  if (!fromEmail) return json({ ok: false, error: "MAIL_FROM manquant" }, 501);

  if (env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: `${fromName} <${fromEmail}>`, to: [to], subject, html, text, reply_to: env.MAIL_REPLY_TO || undefined, attachments: att ? [att] : undefined }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? json({ ok: true, id: j.id }) : json({ ok: false, error: j.message || `resend_${r.status}` }, 502);
  }
  if (env.BREVO_API_KEY) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: fromName, email: fromEmail }, to: [{ email: to, name: String(b.name || "").slice(0, 100) || undefined }], subject, htmlContent: html, textContent: text, replyTo: env.MAIL_REPLY_TO ? { email: env.MAIL_REPLY_TO } : undefined, attachment: att ? [{ name: att.filename, content: att.content }] : undefined }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? json({ ok: true, id: j.messageId }) : json({ ok: false, error: j.message || `brevo_${r.status}` }, 502);
  }
  return json({ ok: false, error: "aucun service email configuré" }, 501);
}

// ------------------------------------------------------------------ voix (ElevenLabs, facultatif)
async function tts(req, env) {
  if (!env.ELEVENLABS_API_KEY) return new Response(null, { status: 204 });
  const b = await readJson(req, 10_000);
  const voice = env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: String(b.text || "").slice(0, 1500), model_id: env.ELEVENLABS_MODEL || "eleven_multilingual_v2" }),
  });
  if (!r.ok) return new Response(null, { status: 204 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}

// ------------------------------------------------------------------ transcription (Deepgram, facultatif)
async function sttToken(env) {
  if (!env.DEEPGRAM_API_KEY) return json({ ok: false, error: "no_stt" }, 404);
  const r = await fetch("https://api.deepgram.com/v1/auth/grant", {
    method: "POST",
    headers: { authorization: `Token ${env.DEEPGRAM_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ ttl_seconds: 60 }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return json({ ok: false, error: `deepgram_${r.status}` }, 502);
  return json({ ok: true, token: j.access_token });
}

// ------------------------------------------------------------------ historique des séances
// Une entrée par séance (clé h:<id>, conservée 1 an) : titre, date, lieu, participants, compte-rendu (HTML déjà échappé par la page), envois.
const HIST_TTL = 60 * 60 * 24 * 365;
async function saveHistory(req, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const b = await readJson(req, 600_000);
  const id = String(b.id || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
  if (!id) return json({ ok: false, error: "id" }, 400);
  const people = (Array.isArray(b.participants) ? b.participants : []).slice(0, 300).map((x) => ({
    name: String(x.name || "").slice(0, 120), email: String(x.email || "").slice(0, 160), org: String(x.org || "").slice(0, 120),
  }));
  const rec = {
    id, title: String(b.title || "Séance").slice(0, 160), date: String(b.date || "").slice(0, 60), place: String(b.place || "").slice(0, 80),
    session: String(b.session || "").slice(0, 20), participants: people, crHtml: String(b.crHtml || "").slice(0, 400_000),
    sent: Number(b.sent) || 0, ts: Number(b.ts) || Date.now(), updated: Date.now(),
  };
  // Données du compte-rendu (pour regénérer le PDF depuis l'historique), si raisonnables.
  try { const cd = JSON.stringify(b.crData || null); if (cd.length < 300_000) rec.crData = JSON.parse(cd); } catch (e) {}
  const meta = { title: rec.title, date: rec.date, place: rec.place, n: people.length, sent: rec.sent, ts: rec.ts, cr: !!rec.crHtml };
  await env.PRISCA_KV.put(`h:${id}`, JSON.stringify(rec), { expirationTtl: HIST_TTL, metadata: meta });
  return json({ ok: true });
}

async function getHistory(url, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const id = (url.searchParams.get("id") || "").replace(/[^a-z0-9-]/gi, "");
  if (id) {
    const rec = await env.PRISCA_KV.get(`h:${id}`, "json");
    return rec ? json({ ok: true, item: rec }) : json({ ok: false, error: "not_found" }, 404);
  }
  const items = [];
  let cursor;
  do {
    const r = await env.PRISCA_KV.list({ prefix: "h:", cursor });
    for (const k of r.keys) items.push({ id: k.name.slice(2), ...(k.metadata || {}) });
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor && items.length < 500);
  items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return json({ ok: true, items: items.slice(0, 100) });
}
