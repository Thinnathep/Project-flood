import { useEffect, useState } from 'react';
import {
  Newspaper,
  Megaphone,
  MessageSquare,
  Heart,
  Pin,
  Send,
  Search,
  Mail,
  CheckCircle2,
  Trash2,
  PlusCircle,
} from 'lucide-react';
import type { ForumComment, ForumPost, SiteSettings, User } from '../types';
import { CHIANG_RAI_DISTRICTS } from '../types';
import { api } from '../lib/api';
import { ImagePicker } from '../components/ImagePicker';
import { DemoBadge } from '../components/DemoBadge';

interface ForumNewsPageProps {
  user: User | null;
  settings: SiteSettings | null;
  onOpenAuth: () => void;
}

export function ForumNewsPage({ user, settings, onOpenAuth }: ForumNewsPageProps) {
  const [section, setSection] = useState<'all' | 'alert' | 'news' | 'forum' | 'contact'>('all');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPostId, setExpandedPostId] = useState<number | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<number, ForumComment[]>>({});
  const [commentDraft, setCommentDraft] = useState('');

  // New post form
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [postType, setPostType] = useState<'forum' | 'news' | 'alert'>('forum');
  const [district, setDistrict] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postErr, setPostErr] = useState('');

  // Contact form (Zero-Friction)
  const [cName, setCName] = useState(user?.name || '');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState(user?.email || '');
  const [cSubject, setCSubject] = useState('');
  const [cMessage, setCMessage] = useState('');
  const [cSending, setCSending] = useState(false);
  const [cDone, setCDone] = useState(false);
  const [cErr, setCErr] = useState('');

  async function loadPosts() {
    if (section === 'contact') return;
    setLoading(true);
    try {
      const res = await api.getForumPosts(section === 'all' ? '' : section, search);
      setPosts(res.posts);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
  }, [section]);

  async function handleToggleExpand(postId: number) {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
      return;
    }
    setExpandedPostId(postId);
    const res = await api.getForumPostDetail(postId);
    setCommentsByPost((prev) => ({ ...prev, [postId]: res.comments }));
  }

  async function handleLike(postId: number) {
    if (!user) {
      onOpenAuth();
      return;
    }
    const res = await api.interactForumPost(postId, { action: 'like' });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, likes_count: res.likes_count ?? p.likes_count, liked_by_me: res.liked }
          : p
      )
    );
  }

  async function handlePin(postId: number) {
    const res = await api.interactForumPost(postId, { action: 'pin' });
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, is_pinned: Boolean(res.is_pinned) } : p))
    );
  }

  async function handleDeletePost(postId: number) {
    if (!confirm('ยืนยันลบโพสต์นี้?')) return;
    await api.deleteForumPost(postId);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }

  async function handleAddComment(e: React.FormEvent, postId: number) {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!commentDraft.trim()) return;
    const res = await api.interactForumPost(postId, {
      action: 'comment',
      content: commentDraft.trim(),
    });
    if (res.comment) {
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), res.comment!],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
      );
      setCommentDraft('');
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setPosting(true);
    setPostErr('');
    try {
      await api.createForumPost({
        title,
        content,
        post_type: user?.role === 'admin' ? postType : 'forum',
        district: district || null,
        image_url: imageUrl || null,
        is_pinned: user?.role === 'admin' ? isPinned : false,
      });
      setTitle('');
      setContent('');
      setImageUrl('');
      setIsPinned(false);
      setShowCreate(false);
      await loadPosts();
    } catch (err) {
      setPostErr(err instanceof Error ? err.message : 'สร้างโพสต์ไม่สำเร็จ');
    } finally {
      setPosting(false);
    }
  }

  async function handleSendContact(e: React.FormEvent) {
    e.preventDefault();
    setCSending(true);
    setCErr('');
    setCDone(false);
    try {
      await api.createContact({
        name: cName,
        phone: cPhone,
        email: cEmail,
        subject: cSubject,
        message: cMessage,
      });
      setCDone(true);
      setCSubject('');
      setCMessage('');
    } catch (err) {
      setCErr(err instanceof Error ? err.message : 'ส่งข้อความไม่สำเร็จ');
    } finally {
      setCSending(false);
    }
  }

  const typeBadge = (t: ForumPost['post_type']) => {
    if (t === 'alert')
      return { label: 'ประกาศเตือนภัย', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    if (t === 'news')
      return { label: 'ข่าวสารศูนย์ฯ', cls: 'bg-sky-100 text-sky-800 border-sky-200' };
    return { label: 'ฟอรั่มชุมชน', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
            <Newspaper className="h-6 w-6 text-sky-600" />
            ข่าวสาร ประกาศเตือนภัย & ฟอรั่มชุมชนเชียงราย
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            ติดตามประกาศจากศูนย์บัญชาการ แชร์สภาพถนน/น้ำท่วมในชุมชน หรือส่งข้อความติดต่อศูนย์ได้ทันที
          </p>
        </div>

        {section !== 'contact' && (
          <button
            onClick={() => (user ? setShowCreate((v) => !v) : onOpenAuth())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
          >
            <PlusCircle className="h-4 w-4" />
            {user ? 'เขียนโพสต์ / ประกาศใหม่' : 'เข้าสู่ระบบเพื่อโพสต์'}
          </button>
        )}
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'ทั้งหมด' },
            { id: 'alert', label: 'ประกาศเตือนภัย' },
            { id: 'news', label: 'ข่าวสารศูนย์ฯ' },
            { id: 'forum', label: 'ฟอรั่มชุมชน' },
            { id: 'contact', label: 'ติดต่อศูนย์/แจ้งเบาะแส' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSection(t.id as typeof section)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                section === t.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {section !== 'contact' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadPosts();
            }}
            className="flex gap-1.5"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาข่าวหรือกระทู้..."
                className="rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              ค้นหา
            </button>
          </form>
        )}
      </div>

      {/* Contact Section */}
      {section === 'contact' ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleSendContact}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Mail className="h-5 w-5 text-sky-600" />
              ส่งข้อความถึงศูนย์บัญชาการ / แจ้งเบาะแส (ไม่ต้อง Login)
            </h2>

            {cDone && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> ส่งข้อความเรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบและดำเนินการโดยเร็วครับ
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="ชื่อผู้ติดต่อ *"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="เบอร์โทรกลับ"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="อีเมล (ถ้ามี)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <input
              required
              value={cSubject}
              onChange={(e) => setCSubject(e.target.value)}
              placeholder="หัวข้อ เช่น แจ้งจุดถนนขาด / เสนอพื้นที่ตั้งศูนย์พักพิง / สอบถามการบริจาค *"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <textarea
              required
              rows={4}
              value={cMessage}
              onChange={(e) => setCMessage(e.target.value)}
              placeholder="รายละเอียดข้อความ..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            {cErr && <p className="text-xs text-rose-600">{cErr}</p>}

            <button
              type="submit"
              disabled={cSending}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {cSending ? 'กำลังส่ง...' : 'ส่งข้อความถึงศูนย์'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">สายด่วนฉุกเฉิน จ.เชียงราย</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {settings?.hotline_numbers ||
                  'ปภ.เชียงราย 053-177-318 • สายด่วนนิรภัย 1784 • การแพทย์ฉุกเฉิน 1669'}
              </p>
              <h3 className="mt-4 text-sm font-bold text-slate-900">ที่อยู่ศูนย์กลางรับบริจาค</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {settings?.donation_center_address ||
                  'ศูนย์บัญชาการรับบริจาค ศาลากลางจังหวัดเชียงราย'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Create Post Form */}
          {showCreate && user && (
            <form
              onSubmit={handleCreatePost}
              className="space-y-3 rounded-2xl border border-sky-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-bold text-slate-900">สร้างโพสต์ใหม่</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="หัวข้อโพสต์หรือประกาศ *"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">ทั้งจังหวัดเชียงราย</option>
                  {CHIANG_RAI_DISTRICTS.map((d) => (
                    <option key={d} value={d}>อ.{d}</option>
                  ))}
                </select>
              </div>

              {user.role === 'admin' && (
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value as 'forum' | 'news' | 'alert')}
                    className="rounded-xl border border-slate-300 px-3 py-1.5"
                  >
                    <option value="alert">ประกาศเตือนภัย (Alert)</option>
                    <option value="news">ข่าวสารศูนย์ฯ (News)</option>
                    <option value="forum">ฟอรั่มชุมชน (Forum)</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={(e) => setIsPinned(e.target.checked)}
                    />
                    ปักหมุดไว้ด้านบนสุด
                  </label>
                </div>
              )}

              <textarea
                required
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="รายละเอียดข่าวสาร เส้นทาง หรือข้อมูลที่เป็นประโยชน์..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />

              <ImagePicker value={imageUrl} onChange={setImageUrl} label="แนบภาพประกอบโพสต์ (ไม่บังคับ)" />

              {postErr && <p className="text-xs text-rose-600">{postErr}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={posting}
                  className="rounded-xl bg-sky-600 px-5 py-2 text-xs font-bold text-white hover:bg-sky-700"
                >
                  {posting ? 'กำลังโพสต์...' : 'เผยแพร่'}
                </button>
              </div>
            </form>
          )}

          {/* Posts Feed */}
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              กำลังโหลดข้อมูล...
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              ยังไม่มีข่าวสารหรือกระทู้ในหมวดนี้
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const badge = typeBadge(post.post_type);
                const isExpanded = expandedPostId === post.id;
                const comments = commentsByPost[post.id] || [];
                const canDelete = user && (user.role === 'admin' || user.id === post.user_id);

                return (
                  <article
                    key={post.id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs ${
                      post.is_pinned ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {post.is_pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            <Pin className="h-3 w-3" /> ปักหมุด
                          </span>
                        )}
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {post.post_type === 'alert' && <Megaphone className="mr-1 inline h-3 w-3" />}
                          {badge.label}
                        </span>
                        <DemoBadge show={post.is_demo} />
                        {post.district && (
                          <span className="text-xs text-slate-500">อ.{post.district}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <span>{new Date(post.created_at).toLocaleString('th-TH')}</span>
                        {user?.role === 'admin' && (
                          <button
                            onClick={() => handlePin(post.id)}
                            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                            title="ปักหมุด/เลิกปักหมุด"
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => handleDeletePost(post.id)}
                            className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                            title="ลบโพสต์"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="mt-2 text-lg font-bold text-slate-900">{post.title}</h3>
                    <div className="text-xs text-slate-500">โดย {post.author_name}</div>
                    <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                      {post.content}
                    </p>

                    {post.image_url && (
                      <img
                        src={post.image_url}
                        alt={post.title}
                        className="mt-3 max-h-72 w-full rounded-2xl object-cover"
                      />
                    )}

                    <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs">
                      <button
                        onClick={() => handleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          post.liked_by_me ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${post.liked_by_me ? 'fill-rose-600' : ''}`} />
                        ถูกใจ ({post.likes_count})
                      </button>

                      <button
                        onClick={() => handleToggleExpand(post.id)}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-sky-600"
                      >
                        <MessageSquare className="h-4 w-4" />
                        ความคิดเห็น ({post.comments_count})
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 rounded-2xl bg-slate-50 p-4">
                        {comments.length === 0 ? (
                          <p className="text-xs text-slate-500">ยังไม่มีความคิดเห็น</p>
                        ) : (
                          comments.map((c) => (
                            <div key={c.id} className="rounded-xl bg-white p-3 text-xs shadow-2xs">
                              <div className="flex justify-between text-slate-500">
                                <strong className="text-slate-800">{c.author_name}</strong>
                                <span>{new Date(c.created_at).toLocaleString('th-TH')}</span>
                              </div>
                              <p className="mt-1 text-slate-700">{c.content}</p>
                            </div>
                          ))
                        )}

                        <form onSubmit={(e) => handleAddComment(e, post.id)} className="flex gap-2">
                          <input
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder={
                              user ? 'เขียนความคิดเห็นหรืออัปเดตสถานการณ์...' : 'เข้าสู่ระบบเพื่อแสดงความคิดเห็น'
                            }
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            <Send className="h-3.5 w-3.5" /> ส่ง
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
