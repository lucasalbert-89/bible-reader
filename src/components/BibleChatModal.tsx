import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { BibleVersionId } from '../types';
import { BIBLE_VERSIONS } from '../services/bibleService';
import { askBibleAssistant, ChatTurn } from '../services/bibleChatService';

interface BibleChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenReader: (bookName: string, chapter: number) => void;
}

const SUGGESTIONS = [
  'Versículos sobre ansiedade e paz em Deus',
  'Onde a Bíblia fala sobre a armadura de Deus?',
  'Quem foi Melquisedeque nas Escrituras?',
  'O que a Bíblia ensina sobre perdão?',
];

export const BibleChatModal: React.FC<BibleChatModalProps> = ({
  isOpen,
  onClose,
  onOpenReader,
}) => {
  const [version, setVersion] = useState<BibleVersionId>(() => {
    const saved = localStorage.getItem('biblia_version') as BibleVersionId | null;
    return saved && ['naa', 'nvi', 'acf'].includes(saved) ? saved : 'naa';
  });

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      const saved = localStorage.getItem('biblia_version') as BibleVersionId | null;
      if (saved && ['naa', 'nvi', 'acf'].includes(saved)) {
        setVersion(saved);
      }
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleVersionChange = (next: BibleVersionId) => {
    setVersion(next);
    localStorage.setItem('biblia_version', next);
  };

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt ?? input).trim();
    if (!text || isLoading) return;

    setErrorMsg(null);
    setInput('');

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = [...messages, userTurn];
    setMessages(nextMessages);
    setIsLoading(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const result = await askBibleAssistant({
        message: text,
        history: historyPayload,
        version,
      });

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.answer,
        references: result.references,
        offTopic: result.offTopic,
        version,
      };

      setMessages((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erro ao consultar o Assistente Bíblico.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenReference = (bookName: string, chapter: number) => {
    localStorage.setItem('biblia_version', version);
    onClose();
    onOpenReader(bookName, chapter);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl h-[92vh] sm:h-[82vh] max-h-[760px] flex flex-col rounded-t-3xl sm:rounded-3xl bg-parchment-50 dark:bg-reformedNavy-950 border border-reformedGold-300/60 dark:border-reformedGold-600/30 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-white/90 dark:bg-reformedNavy-900/95 border-b border-reformedGold-200/70 dark:border-reformedGold-600/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-reformedGold-500 to-reformedGold-700 text-white flex items-center justify-center shadow-md shadow-reformedGold-500/20 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="display-title font-bold text-sm sm:text-base text-slate-900 dark:text-reformedGold-100 truncate">
                Assistente Bíblico
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Pesquisa de versículos e assuntos exclusivos das Escrituras
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Version selector */}
            <div className="flex items-center rounded-xl bg-slate-100 dark:bg-reformedNavy-950 p-0.5 border border-slate-200 dark:border-reformedNavy-800">
              {BIBLE_VERSIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleVersionChange(v.id)}
                  title={v.fullName}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition-all ${
                    version === v.id
                      ? 'bg-reformedGold-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {v.name}
                </button>
              ))}
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                title="Limpar conversa"
                aria-label="Limpar conversa"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-reformedNavy-800 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar assistente"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-reformedNavy-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-reformedGold-100 dark:bg-reformedNavy-900 border border-reformedGold-300/60 dark:border-reformedGold-600/30 flex items-center justify-center text-reformedGold-700 dark:text-reformedGold-400">
                <BookOpen className="w-7 h-7" />
              </div>

              <div className="max-w-md space-y-1.5">
                <h3 className="font-serif font-bold text-lg text-slate-900 dark:text-reformedGold-100">
                  Pesquise nas Escrituras
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Pergunte sobre temas bíblicos, peça para localizar versículos ou tirar dúvidas sobre passagens. As citações são exibidas fielmente na tradução <strong>{version.toUpperCase()}</strong>.
                </p>
              </div>

              <div className="w-full max-w-lg grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTIONS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-reformedNavy-900 border border-reformedGold-200/80 dark:border-reformedNavy-800 hover:border-reformedGold-500 dark:hover:border-reformedGold-500/60 text-xs text-slate-700 dark:text-slate-200 transition-all shadow-sm active:scale-[0.99]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${
                  turn.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    turn.role === 'user'
                      ? 'bg-gradient-to-br from-reformedGold-600 to-reformedGold-700 text-white rounded-br-md'
                      : 'bg-white dark:bg-reformedNavy-900 text-slate-800 dark:text-slate-100 border border-reformedGold-200/70 dark:border-reformedNavy-800 rounded-bl-md'
                  }`}
                >
                  <p className="whitespace-pre-line">{turn.content}</p>

                  {/* Resolved Bible References with exact local translation text */}
                  {turn.references && turn.references.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-reformedGold-200/60 dark:border-reformedNavy-800 space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-reformedGold-700 dark:text-reformedGold-400 block">
                        Referências ({(turn.version || version).toUpperCase()})
                      </span>

                      {turn.references.map((ref, idx) => (
                        <div
                          key={`${ref.canonicalBook}-${ref.chapter}-${idx}`}
                          className="rounded-xl bg-parchment-50 dark:bg-reformedNavy-950/80 border border-reformedGold-200/70 dark:border-reformedGold-600/20 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-reformedGold-800 dark:text-reformedGold-300">
                              {ref.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenReference(ref.canonicalBook, ref.chapter)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-reformedGold-100 dark:bg-reformedNavy-800 hover:bg-reformedGold-200 dark:hover:bg-reformedGold-600/30 text-[11px] font-bold text-reformedGold-800 dark:text-reformedGold-200 transition-colors"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Abrir capítulo</span>
                              <ExternalLink className="w-3 h-3 opacity-70" />
                            </button>
                          </div>

                          {ref.quoteText && (
                            <p className="text-xs font-serif italic text-slate-700 dark:text-slate-300 leading-relaxed">
                              "{ref.quoteText}"
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white dark:bg-reformedNavy-900 border border-reformedGold-200/70 dark:border-reformedNavy-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 shadow-sm">
                <Loader2 className="w-4 h-4 animate-spin text-reformedGold-600 dark:text-reformedGold-400" />
                <span>Pesquisando nas Escrituras...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 bg-white/95 dark:bg-reformedNavy-900/95 border-t border-reformedGold-200/70 dark:border-reformedGold-600/20"
        >
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              disabled={isLoading}
              placeholder="Pergunte sobre versículos, temas ou passagens bíblicas..."
              className="flex-1 h-11 px-3.5 rounded-xl bg-parchment-50 dark:bg-reformedNavy-950 border border-reformedGold-300/70 dark:border-reformedNavy-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-reformedGold-500/50 focus:border-reformedGold-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Enviar pergunta"
              className="h-11 px-4 rounded-xl bg-gradient-to-r from-reformedGold-600 to-reformedGold-700 hover:from-reformedGold-500 hover:to-reformedGold-600 text-white font-bold text-sm flex items-center gap-1.5 shadow-md shadow-reformedGold-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Perguntar</span>
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-center text-slate-400 dark:text-slate-500">
            Respostas guiadas por IA (Gemini Flash) restritas à Bíblia • Textos citados diretamente da tradução {version.toUpperCase()}
          </p>
        </form>
      </div>
    </div>
  );
};
