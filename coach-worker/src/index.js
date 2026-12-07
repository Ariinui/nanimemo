// Coach IA de nanimemo : chat, quiz et fiche de révision à partir du contenu d'un set.
// Les consignes (prompts) sont ICI, côté serveur : le client n'envoie que le contenu et la question.
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const ALLOWED_ORIGINS = ['https://ariinui.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const MAX_CONTEXT = 12000; // caractères du contenu du set
const MAX_MSG = 1200;
const MAX_MSGS = 10;

// Limite douce par IP (par instance du Worker) : 40 requêtes / 10 min.
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 600000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 500) hits.clear();
  return arr.length > 40;
}

function cors(origin) {
  return {
    'access-control-allow-origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'origin',
  };
}
const json = (obj, status, origin) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...cors(origin) } });

function contextText(ctx) {
  const title = String(ctx?.title || '').slice(0, 200);
  const cards = Array.isArray(ctx?.cards) ? ctx.cards : [];
  let out = `Titre du set : ${title}\n`;
  if (ctx?.lesson) out += `\nLeçon :\n${String(ctx.lesson)}\n`;
  out += '\nCartes (terme = définition) :\n';
  for (const c of cards) {
    const line = `- ${String(c.t || '').slice(0, 200)} = ${String(c.d || '').slice(0, 300)}\n`;
    if (out.length + line.length > MAX_CONTEXT) break;
    out += line;
  }
  return out.slice(0, MAX_CONTEXT);
}

// Gemma 4 « réfléchit » par défaut et ce raisonnement mange les tokens : on le coupe.
const NO_THINK = { chat_template_kwargs: { enable_thinking: false } };

const BASE =
  "Tu es le coach de révision de nanimemo, un tuteur bienveillant et précis. Tu réponds en français, de façon courte et claire. " +
  "Tu t'appuies d'abord sur le contenu du set fourni. Si la réponse n'y est pas, dis-le puis aide avec tes connaissances générales, " +
  "sans inventer. Pour le tahitien, ne devine jamais un mot : si tu n'es pas sûr, dis-le.";

function build(task, body) {
  const ctx = contextText(body.context);
  if (task === 'chat') {
    const msgs = (Array.isArray(body.messages) ? body.messages : [])
      .slice(-MAX_MSGS)
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, MAX_MSG) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null;
    return { ...NO_THINK, max_tokens: 900, messages: [{ role: 'system', content: `${BASE}\n\n${ctx}` }, ...msgs] };
  }
  if (task === 'quiz') {
    const n = Math.min(Math.max(parseInt(body.count, 10) || 5, 3), 8);
    return {
      ...NO_THINK,
      max_tokens: 2000,
      messages: [
        {
          role: 'system',
          content:
            `${BASE}\n\nCrée ${n} questions à choix multiples (4 choix, une seule bonne réponse) pour tester la compréhension, ` +
            `pas seulement la mémorisation mot à mot. Varie les questions. Réponds UNIQUEMENT par un tableau JSON, sans texte autour ni balises : ` +
            `[{"question":"...","choices":["...","...","...","..."],"answer":0,"explanation":"..."}] où "answer" est l'indice (0-3) de la bonne réponse.\n\n${ctx}`,
        },
        { role: 'user', content: `Génère ${n} questions.` },
      ],
    };
  }
  if (task === 'sheet') {
    return {
      ...NO_THINK,
      max_tokens: 1800,
      messages: [
        {
          role: 'system',
          content:
            `${BASE}\n\nRédige une fiche de révision structurée du contenu : titres courts, listes à puces, ce qu'il faut absolument retenir, ` +
            `et pour finir 3 pièges ou confusions fréquentes. Utilise un Markdown simple (## titres, - listes, **gras**). Reste fidèle au contenu.\n\n${ctx}`,
        },
        { role: 'user', content: 'Fais la fiche de révision.' },
      ],
    };
  }
  return null;
}

function textOf(res) {
  if (typeof res?.response === 'string') return res.response;
  const c = res?.choices?.[0]?.message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => p?.text || '').join('');
  return '';
}

function parseQuiz(text) {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return null;
  try {
    const arr = JSON.parse(m[0]);
    const ok = arr
      .filter((q) => q && typeof q.question === 'string' && Array.isArray(q.choices) && q.choices.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4)
      .map((q) => ({ question: q.question, choices: q.choices.map(String), answer: q.answer, explanation: String(q.explanation || '') }));
    return ok.length ? ok : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (req.method !== 'POST') return json({ error: 'POST uniquement' }, 405, origin);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origine non autorisée' }, 403, origin);
    if (tooMany(req.headers.get('cf-connecting-ip') || 'x')) return json({ error: 'Trop de demandes, patiente quelques minutes.' }, 429, origin);

    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: 'JSON invalide' }, 400, origin);
    }
    const params = build(body.task, body);
    if (!params) return json({ error: 'Demande invalide' }, 400, origin);

    try {
      // Réponse parfois vide (ou quiz illisible) : un 2e essai règle presque toujours le problème.
      let text = '';
      let quiz = null;
      for (let i = 0; i < 2 && !(body.task === 'quiz' ? quiz : text); i++) {
        text = textOf(await env.AI.run(MODEL, params)).trim();
        if (body.task === 'quiz') quiz = parseQuiz(text);
      }
      if (!text) return json({ error: "Le coach n'a pas répondu, réessaie." }, 502, origin);
      if (body.task === 'quiz') {
        if (!quiz) return json({ error: 'Quiz illisible, réessaie.' }, 502, origin);
        return json({ quiz }, 200, origin);
      }
      return json({ text }, 200, origin);
    } catch (e) {
      const msg = String(e?.message || e);
      const quota = /limit|quota|neuron|capacity|429/i.test(msg);
      return json({ error: quota ? "Le quota gratuit du jour est atteint. Réessaie demain." : 'Le coach est indisponible, réessaie.' }, quota ? 429 : 502, origin);
    }
  },
};
