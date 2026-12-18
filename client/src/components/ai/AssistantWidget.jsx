import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { aiService } from '../../services/aiService.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { ConfirmModal } from '../ui/ConfirmModal.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';
import { MarkdownPreview } from '../projects/MarkdownPreview.jsx';

const STARTER_PROMPTS = [
  'Find React projects open to collaborate',
  'How do I use the AI Revival Plan?',
  'What are my current projects?',
  'What file types and sizes can I upload?',
];

/**
 * Floating "Ask Dev-Collab" AI assistant for signed-in users.
 * Supports Ctrl+K / Cmd+K toggle, Escape close, focus restore, SSE streaming,
 * Stop/AbortController, Copy, Starter Prompts, and a History drawer.
 */
export function AssistantWidget() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [sessionId, setSessionId] = useState(null);
  const [sessionTitle, setSessionTitle] = useState('New chat');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState('');
  const [lastFailedMessage, setLastFailedMessage] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // History state
  const [sessions, setSessions] = useState([]);
  const [historyState, setHistoryState] = useState('idle'); // 'idle' | 'loading' | 'error'
  const [historyError, setHistoryError] = useState('');
  const [loadingSession, setLoadingSession] = useState(false);

  // Rename & delete confirmations
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const wasOpenRef = useRef(false);

  const closeWidget = useCallback(() => {
    setIsOpen(false);
    setHistoryOpen(false);
  }, []);

  // Global Ctrl+K / Cmd+K toggle and Escape close
  useEffect(() => {
    if (!isAuthenticated) return undefined;

    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }

      if (event.key === 'Escape' && isOpen && !deleteTarget && !clearAllOpen) {
        event.preventDefault();
        closeWidget();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthenticated, isOpen, deleteTarget, clearAllOpen, closeWidget]);

  // Focus management: focus input on open, return focus to trigger button on close
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [isOpen]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (isOpen && !historyOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, isOpen, historyOpen]);

  const loadSessions = useCallback(async () => {
    setHistoryState('loading');
    setHistoryError('');
    try {
      const res = await aiService.getAssistantSessions();
      setSessions(res.data?.items || []);
      setHistoryState('idle');
    } catch (err) {
      setHistoryState('error');
      setHistoryError(err.message || 'Could not load chat history.');
    }
  }, []);

  useEffect(() => {
    if (isOpen && historyOpen) {
      loadSessions();
    }
  }, [isOpen, historyOpen, loadSessions]);

  if (!isAuthenticated) {
    return null;
  }

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setSessionId(null);
    setSessionTitle('New chat');
    setMessages([]);
    setStreamError('');
    setLastFailedMessage('');
    setHistoryOpen(false);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const handleSelectSession = async (targetSession) => {
    setLoadingSession(true);
    setStreamError('');
    try {
      const res = await aiService.getAssistantSession(targetSession._id);
      const loaded = res.data.session;
      setSessionId(loaded._id);
      setSessionTitle(loaded.title || 'Chat');
      setMessages(loaded.messages || []);
      setHistoryOpen(false);
      setTimeout(() => inputRef.current?.focus(), 20);
    } catch (err) {
      addToast({
        title: 'Could not open conversation',
        message: err.message,
        variant: 'error',
      });
    } finally {
      setLoadingSession(false);
    }
  };

  const handleSend = async (rawText) => {
    const trimmed = String(rawText ?? input).trim();
    if (!trimmed || isStreaming) return;

    if (trimmed.length > 1000) {
      setStreamError('Message must be 1,000 characters or fewer.');
      return;
    }

    setInput('');
    setStreamError('');
    setLastFailedMessage('');
    setHistoryOpen(false);

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { _id: userMsgId, role: 'user', content: trimmed },
      { _id: assistantMsgId, role: 'assistant', content: '' },
    ]);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    setLiveAnnouncement('Assistant is typing...');

    let receivedAnyError = false;

    try {
      await aiService.streamAssistantMessage({
        sessionId,
        message: trimmed,
        pagePath: location.pathname,
        signal: controller.signal,
        onToken: (tokenText) => {
          setMessages((prev) =>
            prev.map((m) =>
              m._id === assistantMsgId ? { ...m, content: `${m.content}${tokenText}` } : m
            )
          );
        },
        onDone: (doneData) => {
          if (doneData?.sessionId) {
            setSessionId(doneData.sessionId);
          }
          if (doneData?.title) {
            setSessionTitle(doneData.title);
          }
          setLiveAnnouncement('Assistant reply finished.');
        },
        onError: (errMsg) => {
          receivedAnyError = true;
          setStreamError(errMsg);
          setLastFailedMessage(trimmed);
          setLiveAnnouncement('Assistant error occurred.');
        },
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        setLiveAnnouncement('Assistant response stopped.');
      } else {
        receivedAnyError = true;
        setStreamError(
          err.message || 'Ask Dev-Collab is temporarily unavailable. Please try again.'
        );
        setLastFailedMessage(trimmed);
        setLiveAnnouncement('Assistant error occurred.');
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;

      if (receivedAnyError) {
        setMessages((prev) =>
          prev.filter((m) => !(m._id === assistantMsgId && !m.content.trim()))
        );
      } else {
        setMessages((prev) =>
          prev.filter((m) => !(m._id === assistantMsgId && !m.content.trim()))
        );
      }
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const handleCopyAnswer = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ title: 'Copied', message: 'Reply copied to clipboard.', variant: 'success' });
    } catch {
      addToast({
        title: 'Copy failed',
        message: 'Select and copy the text manually.',
        variant: 'warning',
      });
    }
  };

  const handleSaveRename = async (id) => {
    const clean = renameDraft.trim();
    if (!clean) return;
    try {
      const res = await aiService.renameAssistantSession(id, clean);
      const updated = res.data.session;
      setSessions((prev) =>
        prev.map((s) => (s._id === id ? { ...s, title: updated.title } : s))
      );
      if (sessionId === id) {
        setSessionTitle(updated.title);
      }
      setRenamingId(null);
      addToast({ title: 'Renamed', message: updated.title, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Rename failed', message: err.message, variant: 'error' });
    }
  };

  const handleConfirmDeleteOne = async () => {
    if (!deleteTarget) return;
    setDeletingBusy(true);
    try {
      await aiService.deleteAssistantSession(deleteTarget._id);
      setSessions((prev) => prev.filter((s) => s._id !== deleteTarget._id));
      if (sessionId === deleteTarget._id) {
        handleNewChat();
      }
      setDeleteTarget(null);
      addToast({ title: 'Conversation deleted', message: 'Removed from history.', variant: 'info' });
    } catch (err) {
      addToast({ title: 'Delete failed', message: err.message, variant: 'error' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleConfirmClearAll = async () => {
    setDeletingBusy(true);
    try {
      await aiService.clearAssistantSessions();
      setSessions([]);
      handleNewChat();
      setClearAllOpen(false);
      addToast({ title: 'History cleared', message: 'All assistant conversations removed.', variant: 'info' });
    } catch (err) {
      addToast({ title: 'Clear failed', message: err.message, variant: 'error' });
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <>
      {/* Floating Trigger Button */}
      {!isOpen && (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen(true)}
          className="dc-btn dc-btn-primary rounded-pill dc-assistant-fab"
          aria-label="Open Ask Dev-Collab assistant (Ctrl+K)"
          title="Ask Dev-Collab (Ctrl+K)"
        >
          <i className="bi bi-stars" aria-hidden="true" />
          <span>Ask Dev-Collab</span>
          <span className="dc-mono small d-none d-sm-inline opacity-75">Ctrl+K</span>
        </button>
      )}

      {/* Assistant Dialog Panel (Desktop floating / Mobile bottom sheet) */}
      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Ask Dev-Collab AI Assistant"
          className="dc-assistant-panel"
        >
          {/* Header */}
          <div
            className="px-3 py-2 d-flex align-items-center justify-content-between gap-2"
            style={{ borderBottom: '1px solid var(--dc-border-subtle)' }}
          >
            <div className="d-flex align-items-center gap-2 min-w-0">
              <i className="bi bi-stars" style={{ color: 'var(--dc-primary)' }} aria-hidden="true" />
              <div className="min-w-0">
                <div className="fw-semibold small text-truncate">
                  {historyOpen ? 'Conversation History' : sessionTitle}
                </div>
                <div className="small" style={{ color: 'var(--dc-text-muted)', fontSize: '0.75rem' }}>
                  Ask Dev-Collab · Ctrl+K
                </div>
              </div>
            </div>

            <div className="d-flex align-items-center gap-1 flex-shrink-0">
              <Button
                variant={historyOpen ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setHistoryOpen((prev) => !prev)}
                aria-expanded={historyOpen}
                aria-label="Toggle chat history"
                title="History"
              >
                <i className="bi bi-clock-history" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleNewChat}
                aria-label="New chat"
                title="New chat"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={closeWidget}
                aria-label="Close Ask Dev-Collab"
                title="Close (Esc)"
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Live announcement for screen readers */}
          <div aria-live="polite" className="visually-hidden">
            {liveAnnouncement}
          </div>

          {/* Body: History Drawer OR Chat Stream */}
          {historyOpen ? (
            <div className="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-2">
              <div className="d-flex align-items-center justify-content-between mb-1">
                <span className="small fw-semibold" style={{ color: 'var(--dc-text-muted)' }}>
                  Saved conversations (up to 30)
                </span>
                {sessions.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    style={{ color: 'var(--dc-danger-text)' }}
                    onClick={() => setClearAllOpen(true)}
                  >
                    Clear all
                  </Button>
                )}
              </div>

              {historyState === 'loading' && <SkeletonLoader lines={5} />}

              {historyState === 'error' && (
                <ErrorState
                  title="Could not load history"
                  message={historyError}
                  onRetry={loadSessions}
                />
              )}

              {historyState === 'idle' && sessions.length === 0 && (
                <EmptyState
                  icon="bi-chat-square-text"
                  title="No saved conversations"
                  description="Start a chat to see your history here."
                />
              )}

              {historyState === 'idle' &&
                sessions.map((s) => (
                  <div
                    key={s._id}
                    className="p-2 rounded border"
                    style={{
                      borderColor:
                        s._id === sessionId ? 'var(--dc-primary)' : 'var(--dc-border-subtle)',
                      backgroundColor:
                        s._id === sessionId ? 'var(--dc-primary-soft)' : 'var(--dc-bg-subtle)',
                    }}
                  >
                    {renamingId === s._id ? (
                      <div className="d-flex gap-2 align-items-center">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          aria-label="Rename conversation"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(s._id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                        />
                        <Button size="sm" variant="primary" onClick={() => handleSaveRename(s._id)}>
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRenamingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectSession(s)}
                          className="border-0 bg-transparent text-start flex-grow-1 min-w-0 p-1"
                          style={{ color: 'var(--dc-text)', minHeight: 44 }}
                        >
                          <div className="small fw-semibold text-truncate">{s.title}</div>
                          <div className="dc-mono" style={{ fontSize: '0.72rem', color: 'var(--dc-text-muted)' }}>
                            {s.messageCount} messages
                          </div>
                        </button>
                        <div className="d-flex gap-1 flex-shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Rename ${s.title}`}
                            onClick={() => {
                              setRenamingId(s._id);
                              setRenameDraft(s.title);
                            }}
                          >
                            <i className="bi bi-pencil" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${s.title}`}
                            style={{ color: 'var(--dc-danger-text)' }}
                            onClick={() => setDeleteTarget(s)}
                          >
                            <i className="bi bi-trash" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          ) : (
            <>
              <div className="flex-grow-1 overflow-auto p-3 d-flex flex-column gap-3">
                {loadingSession && <SkeletonLoader lines={4} />}

                {!loadingSession && messages.length === 0 && (
                  <div className="my-auto">
                    <div className="text-center mb-3">
                      <div
                        className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2"
                        style={{
                          width: 48,
                          height: 48,
                          backgroundColor: 'var(--dc-primary-soft)',
                          color: 'var(--dc-primary-soft-text)',
                        }}
                        aria-hidden="true"
                      >
                        <i className="bi bi-stars fs-4" />
                      </div>
                      <h2 className="h6 fw-bold mb-1">Ask Dev-Collab</h2>
                      <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                        Ask about platform features, find projects, or inspect your project statuses.
                      </p>
                    </div>

                    <div className="d-flex flex-column gap-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => handleSend(prompt)}
                          className="dc-btn dc-btn-outline dc-btn-sm justify-content-start text-start"
                          style={{ whiteSpace: 'normal', paddingTop: 8, paddingBottom: 8 }}
                        >
                          <i className="bi bi-chat-left-text flex-shrink-0" aria-hidden="true" />
                          <span>{prompt}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastStreaming =
                    isStreaming && !isUser && idx === messages.length - 1;

                  return (
                    <div
                      key={msg._id || idx}
                      className={`d-flex flex-column ${isUser ? 'align-items-end' : 'align-items-start'}`}
                    >
                      <div
                        className="p-3 rounded-3"
                        style={{
                          maxWidth: '92%',
                          backgroundColor: isUser
                            ? 'var(--dc-primary-bg)'
                            : 'var(--dc-bg-subtle)',
                          color: isUser ? 'var(--dc-text-inverse)' : 'var(--dc-text)',
                          border: isUser ? 'none' : '1px solid var(--dc-border-subtle)',
                        }}
                      >
                        {isUser ? (
                          <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
                            {msg.content}
                          </div>
                        ) : (
                          <>
                            <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                              <Badge variant="info" icon="bi-stars">
                                AI-generated
                              </Badge>
                              {msg.content && !isLastStreaming && (
                                <button
                                  type="button"
                                  className="dc-btn dc-btn-ghost p-0"
                                  style={{ minWidth: 44, minHeight: 44 }}
                                  onClick={() => handleCopyAnswer(msg.content)}
                                  aria-label="Copy assistant reply"
                                  title="Copy reply"
                                >
                                  <i className="bi bi-clipboard" aria-hidden="true" />
                                </button>
                              )}
                            </div>

                            {msg.content ? (
                              <div className="small">
                                <MarkdownPreview content={msg.content} />
                              </div>
                            ) : (
                              isLastStreaming && (
                                <div className="d-flex align-items-center gap-2 small" style={{ color: 'var(--dc-text-muted)' }}>
                                  <div className="dc-typing-dots" aria-hidden="true">
                                    <span />
                                    <span />
                                    <span />
                                  </div>
                                  <span>Thinking...</span>
                                </div>
                              )
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {streamError && (
                  <ErrorState
                    title="Assistant unavailable"
                    message={streamError}
                    fixHint="You can retry your question or keep using Dev-Collab normally."
                    onRetry={
                      lastFailedMessage ? () => handleSend(lastFailedMessage) : null
                    }
                    retryLabel="Retry"
                  />
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input Footer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend(input);
                }}
                className="p-3 d-flex flex-column gap-2"
                style={{ borderTop: '1px solid var(--dc-border-subtle)' }}
              >
                <div className="d-flex gap-2 align-items-end">
                  <textarea
                    ref={inputRef}
                    rows={2}
                    maxLength={1000}
                    className="form-control"
                    placeholder="Ask about Dev-Collab or finding projects..."
                    aria-label="Ask Dev-Collab message"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(input);
                      }
                    }}
                    disabled={isStreaming}
                  />

                  {isStreaming ? (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={handleStopStreaming}
                      aria-label="Stop generating"
                      leftIcon={<i className="bi bi-stop-fill" />}
                    >
                      Stop
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={!input.trim()}
                      aria-label="Send message"
                    >
                      <i className="bi bi-send" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                <div className="d-flex justify-content-between small" style={{ color: 'var(--dc-text-muted)', fontSize: '0.75rem' }}>
                  <span>Enter to send · Shift+Enter for new line</span>
                  <span className="dc-mono">{input.length}/1000</span>
                </div>
              </form>
            </>
          )}
        </section>
      )}

      <ConfirmModal
        show={Boolean(deleteTarget)}
        title="Delete conversation?"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}" from your assistant history?`
            : ''
        }
        confirmLabel={deletingBusy ? 'Deleting...' : 'Delete'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deletingBusy}
        onCancel={() => !deletingBusy && setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteOne}
      />

      <ConfirmModal
        show={clearAllOpen}
        title="Clear all conversations?"
        message="This permanently removes all saved Ask Dev-Collab conversations."
        confirmLabel={deletingBusy ? 'Clearing...' : 'Clear all'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deletingBusy}
        onCancel={() => !deletingBusy && setClearAllOpen(false)}
        onConfirm={handleConfirmClearAll}
      />
    </>
  );
}
