const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DEFAULT_MODEL = 'gemini-2.5-flash';
const FALLBACK_MODEL = 'gemini-2.0-flash';
const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_ITEMS = 6;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 12;

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface BibleReference {
  book: string;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
  label?: string;
}

interface ChatModelOutput {
  answer: string;
  references: BibleReference[];
  offTopic: boolean;
}

const SYSTEM_INSTRUCTION = `Você é um Assistente de Pesquisa Bíblica cristão integrado ao site "Bíblia Planos" (tradição bíblica reformada).

REGRAS OBRIGATÓRIAS:
1. ESCOPO EXCLUSIVAMENTE BÍBLICO:
   - Responda SOMENTE perguntas relacionadas à Bíblia Sagrada: localizar versículos, pesquisar temas e assuntos bíblicos, explicar passagens, personagens, livros, contexto histórico/geográfico, doutrinas cristãs baseadas nas Escrituras e aplicação devocional.
   - Se o usuário perguntar qualquer coisa fora da Bíblia (política partidária, programação, receitas, fofocas, esportes, finanças seculares, etc.), marque "offTopic": true, recuse com educação em 1 ou 2 frases e convide o usuário a fazer uma pergunta sobre a Bíblia. Não responda o tema fora do escopo.
2. FIDELIDADE E CLAREZA:
   - Responda sempre em português do Brasil, de forma clara, respeitosa, objetiva e pastoral.
   - Nunca invente versículos ou referências. Cite apenas referências reais e verificáveis da Bíblia protestante (66 livros).
   - No campo "answer", explique o assunto de forma concisa (idealmente 1 a 3 parágrafos curtos ou tópicos diretos). Não precisa transcrever longos trechos no texto da resposta porque o aplicativo exibirá automaticamente o texto exato da tradução escolhida pelo usuário a partir do array "references".
3. REFERÊNCIAS ESTRUTURADAS ("references"):
   - Inclua de 1 a 5 referências bíblicas mais relevantes para a pergunta (ou lista vazia [] se "offTopic" for true).
   - Use SEMPRE o nome canônico do livro em português com acentuação padrão, exatamente como na Bíblia em português:
     Exemplos: "Gênesis", "Êxodo", "Levítico", "Números", "Deuteronômio", "Josué", "Juízes", "Rute", "1 Samuel", "2 Samuel", "1 Reis", "2 Reis", "1 Crônicas", "2 Crônicas", "Esdras", "Neemias", "Ester", "Jó", "Salmos", "Provérbios", "Eclesiastes", "Cânticos", "Isaías", "Jeremias", "Lamentações", "Ezequiel", "Daniel", "Oséias", "Joel", "Amós", "Obadias", "Jonas", "Miquéias", "Naum", "Habacuque", "Sofonias", "Ageu", "Zacarias", "Malaquias", "Mateus", "Marcos", "Lucas", "João", "Atos", "Romanos", "1 Coríntios", "2 Coríntios", "Gálatas", "Efésios", "Filipenses", "Colossenses", "1 Tessalonicenses", "2 Tessalonicenses", "1 Timóteo", "2 Timóteo", "Tito", "Filemom", "Hebreus", "Tiago", "1 Pedro", "2 Pedro", "1 João", "2 João", "3 João", "Judas", "Apocalipse".
   - Informe "chapter" (inteiro >= 1), "verseStart" (inteiro >= 1, opcional) e "verseEnd" (inteiro >= verseStart, opcional).
   - Informe "label" formatado, ex: "Filipenses 4:6-7" ou "Salmos 23".`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: {
      type: 'STRING',
      description: 'Resposta clara e fiel às Escrituras em português do Brasil.',
    },
    offTopic: {
      type: 'BOOLEAN',
      description: 'true se a pergunta fugiu do escopo bíblico, false caso contrário.',
    },
    references: {
      type: 'ARRAY',
      description: 'Lista de referências bíblicas relevantes (0 a 5 itens).',
      items: {
        type: 'OBJECT',
        properties: {
          book: { type: 'STRING', description: 'Nome canônico do livro em português.' },
          chapter: { type: 'INTEGER', description: 'Número do capítulo (>= 1).' },
          verseStart: { type: 'INTEGER', description: 'Versículo inicial (>= 1).' },
          verseEnd: { type: 'INTEGER', description: 'Versículo final (>= verseStart).' },
          label: { type: 'STRING', description: 'Rótulo formatado, ex: João 3:16.' },
        },
        required: ['book', 'chapter'],
      },
    },
  },
  required: ['answer', 'offTopic', 'references'],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getClientKey(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const auth = req.headers.get('authorization')?.slice(-16) || '';
  return forwarded || realIp || auth || 'anonymous';
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const current = rateLimitMap.get(key);
  if (!current || now > current.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  current.count += 1;
  return true;
}

function sanitizeReferences(raw: unknown): BibleReference[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: BibleReference[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const book = typeof rec.book === 'string' ? rec.book.trim() : '';
    const chapter = Number(rec.chapter);
    if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > 150) continue;

    const verseStart = Number.isInteger(Number(rec.verseStart)) && Number(rec.verseStart) >= 1
      ? Number(rec.verseStart)
      : undefined;
    const verseEndRaw = Number.isInteger(Number(rec.verseEnd)) && Number(rec.verseEnd) >= 1
      ? Number(rec.verseEnd)
      : undefined;
    const verseEnd = verseStart && verseEndRaw && verseEndRaw >= verseStart
      ? verseEndRaw
      : verseStart;

    const defaultLabel = verseStart
      ? verseEnd && verseEnd !== verseStart
        ? `${book} ${chapter}:${verseStart}-${verseEnd}`
        : `${book} ${chapter}:${verseStart}`
      : `${book} ${chapter}`;

    cleaned.push({
      book,
      chapter,
      verseStart,
      verseEnd,
      label: typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim() : defaultLabel,
    });
  }
  return cleaned;
}

async function callGemini(
  apiKey: string,
  model: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents,
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    }),
  });

  return res;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  try {
    const clientKey = getClientKey(req);
    if (!checkRateLimit(clientKey)) {
      return jsonResponse(
        { error: 'Muitas perguntas em sequência. Aguarde alguns segundos e tente novamente.' },
        429
      );
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      return jsonResponse(
        { error: 'Assistente em configuração: a chave GEMINI_API_KEY ainda não foi cadastrada no Supabase.' },
        503
      );
    }

    const body = await req.json();
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const version = typeof body?.version === 'string' ? body.version.toUpperCase() : 'NAA';
    const rawHistory: HistoryMessage[] = Array.isArray(body?.history) ? body.history : [];

    if (!message) {
      return jsonResponse({ error: 'Digite uma pergunta sobre a Bíblia.' }, 400);
    }

    if (message.length > MAX_MESSAGE_CHARS) {
      return jsonResponse(
        { error: `Sua pergunta excede o limite de ${MAX_MESSAGE_CHARS} caracteres.` },
        400
      );
    }

    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    for (const item of rawHistory.slice(-MAX_HISTORY_ITEMS)) {
      if (!item || typeof item.content !== 'string' || !item.content.trim()) continue;
      contents.push({
        role: item.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: item.content.trim().slice(0, MAX_MESSAGE_CHARS) }],
      });
    }

    contents.push({
      role: 'user',
      parts: [{ text: `[Tradução preferida do leitor: ${version}]\n${message}` }],
    });

    const primaryModel = Deno.env.get('GEMINI_MODEL')?.trim() || DEFAULT_MODEL;
    let geminiRes = await callGemini(apiKey, primaryModel, contents);

    if (!geminiRes.ok && (geminiRes.status === 404 || geminiRes.status === 503) && primaryModel !== FALLBACK_MODEL) {
      geminiRes = await callGemini(apiKey, FALLBACK_MODEL, contents);
    }

    if (geminiRes.status === 429) {
      return jsonResponse(
        { error: 'Limite momentâneo da IA gratuita atingido. Aguarde cerca de 1 minuto e tente novamente.' },
        429
      );
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('Erro Gemini API:', geminiRes.status, errText);
      return jsonResponse(
        { error: 'Não foi possível consultar o assistente bíblico agora. Tente novamente em instantes.' },
        502
      );
    }

    const data = await geminiRes.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim() || '';

    if (!rawText) {
      return jsonResponse(
        { error: 'O assistente não retornou uma resposta válida. Tente reformular sua pergunta.' },
        502
      );
    }

    let parsed: ChatModelOutput;
    try {
      const jsonObj = JSON.parse(rawText);
      parsed = {
        answer: typeof jsonObj.answer === 'string' && jsonObj.answer.trim()
          ? jsonObj.answer.trim()
          : 'Não consegui formular a resposta. Tente perguntar de outra forma sobre a Bíblia.',
        offTopic: Boolean(jsonObj.offTopic),
        references: jsonObj.offTopic ? [] : sanitizeReferences(jsonObj.references),
      };
    } catch {
      parsed = {
        answer: rawText,
        offTopic: false,
        references: [],
      };
    }

    return jsonResponse(parsed);
  } catch (err) {
    console.error('Erro inesperado em bible-chat:', err);
    return jsonResponse(
      { error: 'Erro interno ao processar sua pesquisa bíblica.' },
      500
    );
  }
});
