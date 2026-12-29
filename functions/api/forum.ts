import { getSql, json, errorJson, type Env } from '../_lib/db';
import { getSessionUser } from '../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await getSessionUser(request, env);
    const url = new URL(request.url);
    const type = url.searchParams.get('type') || '';
    const q = (url.searchParams.get('q') || '').trim();
    const likePattern = q ? `%${q}%` : '';
    const userId = user?.id ?? -1;

    const sql = getSql(env);
    const posts = await sql`
      SELECT
        p.*,
        (SELECT COUNT(*)::int FROM forum_post_likes l WHERE l.post_id = p.id) AS likes_count,
        (SELECT COUNT(*)::int FROM forum_comments c WHERE c.post_id = p.id) AS comments_count,
        EXISTS(
          SELECT 1 FROM forum_post_likes l WHERE l.post_id = p.id AND l.user_id = ${userId}
        ) AS liked_by_me
      FROM forum_posts p
      WHERE p.is_published = TRUE
        AND (${type} = '' OR p.post_type = ${type})
        AND (${likePattern} = '' OR p.title ILIKE ${likePattern} OR p.content ILIKE ${likePattern} OR COALESCE(p.district, '') ILIKE ${likePattern})
      ORDER BY p.is_pinned DESC, p.created_at DESC
      LIMIT 60
    `;

    return json({ posts });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load forum posts', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user) {
    return errorJson('กรุณาเข้าสู่ระบบก่อนสร้างโพสต์หรือประกาศ', 401);
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const requestedType = String(body.post_type || 'forum');
    const postType: 'news' | 'alert' | 'forum' =
      (requestedType === 'news' || requestedType === 'alert') && user.role === 'admin'
        ? requestedType
        : 'forum';
    const district = body.district ? String(body.district).trim() : null;
    const imageUrl = body.image_url ? String(body.image_url).trim() : null;
    const isPinned = user.role === 'admin' ? Boolean(body.is_pinned) : false;

    if (!title || !content) {
      return errorJson('กรุณากรอกหัวข้อและเนื้อหาให้ครบถ้วน', 400);
    }
    if (imageUrl && imageUrl.length > 350_000) {
      return errorJson('รูปภาพมีขนาดใหญ่เกินกำหนด', 400);
    }

    const sql = getSql(env);
    const [created] = await sql`
      INSERT INTO forum_posts (
        user_id, author_name, title, content, post_type, district, image_url, is_pinned
      ) VALUES (
        ${user.id},
        ${user.name},
        ${title},
        ${content},
        ${postType},
        ${district},
        ${imageUrl},
        ${isPinned}
      )
      RETURNING *
    `;

    return json(
      { post: { ...created, likes_count: 0, comments_count: 0, liked_by_me: false } },
      201
    );
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to create post', 500);
  }
};
