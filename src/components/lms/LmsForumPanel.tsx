import React, { useMemo, useState } from 'react';
import { MessageSquare, CornerDownRight, Send, Trash2, Award } from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import { formatShortDate } from '../../lms/utils';

interface LmsForumPanelProps {
  courseId: string;
  blockId: string | null;
  title?: string;
  prompt?: string;
  showAllCourseThreads?: boolean;
}

export const LmsForumPanel: React.FC<LmsForumPanelProps> = ({
  courseId,
  blockId,
  title,
  prompt,
  showAllCourseThreads = false,
}) => {
  const { db, activeRole, addForumPost, deleteForumPost } = useLms();
  const [newPostText, setNewPostText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'general'>('all');

  const blockTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of db.course_blocks) {
      if (b.course_id === courseId) {
        map.set(b.id, b.title);
      }
    }
    return map;
  }, [db.course_blocks, courseId]);

  const relevantPosts = useMemo(() => {
    return db.forum_posts
      .filter((p) => {
        if (p.course_id !== courseId) return false;
        if (showAllCourseThreads) {
          if (scopeFilter === 'general') return p.block_id === null;
          return true;
        }
        return p.block_id === blockId;
      })
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }, [db.forum_posts, courseId, blockId, showAllCourseThreads, scopeFilter]);

  const rootThreads = useMemo(
    () => relevantPosts.filter((p) => p.parent_post_id === null),
    [relevantPosts]
  );

  const repliesByParent = useMemo(() => {
    const map = new Map<string, typeof relevantPosts>();
    for (const p of relevantPosts) {
      if (!p.parent_post_id) continue;
      const list = map.get(p.parent_post_id) ?? [];
      list.push(p);
      map.set(p.parent_post_id, list);
    }
    return map;
  }, [relevantPosts]);

  const handlePublishThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostText.trim()) return;
    addForumPost({
      courseId,
      blockId: showAllCourseThreads ? null : blockId,
      parentPostId: null,
      content: newPostText,
    });
    setNewPostText('');
  };

  const handlePublishReply = (parentId: string, parentBlockId: string | null) => {
    if (!replyText.trim()) return;
    addForumPost({
      courseId,
      blockId: parentBlockId,
      parentPostId: parentId,
      content: replyText,
    });
    setReplyText('');
    setReplyingToId(null);
  };

  const canModerate = activeRole === 'admin' || activeRole === 'teacher';

  const roleLabel = (role: string) => {
    if (role === 'teacher') return 'Docente';
    if (role === 'admin') return 'Administración';
    return 'Estudiante';
  };

  return (
    <div className="space-y-4">
      {(title || prompt || showAllCourseThreads) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="space-y-1">
            {title && (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MessageSquare className="h-4 w-4 text-[#002D56]" />
                <span>{title}</span>
              </div>
            )}
            {prompt && <p className="text-sm text-slate-600 leading-relaxed">{prompt}</p>}
          </div>

          {showAllCourseThreads && (
            <div className="inline-flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScopeFilter('all')}
                className={`px-3 py-1 font-medium whitespace-nowrap transition-colors ${
                  scopeFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos los foros ({db.forum_posts.filter((p) => p.course_id === courseId && !p.parent_post_id).length})
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('general')}
                className={`px-3 py-1 font-medium whitespace-nowrap transition-colors ${
                  scopeFilter === 'general'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Foro general
              </button>
            </div>
          )}
        </div>
      )}

      {/* New Thread Composer */}
      <form onSubmit={handlePublishThread} className="border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-700">
            {activeRole === 'teacher'
              ? 'Publicar orientación destacada como docente'
              : 'Publicar nuevo aporte en el foro'}
          </span>
          {activeRole === 'teacher' && (
            <span className="inline-flex items-center gap-1 font-medium text-[#002D56]">
              <Award className="h-3.5 w-3.5" />
              Se destacará como respuesta docente
            </span>
          )}
        </div>
        <textarea
          value={newPostText}
          onChange={(e) => setNewPostText(e.target.value)}
          rows={2}
          placeholder="Escribe tu comentario, pregunta o análisis técnico..."
          className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#002D56] focus:outline-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newPostText.trim()}
            className="inline-flex items-center gap-1.5 bg-[#002D56] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Publicar aporte
          </button>
        </div>
      </form>

      {/* Threads List */}
      {rootThreads.length === 0 ? (
        <div className="border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
          Aún no hay participaciones en este espacio. Inicia la conversación arriba.
        </div>
      ) : (
        <div className="space-y-3">
          {rootThreads.map((thread) => {
            const replies = repliesByParent.get(thread.id) ?? [];
            const isHighlighted = thread.is_teacher_highlight || thread.author_role === 'teacher';
            const linkedBlockTitle = thread.block_id ? blockTitleMap.get(thread.block_id) : null;

            return (
              <div
                key={thread.id}
                className={`border p-3.5 space-y-3 ${
                  isHighlighted
                    ? 'border-sky-200 bg-sky-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-slate-900">{thread.author_name}</span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={
                          isHighlighted
                            ? 'font-semibold text-[#002D56]'
                            : 'text-slate-600'
                        }
                      >
                        {isHighlighted ? 'Docente · Respuesta destacada' : roleLabel(thread.author_role)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatShortDate(thread.created_at)}
                      </span>
                    </div>
                    {showAllCourseThreads && linkedBlockTitle && (
                      <div className="text-xs text-slate-500">
                        Vinculado a: <span className="font-medium text-slate-700">{linkedBlockTitle}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingToId(replyingToId === thread.id ? null : thread.id);
                        setReplyText('');
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[#002D56] hover:underline whitespace-nowrap"
                    >
                      <CornerDownRight className="h-3.5 w-3.5" />
                      Responder
                    </button>
                    {canModerate && (
                      confirmDeleteId === thread.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteForumPost(thread.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-semibold text-rose-700 hover:underline"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-500 hover:underline"
                          >
                            Cancelar
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(thread.id)}
                          className="text-slate-400 hover:text-rose-700"
                          title="Eliminar hilo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {thread.content}
                </p>

                {/* Replies */}
                {replies.length > 0 && (
                  <div className="border-l border-slate-200 pl-4 space-y-2.5 pt-1">
                    {replies.map((reply) => {
                      const replyHighlight =
                        reply.is_teacher_highlight || reply.author_role === 'teacher';
                      return (
                        <div
                          key={reply.id}
                          className={`border p-3 space-y-1.5 ${
                            replyHighlight
                              ? 'border-sky-200 bg-sky-50/70'
                              : 'border-slate-200/80 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-slate-900">
                                {reply.author_name}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span
                                className={
                                  replyHighlight
                                    ? 'inline-flex items-center gap-1 font-semibold text-[#002D56]'
                                    : 'text-slate-600'
                                }
                              >
                                {replyHighlight && <Award className="h-3 w-3" />}
                                {replyHighlight
                                  ? 'Docente · Respuesta destacada'
                                  : roleLabel(reply.author_role)}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono tabular-nums text-slate-500">
                                {formatShortDate(reply.created_at)}
                              </span>
                            </div>
                            {canModerate && (
                              <button
                                type="button"
                                onClick={() => deleteForumPost(reply.id)}
                                className="text-slate-400 hover:text-rose-700"
                                title="Eliminar respuesta"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                            {reply.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Inline Reply Composer */}
                {replyingToId === thread.id && (
                  <div className="border-l border-slate-300 pl-4 pt-1 space-y-2">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={2}
                      placeholder={
                        activeRole === 'teacher'
                          ? 'Escribe tu respuesta destacada como docente...'
                          : 'Escribe tu respuesta al hilo...'
                      }
                      className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyingToId(null)}
                        className="px-3 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!replyText.trim()}
                        onClick={() => handlePublishReply(thread.id, thread.block_id)}
                        className="inline-flex items-center gap-1.5 bg-[#002D56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] disabled:opacity-40 whitespace-nowrap"
                      >
                        <Send className="h-3 w-3" />
                        Enviar respuesta
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
