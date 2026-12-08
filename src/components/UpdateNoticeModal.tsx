import React, { useState, useEffect } from 'react';
import { X, Sparkles, BookOpen, ShieldCheck, Info } from 'lucide-react';

const NOTICE_STORAGE_KEY = 'biblia_update_notice_v4_bible_ai_dismissed';

interface UpdateNoticeModalProps {
  onOpenBibleChat?: () => void;
}

export const UpdateNoticeModal: React.FC<UpdateNoticeModalProps> = ({ onOpenBibleChat }) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try { setIsOpen(!localStorage.getItem(NOTICE_STORAGE_KEY)); }
    catch { setIsOpen(true); }
  }, []);

  const handleClose = () => {
    try { localStorage.setItem(NOTICE_STORAGE_KEY, 'true'); } catch { /* Storage may be disabled. */ }
    setIsOpen(false);
  };

  const handleTryAssistant = () => {
    handleClose();
    onOpenBibleChat?.();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-backdrop-enter"
      onClick={handleClose}
    >
      <div
        className="bg-parchment-50 dark:bg-reformedNavy-900 rounded-3xl w-full max-w-lg shadow-2xl border border-reformedGold-300/70 dark:border-reformedGold-600/40 max-h-[90dvh] flex flex-col overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-reformedGold-200/60 dark:border-reformedNavy-800 flex justify-between items-center bg-white/70 dark:bg-reformedNavy-950/80">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-reformedGold-500 to-reformedGold-700 flex items-center justify-center text-white shadow-md shadow-reformedGold-500/20 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-reformedGold-700 dark:text-reformedGold-400 tracking-widest block font-sans">
                Novidade no Site
              </span>
              <h3 className="display-title text-base sm:text-lg font-bold text-slate-900 dark:text-reformedGold-100">
                Novo Assistente Bíblico com IA!
              </h3>
            </div>
          </div>

          <button
            onClick={handleClose}
            aria-label="Fechar aviso"
            className="w-9 h-9 rounded-xl hover:bg-slate-200/60 dark:hover:bg-reformedNavy-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors flex items-center justify-center active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <p>
            Agora você conta com um <strong>Assistente Bíblico gratuito</strong> no botão{' '}
            <strong>“Assistente Bíblico”</strong> (no canto inferior direito) ou em{' '}
            <strong>“Pesquisar IA”</strong> no topo da página.
          </p>

          <div className="space-y-2.5">
            <div className="flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-reformedGold-600 dark:text-reformedGold-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm">
                <strong>O que ele faz:</strong> ajuda a localizar versículos por tema ou assunto, explica passagens e personagens, mostra o <strong>texto fiel da sua tradução</strong> (NAA, NVI ou ACF) e permite <strong>abrir o capítulo direto no leitor</strong>.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-reformedGold-600 dark:text-reformedGold-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm">
                <strong>Somente sobre a Bíblia:</strong> o assistente é programado exclusivamente para pesquisas e estudos das Escrituras Sagradas e não responde perguntas de outros assuntos.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-reformedGold-50 dark:bg-reformedNavy-950 border border-reformedGold-300/60 dark:border-reformedGold-600/30 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-reformedGold-800 dark:text-reformedGold-300 uppercase tracking-wider text-[11px]">
              <Info className="w-3.5 h-3.5" />
              <span>Limites e Boas Práticas de Uso</span>
            </div>
            <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
              <li>Ferramenta <strong>100% gratuita</strong>, com limite de até <strong>12 perguntas por minuto</strong> (máximo de 1.000 caracteres por pergunta).</li>
              <li>Por utilizar IA em plano gratuito, em horários de pico pode ocorrer breve indisponibilidade — basta aguardar alguns instantes e tentar novamente.</li>
              <li>Use como apoio ao estudo e confira sempre cada passagem diretamente nas Escrituras (<em>Atos 17:11</em>).</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-reformedGold-200/60 dark:border-reformedNavy-800 bg-white/90 dark:bg-reformedNavy-950/90 flex flex-col sm:flex-row gap-2.5">
          {onOpenBibleChat && (
            <button
              onClick={handleTryAssistant}
              className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-reformedGold-600 to-reformedGold-700 hover:from-reformedGold-500 hover:to-reformedGold-600 text-white font-bold text-xs sm:text-sm uppercase tracking-wider shadow-md shadow-reformedGold-600/25 transition-all active:scale-95 flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>Testar Assistente</span>
            </button>
          )}
          <button
            onClick={handleClose}
            className={`${onOpenBibleChat ? 'sm:flex-1' : 'w-full'} py-3 px-4 rounded-2xl border border-reformedGold-300/80 dark:border-reformedNavy-700 bg-white dark:bg-reformedNavy-900 hover:bg-reformedGold-50 dark:hover:bg-reformedNavy-800 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm uppercase tracking-wider transition-all active:scale-95`}
          >
            Entendi • Continuar
          </button>
        </div>
      </div>
    </div>
  );
};
