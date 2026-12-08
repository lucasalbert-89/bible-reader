import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { getChapterData } from './bibleService';
import { BIBLE_BOOKS } from '../data/bibleStructure';
import { BibleVersionId } from '../types';

export interface BibleReference {
  book: string;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
  label: string;
}

export interface ResolvedBibleReference extends BibleReference {
  canonicalBook: string;
  quoteText?: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  references?: ResolvedBibleReference[];
  offTopic?: boolean;
  version?: BibleVersionId;
}

interface BibleChatEdgeResponse {
  answer?: string;
  references?: BibleReference[];
  offTopic?: boolean;
  error?: string;
}

function normalizeBookName(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOOK_ALIAS_MAP: Record<string, string> = {
  'canticos': 'Cânticos',
  'cantares': 'Cânticos',
  'cantares de salomao': 'Cânticos',
  'cantico dos canticos': 'Cânticos',
  'lamentacoes': 'Lamentações',
  'lamentacoes de jeremias': 'Lamentações',
  'salmo': 'Salmos',
  'salmos': 'Salmos',
  'proverbio': 'Provérbios',
  'proverbios': 'Provérbios',
  'atos dos apostolos': 'Atos',
  'i samuel': '1 Samuel',
  'ii samuel': '2 Samuel',
  'i reis': '1 Reis',
  'ii reis': '2 Reis',
  'i cronicas': '1 Crônicas',
  'ii cronicas': '2 Crônicas',
  'i corintios': '1 Coríntios',
  'ii corintios': '2 Coríntios',
  'i tessalonicenses': '1 Tessalonicenses',
  'ii tessalonicenses': '2 Tessalonicenses',
  'i timoteo': '1 Timóteo',
  'ii timoteo': '2 Timóteo',
  'i pedro': '1 Pedro',
  'ii pedro': '2 Pedro',
  'i joao': '1 João',
  'ii joao': '2 João',
  'iii joao': '3 João',
  'filemon': 'Filemom',
};

function findCanonicalBookName(rawBook: string): string | null {
  const norm = normalizeBookName(rawBook);
  if (!norm) return null;

  const direct = BIBLE_BOOKS.find((b) => normalizeBookName(b.name) === norm);
  if (direct) return direct.name;

  if (BOOK_ALIAS_MAP[norm]) {
    return BOOK_ALIAS_MAP[norm];
  }

  return null;
}

export async function resolveReferencesWithQuotes(
  version: BibleVersionId,
  references: BibleReference[]
): Promise<ResolvedBibleReference[]> {
  const resolved: ResolvedBibleReference[] = [];

  for (const ref of references) {
    const canonicalBook = findCanonicalBookName(ref.book);
    if (!canonicalBook) continue;

    try {
      const chData = await getChapterData(version, canonicalBook, ref.chapter);
      if (ref.chapter > chData.totalChapters) continue;

      let quoteText: string | undefined;
      if (ref.verseStart && ref.verseStart >= 1 && ref.verseStart <= chData.verses.length) {
        const startIdx = ref.verseStart - 1;
        const maxEnd = Math.min(
          chData.verses.length,
          ref.verseEnd && ref.verseEnd >= ref.verseStart ? ref.verseEnd : ref.verseStart
        );
        // Exibe no máximo 4 versículos completos no card para manter a leitura limpa
        const clampedEnd = Math.min(maxEnd, ref.verseStart + 3);
        const slice = chData.verses.slice(startIdx, clampedEnd);
        if (slice.length > 0) {
          quoteText = slice
            .map((text, idx) => `${ref.verseStart! + idx}. ${text.trim()}`)
            .join(' ');
          if (maxEnd > clampedEnd) {
            quoteText += ' (...)';
          }
        }
      } else if (chData.verses.length > 0) {
        // Quando a referência é o capítulo inteiro, mostra os 2 primeiros versículos como prévia
        const preview = chData.verses.slice(0, 2);
        quoteText = preview.map((text, idx) => `${idx + 1}. ${text.trim()}`).join(' ');
        if (chData.verses.length > 2) {
          quoteText += ' (...)';
        }
      }

      resolved.push({
        ...ref,
        book: canonicalBook,
        canonicalBook,
        chapter: chData.chapter,
        quoteText,
      });
    } catch {
      // Ignora referência se o JSON não puder ser lido
    }
  }

  return resolved;
}

export async function askBibleAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  version: BibleVersionId;
}): Promise<{
  answer: string;
  references: ResolvedBibleReference[];
  offTopic: boolean;
}> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase não configurado neste ambiente. Configure as variáveis de ambiente para usar o Assistente Bíblico.');
  }

  const { data, error } = await supabase.functions.invoke<BibleChatEdgeResponse>('bible-chat', {
    body: {
      message: params.message,
      history: params.history.slice(-6),
      version: params.version,
    },
  });

  if (error) {
    // Tenta extrair mensagem de erro JSON retornada pela Edge Function
    let friendly = 'Não foi possível conectar ao Assistente Bíblico agora. Verifique se a função foi publicada no Supabase.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        const errBody = await ctx.json();
        if (typeof errBody?.error === 'string' && errBody.error.trim()) {
          friendly = errBody.error.trim();
        }
      }
    } catch {
      // mantém fallback
    }
    throw new Error(friendly);
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  const answer = data?.answer?.trim() || 'Não foi possível gerar uma resposta. Tente reformular sua pergunta bíblica.';
  const offTopic = Boolean(data?.offTopic);
  const rawRefs = Array.isArray(data?.references) ? data.references : [];

  const references = offTopic
    ? []
    : await resolveReferencesWithQuotes(params.version, rawRefs);

  return { answer, references, offTopic };
}
