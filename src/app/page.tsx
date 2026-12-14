"use client";

// REDESIGNED
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { sanitizeUrl } from "@/lib/sanitize";
import {
  ArrowDown,
  BookOpen,
  Loader2,
  Menu,
  Send,
  Sparkles,
  Square,
} from "lucide-react";
import { Sidebar } from "@/components/chat/Sidebar";
import ReactMarkdown from "react-markdown";
import { useToast } from "@/hooks/use-toast";
import { useChat } from "@/hooks/use-chat";

type Language = "uk" | "en";
const translations = {
  uk: {
    openMenu: "Відкрити меню",
    appTitle: "Бібліотечний чат ХДАК",
    suggestions: "Запропоновані запитання",
    you: "Ви",
    assistant: "Бібліотека ХДАК",
    composing: "Асистент готує відповідь",
    latest: "До останнього повідомлення",
    history: "Історія",
    resources: "Ресурси",
    newChat: "Новий чат",
    ask: "Чим можу допомогти?",
    send: "Надіслати повідомлення",
    stop: "Зупинити генерацію",
    retry: "Спробувати ще раз",
    remaining: "залишилось",
    maxLength: "максимум",
    subtitle:
      "Поставте запитання про каталог, ресурси або бібліотечні сервіси.",
    hint: "Enter — надіслати · Shift+Enter — новий рядок",
    placeholder: "Напишіть запитання...",
    noConversations: "Поки що немає розмов",
    examples: [
      "Як знайти книги з режисури?",
      "Де перевірити наукові статті?",
      "Підбери джерела для курсової",
      "Що є в електронному каталозі?",
      "Який графік роботи бібліотеки?",
      "Як зв’язатися з бібліотекою?",
    ],
  },
  en: {
    openMenu: "Open menu",
    appTitle: "KhSAC library chat",
    suggestions: "Suggested questions",
    you: "You",
    assistant: "KhSAC Library",
    composing: "Assistant is preparing a reply",
    latest: "Jump to latest message",
    history: "History",
    resources: "Resources",
    newChat: "New chat",
    ask: "How can I help?",
    send: "Send message",
    stop: "Stop generating",
    retry: "Try again",
    remaining: "remaining",
    maxLength: "max",
    subtitle: "Ask about the catalog, research resources, or library services.",
    hint: "Enter — send · Shift+Enter — new line",
    placeholder: "Type your message...",
    noConversations: "No conversations yet",
    examples: [
      "How can I find directing books?",
      "Where can I search research papers?",
      "Suggest sources for coursework",
      "What is in the e-catalog?",
      "What are the library’s opening hours?",
      "How can I contact the library?",
    ],
  },
} as const;

type BubbleLabels = { you: string; assistant: string; composing: string };
type ChatBubbleMessage = {
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
};

const MessageBubble = React.memo(function MessageBubble({
  message,
  pending = false,
  labels,
  time,
}: {
  message?: ChatBubbleMessage;
  pending?: boolean;
  labels: BubbleLabels;
  time?: string;
}) {
  const isUser = message?.role === "USER";
  const fromUser = isUser ? "user" : "assistant";
  if (!pending && !message?.content.trim()) return null;

  return (
    <article
      className={`chat-message-row chat-message-row--${fromUser}`}
      aria-label={isUser ? labels.you : labels.assistant}
      data-testid={`chat-message-${fromUser}`}
      data-state={pending ? "pending" : "message"}
    >
      {!isUser && (
        <span className="chat-message-avatar" aria-hidden="true">
          <BookOpen size={15} strokeWidth={1.7} />
        </span>
      )}
      <div className="chat-message-bubble">
        <div className="chat-message-meta">
          <span>{isUser ? labels.you : labels.assistant}</span>
          {pending ? (
            <span className="chat-message-dots" role="status">
              <span className="sr-only">{labels.composing}</span>
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <i aria-hidden="true" />
            </span>
          ) : message && time ? (
            <time dateTime={message.createdAt}>{time}</time>
          ) : null}
        </div>
        {message?.content && (
          <div className="chat-message-body">
            {isUser ? (
              <p className="chat-message-plain">{message.content}</p>
            ) : (
              <ReactMarkdown
                components={{
                  a: ({ children, href }) => {
                    const safeHref = href ? sanitizeUrl(href) : "";
                    if (!safeHref) return <>{children}</>;
                    return (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {children}
                      </a>
                    );
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            )}
          </div>
        )}
      </div>
    </article>
  );
});

export default function ChatPage() {
  const { toast } = useToast();
  const [language, setLanguage] = useState<Language>("uk");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollPanelRef = useRef<HTMLElement>(null);
  const followLatestRef = useRef(true);
  const latestUserRef = useRef<string | null>(null);
  const [showLatest, setShowLatest] = useState(false);

  const {
    messages,
    inputValue,
    error,
    retryLastMessage,
    setInputValue,
    isTyping,
    isLoadingConversation,
    isLoadingConversations,
    conversations,
    currentConversation,
    hasMoreConversations,
    handleSend,
    handleFaqSend,
    handleStop,
    loadConversation,
    createNewConversation,
    loadMoreConversations,
    formatTime,
    deleteConversation,
    renameConversation,
    newConversationId,
  } = useChat(toast);

  const t = translations[language];
  const isEmptyState = messages.length === 0;
  const canRetry = messages.some(message => message.status === "error");
  const lastMessage = messages[messages.length - 1];
  const followUpSuggestions = useMemo(() => {
    if (
      isTyping ||
      !lastMessage?.content.trim() ||
      lastMessage.role !== "ASSISTANT" ||
      lastMessage.status === "error"
    )
      return [];
    const text = lastMessage.content.toLowerCase();
    if (/графік|розклад|годин|hours|schedule|open/i.test(text)) {
      return language === "uk"
        ? ["Як записатися до бібліотеки?", "Які контакти бібліотеки?"]
        : ["How to register at the library?", "What are the library contacts?"];
    }
    if (/книг|каталог|автор|book|catalog|author/i.test(text)) {
      return language === "uk"
        ? ["Як знайти книгу в каталозі?", "Які електронні ресурси доступні?"]
        : [
            "How to find a book in the catalog?",
            "What electronic resources are available?",
          ];
    }
    return language === "uk"
      ? ["Як знайти книгу в каталозі?", "Який графік роботи бібліотеки?"]
      : ["How to find a book in the catalog?", "What are the library hours?"];
  }, [isTyping, language, lastMessage]);

  const latestUserId = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index--) {
      if (messages[index].role === "USER") return messages[index].id;
    }
    return null;
  }, [messages]);

  const pinToLatest = () => {
    followLatestRef.current = true;
    setShowLatest(false);
    const panel = scrollPanelRef.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  };

  useLayoutEffect(() => {
    if (latestUserId !== latestUserRef.current || isLoadingConversation) {
      latestUserRef.current = latestUserId;
      followLatestRef.current = true;
    }
    const panel = scrollPanelRef.current;
    if (panel && followLatestRef.current) panel.scrollTop = panel.scrollHeight;
  }, [messages, isTyping, language, latestUserId, isLoadingConversation]);

  const handlePanelScroll = (event: React.UIEvent<HTMLElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
    const nearBottom =
      scrollHeight - Math.max(0, scrollTop) - clientHeight <= 56;
    followLatestRef.current = nearBottom;
    setShowLatest(!nearBottom);
  };

  const adjustTextarea = () => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = "auto";
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 100)}px`;
  };

  useEffect(() => {
    const link = document.createElement("link");
    link.href =
      "https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600&display=swap";
    link.rel = "stylesheet";
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, []);

  useEffect(() => {
    adjustTextarea();
  }, [inputValue]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setIsMobile(media.matches);
      setSidebarOpen(!media.matches);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedLanguage = window.localStorage.getItem("hdak-language");
        if (savedLanguage === "en") setLanguage("en");
        if (savedLanguage !== "uk" && savedLanguage !== "en") {
          window.localStorage.setItem("hdak-language", "uk");
        }
      } catch {
        // Keep the default language when browser storage is unavailable.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!isMobile || !sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMobile, sidebarOpen]);

  const containerStyle = useMemo(
    () =>
      ({
        backgroundColor: "var(--background)",
        color: "var(--foreground)",
        fontFamily: "'Source Sans 3', sans-serif",
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='f'%3E%3CfeTurbulence baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23f)' opacity='0.035'/%3E%3C/svg%3E\")",
      }) as React.CSSProperties,
    []
  );

  return (
    <div className="min-h-[100dvh] overflow-x-hidden" style={containerStyle}>
      <style>{` 
        @keyframes breathe {
          0%,100% { box-shadow: 0 0 32px rgba(200,168,75,0.22); }
          50% { box-shadow: 0 0 64px rgba(200,168,75,0.38); }
        }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: .01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
          }
        }

/* Chat transcript: typography and animation are independent of streaming chunks. */
.chat-thread {
  display: grid;
  gap: 16px;
  min-width: 0;
}
.chat-transcript {
  overflow-anchor: none;
  scrollbar-gutter: stable;
}
.chat-message-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  animation: chat-bubble-in 180ms cubic-bezier(0.2, 0.65, 0.3, 1) both;
}
.chat-message-row--user {
  justify-content: flex-end;
}
.chat-message-avatar {
  display: grid;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  margin-top: 4px;
  place-items: center;
  border: 1px solid #e2d4bf;
  border-radius: 9px;
  background: #f4ebde;
  color: #67492f;
}
.chat-message-bubble {
  min-width: 0;
  max-width: min(88%, 42rem);
  min-height: 53px;
  padding: 9px 13px 11px;
  border: 1px solid #dfd2bf;
  border-radius: 17px;
  border-start-start-radius: 6px;
  background: #fffcf7;
  color: #30241b;
  box-shadow: 0 2px 8px #67492f10;
}
.chat-message-row--user .chat-message-bubble {
  max-width: min(86%, 37rem);
  border-color: #684431;
  border-start-start-radius: 17px;
  border-start-end-radius: 6px;
  background: linear-gradient(145deg, #76523d, #603f30);
  color: #fffaf4;
  box-shadow: 0 2px 8px #603f3029;
}
.chat-message-meta {
  display: flex;
  min-height: 18px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 3px;
  color: #705746;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
}
.chat-message-meta time {
  flex: none;
  font-variant-numeric: tabular-nums;
  font-weight: 400;
}
.chat-message-row--user .chat-message-meta {
  color: #f5e7d9;
}
.chat-message-body {
  min-width: 0;
  font-size: 16px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  word-break: normal;
}
.chat-message-body > * + * {
  margin-block-start: 0.62em;
}
.chat-message-body ul,
.chat-message-body ol {
  padding-inline-start: 1.22em;
}
.chat-message-body ul {
  list-style: disc;
}
.chat-message-body ol {
  list-style: decimal;
}
.chat-message-body li + li {
  margin-block-start: 0.35em;
}
.chat-message-body a {
  color: #704626;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}
.chat-message-body a:focus-visible {
  outline: 2px solid #8b5e3c;
  outline-offset: 2px;
  border-radius: 3px;
}
.chat-message-plain {
  white-space: pre-wrap;
}
.chat-message-body pre {
  max-width: 100%;
  overflow-x: auto;
  padding: 0.65em 0.8em;
  border-radius: 8px;
  background: #f5ede2;
  white-space: pre;
}
.chat-message-body blockquote {
  padding-inline-start: 0.75em;
  border-inline-start: 2px solid #c4a588;
}
.chat-message-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.chat-message-dots i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #8b5e3c;
  animation: chat-dot 900ms ease-in-out infinite;
}
.chat-message-dots i:nth-of-type(2) {
  animation-delay: 110ms;
}
.chat-message-dots i:nth-of-type(3) {
  animation-delay: 220ms;
}
.chat-jump-latest {
  position: absolute;
  z-index: 5;
  right: 10px;
  bottom: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding-inline: 13px;
  border: 1px solid #d9c9b7;
  border-radius: 999px;
  background: #fffcf7;
  color: #604330;
  box-shadow: 0 2px 10px #60433020;
  font-size: 13px;
  font-weight: 600;
}
.chat-jump-latest:focus-visible {
  outline: 2px solid #8b5e3c;
  outline-offset: 2px;
}
@keyframes chat-bubble-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes chat-dot {
  0%,
  100% {
    opacity: 0.45;
  }
  50% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chat-message-row,
  .chat-message-dots i {
    animation: none !important;
  }
}

      `}</style>

      <div className="flex min-h-[100dvh] min-w-0">
        <Sidebar
          isOpen={sidebarOpen}
          setIsOpen={setSidebarOpen}
          isMobile={isMobile}
          sidebarRef={sidebarRef}
          conversations={conversations}
          currentConversation={currentConversation}
          newConversationId={newConversationId}
          loadConversation={id => void loadConversation(id)}
          deleteConversation={deleteConversation}
          renameConversation={renameConversation}
          createNewConversation={createNewConversation}
          hasMore={hasMoreConversations}
          loadMore={() => void loadMoreConversations()}
          isLoadingConversations={isLoadingConversations}
          language={language}
          onLanguageChange={nextLanguage => {
            setLanguage(nextLanguage);
            if (isMobile) setSidebarOpen(false);
            try {
              window.localStorage.setItem("hdak-language", nextLanguage);
            } catch {
              // Language changes still work for the current session.
            }
          }}
        />
        <button
          className="fixed left-3 top-3 z-30 flex size-11 items-center justify-center rounded-lg border border-[#d9c9b0] bg-white text-[#3b2a1f] shadow-sm md:hidden"
          onClick={() => setSidebarOpen(true)}
          aria-label={t.openMenu}
          aria-expanded={sidebarOpen}
          aria-controls="library-sidebar"
        >
          <Menu size={20} />
        </button>
        <main className="mx-auto flex h-[100dvh] min-h-0 min-w-0 w-full max-w-[860px] flex-1 flex-col px-3 pt-[env(safe-area-inset-top)] sm:px-6">
          <h1 className="sr-only">{t.appTitle}</h1>
          <div className="relative flex min-h-0 flex-1 flex-col">
            <section
              ref={scrollPanelRef}
              onScroll={handlePanelScroll}
              data-testid="chat-transcript"
              className={`chat-transcript min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-4 sm:px-0 sm:py-6 ${isEmptyState ? "pt-4" : "pt-14"}`}
            >
              {isLoadingConversation ? (
                <div className="flex h-full items-center justify-center text-[#7a6350]">
                  <Loader2 className="animate-spin" />
                </div>
              ) : isEmptyState ? (
                <div className="flex min-h-full flex-col items-center justify-start pt-8 text-center sm:justify-center sm:pt-0">
                  <div
                    className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#fffaf2] text-3xl"
                    style={{ animation: "breathe 2.6s ease-in-out infinite" }}
                  >
                    <BookOpen size={30} strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <h2
                    className="text-[26px] font-semibold text-[#3b2a1f]"
                    style={{ fontFamily: "'Lora', serif" }}
                  >
                    {t.ask}
                  </h2>
                  <p className="mt-2 max-w-[520px] text-sm text-[#7a6350]">
                    {t.subtitle}
                  </p>
                  <div className="my-4 flex items-center gap-3 text-[#8b5e3c]/70">
                    <div className="h-px w-14 bg-[#8b5e3c]/25" />
                    <Sparkles size={15} aria-hidden="true" />
                    <div className="h-px w-14 bg-[#8b5e3c]/25" />
                  </div>
                  <div className="grid max-w-[620px] grid-cols-1 gap-2 sm:grid-cols-2">
                    {t.examples.map(example => (
                      <button
                        key={example}
                        onClick={() => handleFaqSend(example)}
                        className="min-h-11 rounded-full border border-[#7a6350]/40 bg-[#fffaf2]/70 px-4 py-2 text-sm text-[#3b2a1f] transition hover:border-[#8b5e3c]"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="chat-thread" data-testid="chat-thread">
                  {[
                    ...messages.map((message, index) => {
                      const previousMessage = messages[index - 1];
                      const key =
                        message.role === "ASSISTANT" &&
                        previousMessage?.role === "USER"
                          ? `reply-${previousMessage.id}`
                          : message.id;
                      return (
                        <MessageBubble
                          key={key}
                          message={message}
                          pending={
                            message.role === "ASSISTANT" &&
                            !message.content &&
                            isTyping
                          }
                          labels={t}
                          time={formatTime(message.createdAt)}
                        />
                      );
                    }),
                    isTyping && lastMessage?.role === "USER" ? (
                      <MessageBubble
                        key={`reply-${lastMessage.id}`}
                        pending
                        labels={t}
                      />
                    ) : null,
                  ]}
                  {followUpSuggestions.length > 0 && (
                    <div
                      className="chat-follow-ups ml-8 flex flex-wrap gap-2 pt-1"
                      aria-label={t.suggestions}
                    >
                      {followUpSuggestions.map(question => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => handleFaqSend(question)}
                          className="min-h-11 max-w-full rounded-xl border border-[#8b5e3c]/25 bg-[#fffaf2]/80 px-3 py-2 text-left text-xs leading-5 text-[#5d4637] transition hover:border-[#8b5e3c]/60 hover:bg-[#fffaf2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5e3c]/50"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
            {!isEmptyState && showLatest && !isLoadingConversation && (
              <button
                className="chat-jump-latest"
                type="button"
                onClick={pinToLatest}
              >
                <ArrowDown size={15} aria-hidden="true" />
                {t.latest}
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-2 flex items-start justify-between gap-3 rounded-xl border border-red-300/60 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <span>{error}</span>
              {canRetry && !isTyping && (
                <button
                  type="button"
                  onClick={retryLastMessage}
                  className="min-h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/50"
                >
                  {t.retry}
                </button>
              )}
            </div>
          )}

          <section className="sticky bottom-0 shrink-0 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 sm:pb-[22px] sm:pt-3">
            <div
              className="rounded-2xl border border-[#d9c9b0] p-3 shadow-[0_10px_24px_rgba(59,42,31,0.12)] backdrop-blur-sm focus-within:border-[#8b5e3c]/60 focus-within:shadow-[0_0_0_1px_rgba(139,94,60,.25),0_12px_30px_rgba(59,42,31,.12)]"
              style={{ backgroundColor: "rgba(255, 250, 242, 0.96)" }}
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={e => {
                    if (
                      (e.nativeEvent as KeyboardEvent).isComposing ||
                      e.keyCode === 229
                    )
                      return;
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (isTyping) {
                        handleStop();
                      } else {
                        handleSend();
                      }
                    }
                  }}
                  placeholder={t.placeholder}
                  aria-label={t.placeholder}
                  aria-describedby="composer-hint"
                  maxLength={2000}
                  className="max-h-[120px] min-h-[44px] flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2 text-sm leading-6 text-[#3b2a1f] outline-none placeholder:text-[#7a6350] focus-visible:ring-0"
                />
                <button
                  onClick={() => (isTyping ? handleStop() : handleSend())}
                  className="mb-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#8b5e3c] text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b5e3c]/50 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={!isTyping && inputValue.trim().length === 0}
                  aria-label={isTyping ? t.stop : t.send}
                >
                  {isTyping ? (
                    <Square size={14} fill="currentColor" />
                  ) : (
                    <Send size={14} />
                  )}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 px-2 text-[11px] text-[#7a6350]">
                <span id="composer-hint">
                  <span className="hidden md:inline">{t.hint} · </span>
                  {t.maxLength} 2000
                </span>
                {inputValue.length > 1800 && (
                  <span className="shrink-0 tabular-nums" aria-live="polite">
                    {2000 - inputValue.length} {t.remaining}
                  </span>
                )}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
