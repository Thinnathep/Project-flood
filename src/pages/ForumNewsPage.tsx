import { useEffect, useMemo, useRef, useState } from 'react';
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
  const [districtFilter, setDistrictFilter] = useState('');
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

  // Contact form (Zero-Friction + Honeypot)
  const contactStartedAt = useRef(Date.now());
  const [contactHoneypot, setContactHoneypot] = useState('');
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
      const res = await api.getForumPosts(section === 'all' ? '' : section);
      setPosts(res.posts);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
  }, [section]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (districtFilter && p.district !== districtFilter) return false;
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.author_name.toLowerCase().includes(q) ||
          (p.district || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, search, districtFilter]);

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
        _hp: contactHoneypot,
        _form_started_at: contactStartedAt.current,
      });
      setCDone(true);
      setCSubject('');
      setCMessage('');
      contactStartedAt.current = Date.now();
    } catch (err) {
      setCErr(err instanceof Error ? err.message : 'ส่งข้อความไม่สำเร็จ');
    } finally {
      setCSending(false);
    }
  }

  const typeBadge = (t: ForumPost['post_type']) => {
    if (t === 'alert')
      return { label: 'ประกาศเตือนภัย', cls: 'bg-[#FDEBEC] text-[#9F2F2D] border-[#F6C8CB]' };
    if (t === 'news')
      return { label: 'ข่าวสารศูนย์ฯ', cls: 'bg-[#E1F3FE] text-[#1F6C9F] border-[#BDE0F8]' };
    return { label: 'ฟอรั่มชุมชน', cls: 'bg-[#F3F2EE] text-[#2F3437] border-[#EAEAEA]' };
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-[#1A1A1A] sm:text-2xl">
            <Newspaper className="h-5 w-5" />
            ข่าวสาร ประกาศเตือนภัย & ฟอรั่มชุมชนเชียงราย
          </h1>
          <p className="mt-1 text-xs text-[#6B6B68]">
            ติดตามประกาศจากศูนย์บัญชาการ แชร์สภาพถนน/น้ำท่วมในชุมชน หรือส่งข้อความติดต่อศูนย์ได้ทันที
          </p>
        </div>

        {section !== 'contact' && (
          <button
            type="button"
            onClick={() => (user ? setShowCreate((v) => !v) : onOpenAuth())}
            className="pf-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold"
          >
            <PlusCircle className="h-4 w-4" />
            {user ? 'เขียนโพสต์ / ประกาศใหม่' : 'เข้าสู่ระบบเพื่อโพสต์'}
          </button>
        )}
      </div>

      {/* Filter Chips + Instant Search + District Filter */}
      <div className="pf-card space-y-3 p-3.5">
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
              type="button"
              onClick={() => setSection(t.id as typeof section)}
              className={`pf-chip ${section === t.id ? 'pf-chip-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {section !== 'contact' && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B6B68]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาหัวข้อ เนื้อหา หรือชื่อผู้โพสต์..."
                className="min-h-[40px] w-full rounded-md border border-[#EAEAEA] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1A1A1A] focus:outline-none"
              />
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="min-h-[40px] rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
            >
              <option value="">ทุกอำเภอ</option>
              {CHIANG_RAI_DISTRICTS.map((d) => (
                <option key={d} value={d}>อ.{d}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Contact Section */}
      {section === 'contact' ? (
        <div className="grid gap-6 lg:grid-cols-5">
          <form onSubmit={handleSendContact} className="pf-card space-y-4 p-5 lg:col-span-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#1A1A1A]">
              <Mail className="h-4 w-4" />
              ส่งข้อความถึงศูนย์บัญชาการ / แจ้งเบาะแส (ไม่ต้อง Login)
            </h2>

            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={contactHoneypot}
              onChange={(e) => setContactHoneypot(e.target.value)}
              aria-hidden="true"
              className="hidden"
            />

            {cDone && (
              <div className="pf-animate-page flex items-center gap-2 rounded-lg border border-[#CDE0CA] bg-[#EDF3EC] px-4 py-3 text-xs font-semibold text-[#346538]">
                <CheckCircle2 className="h-4 w-4" /> ส่งข้อความเรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบและดำเนินการโดยเร็วครับ
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="ชื่อผู้ติดต่อ *"
                className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
              <input
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="เบอร์โทรกลับ"
                className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="อีเมล (ถ้ามี)"
                className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />
            </div>

            <input
              required
              value={cSubject}
              onChange={(e) => setCSubject(e.target.value)}
              placeholder="หัวข้อ เช่น แจ้งจุดถนนขาด / เสนอพื้นที่ตั้งศูนย์พักพิง / สอบถามการบริจาค *"
              className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />

            <textarea
              required
              rows={4}
              value={cMessage}
              onChange={(e) => setCMessage(e.target.value)}
              placeholder="รายละเอียดข้อความ..."
              className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
            />

            {cErr && <div className="rounded-md bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{cErr}</div>}

            <button
              type="submit"
              disabled={cSending}
              className="pf-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {cSending ? 'กำลังส่ง...' : 'ส่งข้อความถึงศูนย์'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-2">
            <div className="pf-card p-5">
              <h3 className="text-sm font-bold text-[#1A1A1A]">สายด่วนฉุกเฉิน จ.เชียงราย</h3>
              <p className="mt-2 font-mono text-xs leading-relaxed text-[#2F3437]">
                {settings?.hotline_numbers ||
                  'ปภ.เชียงราย 053-177-318 • สายด่วนนิรภัย 1784 • การแพทย์ฉุกเฉิน 1669'}
              </p>
              <h3 className="mt-4 text-sm font-bold text-[#1A1A1A]">ที่อยู่ศูนย์กลางรับบริจาค</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B6B68]">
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
            <form onSubmit={handleCreatePost} className="pf-card pf-animate-page space-y-3 p-5">
              <h2 className="text-base font-bold text-[#1A1A1A]">สร้างโพสต์ใหม่</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="หัวข้อโพสต์หรือประกาศ *"
                  className="rounded-md border border-[#EAEAEA] px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-sm"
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
                    className="rounded-md border border-[#EAEAEA] bg-white px-3 py-1.5"
                  >
                    <option value="alert">ประกาศเตือนภัย (Alert)</option>
                    <option value="news">ข่าวสารศูนย์ฯ (News)</option>
                    <option value="forum">ฟอรั่มชุมชน (Forum)</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 font-medium text-[#2F3437]">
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
                className="w-full rounded-md border border-[#EAEAEA] px-3 py-2 text-sm"
              />

              <ImagePicker value={imageUrl} onChange={setImageUrl} label="แนบภาพประกอบโพสต์ (ไม่บังคับ)" />

              {postErr && <p className="text-xs text-[#9F2F2D]">{postErr}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="pf-btn-secondary px-4 py-2 text-xs font-medium"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={posting}
                  className="pf-btn-primary px-5 py-2 text-xs font-semibold"
                >
                  {posting ? 'กำลังโพสต์...' : 'เผยแพร่'}
                </button>
              </div>
            </form>
          )}

          {/* Posts Feed */}
          {loading ? (
            <div className="space-y-3">
              <div className="pf-skeleton h-32 w-full" />
              <div className="pf-skeleton h-32 w-full" />
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="pf-card p-8 text-center text-sm text-[#6B6B68]">
              ไม่พบข่าวสารหรือกระทู้ที่ตรงกับเงื่อนไข
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPosts.map((post) => {
                const badge = typeBadge(post.post_type);
                const isExpanded = expandedPostId === post.id;
                const comments = commentsByPost[post.id] || [];
                const canDelete = user && (user.role === 'admin' || user.id === post.user_id);

                return (
                  <article
                    key={post.id}
                    className={`pf-card p-5 ${post.is_pinned ? 'border-[#1A1A1A]' : ''}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {post.is_pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DB] px-2 py-0.5 text-[11px] font-semibold text-[#956400]">
                            <Pin className="h-3 w-3" /> ปักหมุด
                          </span>
                        )}
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {post.post_type === 'alert' && <Megaphone className="mr-1 inline h-3 w-3" />}
                          {badge.label}
                        </span>
                        <DemoBadge show={post.is_demo} />
                        {post.district && (
                          <span className="text-xs text-[#6B6B68]">อ.{post.district}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-[#6B6B68]">
                        <span>{new Date(post.created_at).toLocaleString('th-TH')}</span>
                        {user?.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => handlePin(post.id)}
                            className="rounded-md p-1.5 hover:bg-[#F7F6F3]"
                            title="ปักหมุด/เลิกปักหมุด"
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="rounded-md p-1.5 text-[#9F2F2D] hover:bg-[#FDEBEC]"
                            title="ลบโพสต์"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="mt-2 text-base font-bold text-[#1A1A1A] sm:text-lg">{post.title}</h3>
                    <div className="text-xs text-[#6B6B68]">โดย {post.author_name}</div>
                    <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[#2F3437]">
                      {post.content}
                    </p>

                    {post.image_url && (
                      <img
                        src={post.image_url}
                        alt={post.title}
                        loading="lazy"
                        className="mt-3 max-h-72 w-full rounded-xl object-cover"
                      />
                    )}

                    <div className="mt-4 flex items-center gap-4 border-t border-[#EAEAEA] pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => handleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          post.liked_by_me ? 'text-[#B4232A]' : 'text-[#6B6B68] hover:text-[#1A1A1A]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${post.liked_by_me ? 'fill-[#B4232A]' : ''}`} />
                        ถูกใจ ({post.likes_count})
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleExpand(post.id)}
                        className="inline-flex items-center gap-1.5 font-medium text-[#6B6B68] hover:text-[#1A1A1A]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        ความคิดเห็น ({post.comments_count})
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pf-animate-page mt-3 space-y-3 rounded-xl border border-[#EAEAEA] bg-[#FBFBFA] p-4">
                        {comments.length === 0 ? (
                          <p className="text-xs text-[#6B6B68]">ยังไม่มีความคิดเห็น</p>
                        ) : (
                          comments.map((c) => (
                            <div key={c.id} className="rounded-lg border border-[#EAEAEA] bg-white p-3 text-xs">
                              <div className="flex justify-between text-[#6B6B68]">
                                <strong className="text-[#1A1A1A]">{c.author_name}</strong>
                                <span>{new Date(c.created_at).toLocaleString('th-TH')}</span>
                              </div>
                              <p className="mt-1 text-[#2F3437]">{c.content}</p>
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
                            className="flex-1 rounded-md border border-[#EAEAEA] bg-white px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            className="pf-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold"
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
