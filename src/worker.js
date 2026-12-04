// Prisca Biyogo — secrétaire de séance IA (démo Timmy)
// Cloudflare Worker : sert la page (dossier public/) et les routes /api/*.
// Les clés restent ici, côté serveur (secrets Cloudflare), jamais dans le navigateur.

import { DurableObject } from "cloudflare:workers";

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
      // ---- Micros relais (téléphones posés dans la salle) : la page /relais n'a que l'identifiant de salle ----
      if (p === "/api/relay/ws") return relaySocket(req, url, env);
      if (p === "/api/relay/token" && req.method === "POST") return relayToken(req, env);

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
      if (p === "/api/relay-room" && req.method === "POST") return createRelayRoom(env);
      if (p === "/api/brand" && req.method === "GET") return getBrand(env);
      if (p === "/api/brand" && req.method === "POST") return saveBrand(req, env);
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
    relay: !!env.RELAY,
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
  const civ = ["M.", "Mme"].includes(b.civ) ? b.civ : "";
  const g = { civ, prenom: clean(b.prenom, 60), nom: clean(b.nom, 60), email: clean(b.email, 120).toLowerCase(), entreprise: clean(b.entreprise, 100), fonction: clean(b.fonction, 80), at: Date.now() };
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

// Longues séances : Claude Opus 5.5 lit 1 million de jetons. 1 200 000 caractères ≈ 300 000 jetons ≈ 12 à 15 heures de parole.
// Au-delà, on garde le début (ouverture, ordre du jour) et toute la fin (décisions et conclusions), jamais seulement le début.
const TX_MAX = 1_200_000;
function fitTranscript(t) {
  t = String(t || "");
  if (t.length <= TX_MAX) return t;
  return t.slice(0, 200_000) + "\n[… passage central de la séance omis pour la longueur …]\n" + t.slice(-(TX_MAX - 200_000));
}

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
${fitTranscript(b.transcript)}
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
  const b = await readJson(req, 3_000_000);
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
  // Pièces jointes facultatives (base64) : le compte-rendu en PDF, et en Word (.docx) pour le secrétaire de séance.
  // Deux fichiers au plus, 2 Mo en tout ; seules les extensions .pdf et .docx sont acceptées.
  const atts = [];
  const rawAtts = (Array.isArray(b.attachments) ? b.attachments : b.attachment ? [b.attachment] : []).filter((a) => a && a.content).slice(0, 2);
  let total = 0;
  for (const a of rawAtts) {
    const content = String(a.content).replace(/\s/g, "");
    total += content.length;
    if (total > 2_800_000 || !/^[A-Za-z0-9+/=]+$/.test(content)) return json({ ok: false, error: "piece_jointe_invalide" }, 400);
    let filename = String(a.filename || "compte-rendu.pdf").replace(/[\\/:*?"<>|\r\n]/g, "").slice(0, 120) || "compte-rendu.pdf";
    if (!/\.(pdf|docx)$/i.test(filename)) filename += ".pdf";
    atts.push({ filename, content });
  }
  const att = atts.length ? atts : null;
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
      body: JSON.stringify({ from: `${fromName} <${fromEmail}>`, to: [to], subject, html, text, reply_to: env.MAIL_REPLY_TO || undefined, attachments: att || undefined }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? json({ ok: true, id: j.id }) : json({ ok: false, error: j.message || `resend_${r.status}` }, 502);
  }
  if (env.BREVO_API_KEY) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: fromName, email: fromEmail }, to: [{ email: to, name: String(b.name || "").slice(0, 100) || undefined }], subject, htmlContent: html, textContent: text, replyTo: env.MAIL_REPLY_TO ? { email: env.MAIL_REPLY_TO } : undefined, attachment: att ? att.map((a) => ({ name: a.filename, content: a.content })) : undefined }),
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
    civ: ["M.", "Mme"].includes(x.civ) ? x.civ : "", name: String(x.name || "").slice(0, 120), email: String(x.email || "").slice(0, 160), org: String(x.org || "").slice(0, 120),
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

// ------------------------------------------------------------------ micros relais
// Des téléphones posés dans la salle ouvrent /relais?r=<salle>. Chacun transcrit son son (Deepgram, jeton temporaire)
// et envoie le texte à une « salle » Durable Object, qui le relaie en direct à la page principale (rôle host).
// Le son ne transite pas par la page principale : seul le texte arrive, ce qui ménage la connexion de la salle.
const RELAY_TTL = 60 * 60 * 24 * 2;
const roomId = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);

async function createRelayRoom(env) {
  if (!env.RELAY) return json({ ok: false, error: "relay_missing" }, 501);
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const room = sid() + sid();
  await env.PRISCA_KV.put(`relay:${room}`, "1", { expirationTtl: RELAY_TTL });
  return json({ ok: true, room });
}

async function roomOk(env, room) {
  return !!(room && env.PRISCA_KV && (await env.PRISCA_KV.get(`relay:${room}`)));
}

async function relaySocket(req, url, env) {
  if (!env.RELAY) return json({ ok: false, error: "relay_missing" }, 501);
  if (req.headers.get("upgrade") !== "websocket") return json({ ok: false, error: "websocket" }, 426);
  const room = roomId(url.searchParams.get("room"));
  const role = url.searchParams.get("role") === "host" ? "host" : "mic";
  // Les WebSockets ne portent pas d'en-tête : le code opérateur passe dans l'adresse pour la page principale.
  if (role === "host" && env.DEMO_CODE && url.searchParams.get("code") !== env.DEMO_CODE) return json({ ok: false, error: "code" }, 401);
  if (!(await roomOk(env, room))) return json({ ok: false, error: "room" }, 404);
  return env.RELAY.get(env.RELAY.idFromName(room)).fetch(req);
}

async function relayToken(req, env) {
  const b = await readJson(req, 2000);
  if (!(await roomOk(env, roomId(b.room)))) return json({ ok: false, error: "room" }, 404);
  return sttToken(env);
}

export class RelayRoom extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    const role = url.searchParams.get("role") === "host" ? "host" : "mic";
    const id = String(url.searchParams.get("id") || crypto.randomUUID()).replace(/[^a-z0-9-]/gi, "").slice(0, 40);
    const [client, server] = Object.values(new WebSocketPair());
    let n = 0;
    if (role === "mic") {
      const ids = (await this.ctx.storage.get("ids")) || [];
      if (!ids.includes(id)) { ids.push(id); await this.ctx.storage.put("ids", ids); }
      n = ids.indexOf(id) + 1;
    }
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, id, n });
    if (role === "mic") {
      const st = (await this.ctx.storage.get("state")) || { on: false };
      server.send(JSON.stringify({ type: "hello", n, on: !!st.on }));
      this.toHosts({ type: "join", id, n });
    } else {
      server.send(JSON.stringify({ type: "list", mics: this.mics() }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  mics() {
    return this.ctx.getWebSockets("mic").map((w) => { const a = w.deserializeAttachment() || {}; return { id: a.id, n: a.n }; });
  }
  toHosts(m) { const s = JSON.stringify(m); for (const w of this.ctx.getWebSockets("host")) { try { w.send(s); } catch (e) {} } }
  toMics(m) { const s = JSON.stringify(m); for (const w of this.ctx.getWebSockets("mic")) { try { w.send(s); } catch (e) {} } }
  async webSocketMessage(ws, msg) {
    if (typeof msg !== "string" || msg.length > 20000) return;
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    const a = ws.deserializeAttachment() || {};
    if (a.role === "mic") {
      if (!["lvl", "fin", "st"].includes(m.type)) return;
      this.toHosts({ ...m, id: a.id, n: a.n });
    } else if (m.type === "state") {
      const st = { on: !!m.on };
      await this.ctx.storage.put("state", st);
      this.toMics({ type: "state", ...st });
    }
  }
  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === "mic") this.toHosts({ type: "leave", id: a.id, n: a.n });
    try { ws.close(code === 1005 ? 1000 : code, "bye"); } catch (e) {}
  }
  async webSocketError(ws) { await this.webSocketClose(ws, 1011); }
}

// ------------------------------------------------------------------ mise en forme du compte-rendu (en-tête organisateur, pied de page Timmy)
// Partagée entre les ordinateurs (Mac de préparation, ordinateur de la salle) : une seule fiche, clé « brand ».
async function getBrand(env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  return json({ ok: true, brand: (await env.PRISCA_KV.get("brand", "json")) || null });
}
async function saveBrand(req, env) {
  if (!env.PRISCA_KV) return json({ ok: false, error: "kv_missing" }, 501);
  const b = await readJson(req, 500_000);
  const t = (v, n) => String(v || "").replace(/[\u0000-\u0009\u000b-\u001f<>]/g, "").trim().slice(0, n);
  const logo = String(b.orgLogo || "");
  if (logo && (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 420_000)) return json({ ok: false, error: "logo" }, 400);
  const brand = {
    orgName: t(b.orgName, 120), orgAddr: t(b.orgAddr, 240), orgContact: t(b.orgContact, 240), orgLogo: logo,
    timName: t(b.timName, 80), timSite: t(b.timSite, 120), timMail: t(b.timMail, 120), timTel: t(b.timTel, 60), ts: Date.now(),
  };
  await env.PRISCA_KV.put("brand", JSON.stringify(brand));
  return json({ ok: true, ts: brand.ts });
}
