import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FileDown, Loader2, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { sowChatApi } from '../api/services';
import type { SowChatEvent } from '../types/api';

/** Primer mensaje: el mismo pedido corto que los comerciales ya le hacían al agente. */
export function sowChatMessage(numero: string): string {
  return `Genera el SOW para ${numero}`;
}

/** Cómo se le cuenta al comercial qué está haciendo el agente con cada herramienta de SmartBid. */
const TOOL_LABEL: Record<string, string> = {
  buscar_cotizaciones: 'Buscando cotizaciones',
  obtener_cotizacion: 'Leyendo la cotización',
  obtener_plantilla_sow: 'Revisando la plantilla del SOW',
  generar_sow: 'Generando el Word',
};

type ChatItem =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'agent'; id: string; text: string }
  | { kind: 'tool'; id: string; tool: string; status: string }
  | { kind: 'error'; id: string; text: string };

/**
 * El enlace del Word que devuelve generar_sow se muestra como botón: es lo que el comercial vino
 * a buscar. El resto de los enlaces abre en otra pestaña para no perder el chat.
 */
const markdown: Components = {
  a: ({ href, children }) =>
    href?.includes('/sow/descargar/') ? (
      <a className="sow-chat-download" href={href} target="_blank" rel="noopener noreferrer">
        <FileDown size={16} /> Descargar Word
      </a>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ),
};

interface SowChatModalProps {
  quotationNumber: string;
  clientName?: string;
  onClose: () => void;
}

/**
 * Chat del SOW dentro de SmartBid. Conversa con el agente de SOW de la plataforma de Claude a
 * través del API de SmartBid, que es quien guarda la key: el navegador nunca habla con Claude.
 * Cada apertura es una conversación nueva; al cerrar, se corta lo que esté en curso.
 */
export function SowChatModal({ quotationNumber, clientName, onClose }: SowChatModalProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [conversation, setConversation] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const apply = useCallback((e: SowChatEvent) => {
    setItems((prev) => {
      const id = e.id ?? crypto.randomUUID();
      switch (e.tipo) {
        case 'parcial': {
          const i = prev.findIndex((x) => x.kind === 'agent' && x.id === id);
          if (i < 0) return [...prev, { kind: 'agent', id, text: e.texto ?? '' }];
          const next = [...prev];
          const item = next[i] as Extract<ChatItem, { kind: 'agent' }>;
          next[i] = { ...item, text: item.text + (e.texto ?? '') };
          return next;
        }
        case 'mensaje': {
          // El texto definitivo reemplaza la vista previa, que puede haber quedado incompleta.
          const i = prev.findIndex((x) => x.kind === 'agent' && x.id === id);
          const item: ChatItem = { kind: 'agent', id, text: e.texto ?? '' };
          if (i < 0) return [...prev, item];
          const next = [...prev];
          next[i] = item;
          return next;
        }
        case 'herramienta': {
          const i = prev.findIndex((x) => x.kind === 'tool' && x.id === id);
          const item: ChatItem = { kind: 'tool', id, tool: e.herramienta ?? '', status: e.texto ?? 'usando' };
          if (i < 0) return [...prev, item];
          const next = [...prev];
          next[i] = item;
          return next;
        }
        case 'error':
          return [...prev, { kind: 'error', id, text: e.texto ?? 'Ocurrió un error.' }];
        default:
          return prev;
      }
    });
  }, []);

  const send = useCallback(
    async (session: string, text: string) => {
      setItems((prev) => [...prev, { kind: 'user', id: crypto.randomUUID(), text }]);
      setBusy(true);
      const abort = new AbortController();
      abortRef.current = abort;
      try {
        await sowChatApi.send(session, text, apply, abort.signal);
      } catch (err) {
        if (!abort.signal.aborted) {
          apply({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo enviar el mensaje.' });
        }
      } finally {
        if (abortRef.current === abort) {
          abortRef.current = null;
          setBusy(false);
        }
      }
    },
    [apply],
  );

  // Conversación nueva al abrir (y con "Nueva conversación"): sesión y pedido inicial del SOW.
  useEffect(() => {
    let cancelled = false;
    setItems([]);
    setSessionId(null);
    setBusy(true);
    sowChatApi
      .start(quotationNumber)
      .then(({ sesionId }) => {
        if (cancelled) return;
        setSessionId(sesionId);
        void send(sesionId, sowChatMessage(quotationNumber));
      })
      .catch((err) => {
        if (cancelled) return;
        setBusy(false);
        apply({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo abrir el chat.' });
      });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [quotationNumber, conversation, send, apply]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [items]);

  function submit() {
    const text = draft.trim();
    if (!text || busy || !sessionId) return;
    setDraft('');
    void send(sessionId, text);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="sow-chat" onClick={(e) => e.stopPropagation()}>
        <header className="sow-chat-head">
          <div className="sow-chat-title">
            <Sparkles size={17} />
            <div>
              Generador de SOW
              <small>
                {quotationNumber}
                {clientName ? ` · ${clientName}` : ''}
              </small>
            </div>
          </div>
          <div className="sow-chat-actions">
            <button
              className="sow-chat-btn"
              title="Empezar de nuevo con esta cotización"
              disabled={busy && !sessionId}
              onClick={() => {
                abortRef.current?.abort();
                setConversation((c) => c + 1);
              }}
            >
              <RefreshCw size={15} /> Nueva conversación
            </button>
            <button className="sow-chat-btn icon-only" title="Cerrar" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="sow-chat-log">
          {items.map((item) => {
            switch (item.kind) {
              case 'user':
                return (
                  <div key={item.id} className="sow-msg sow-msg-user">
                    {item.text}
                  </div>
                );
              case 'agent':
                return (
                  <div key={item.id} className="sow-msg sow-msg-agent">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>
                      {item.text}
                    </ReactMarkdown>
                  </div>
                );
              case 'tool':
                return (
                  <div key={item.id} className={`sow-tool sow-tool-${item.status}`}>
                    {item.status === 'usando' ? (
                      <Loader2 size={14} className="spin" />
                    ) : item.status === 'listo' ? (
                      <Check size={14} />
                    ) : (
                      <X size={14} />
                    )}
                    {TOOL_LABEL[item.tool] ?? item.tool}
                    {item.status === 'usando' ? '…' : item.status === 'error' ? ' (falló)' : ''}
                  </div>
                );
              case 'error':
                return (
                  <div key={item.id} className="sow-msg sow-msg-error">
                    {item.text}
                  </div>
                );
            }
          })}
          {busy && (
            <div className="sow-typing">
              <Loader2 size={14} className="spin" /> {sessionId ? 'Trabajando…' : 'Abriendo el chat…'}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <footer className="sow-chat-input">
          <textarea
            value={draft}
            placeholder={busy ? 'Esperá a que termine…' : 'Pedí un ajuste, por ejemplo: «enfocá el alcance en replicación»'}
            rows={2}
            disabled={!sessionId}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button className="btn-primary" title="Enviar" disabled={busy || !sessionId || !draft.trim()} onClick={submit}>
            <Send size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
