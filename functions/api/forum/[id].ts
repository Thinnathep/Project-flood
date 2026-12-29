import { getSql, json, errorJson, type Env } from '../../_lib/db';
import { getSessionUser } from '../../_lib/auth';

export const onRequestGet: PagesFunction<Env> = async ({ params, request, env }) => {
  try {
    const postId = Number(params.id);
    if (!Number.isFinite(postId)) return errorJson('Invalid post id', 400);

    const user = await getSessionUser(request, env);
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
      WHERE p.id = ${postId}
      LIMIT 1
    `;
    if (posts.length === 0) return errorJson('ไม่พบโพสต์นี้', 404);

    const comments = await sql`
      SELECT *
      FROM forum_comments
      WHERE post_id = ${postId}
      ORDER BY created_at ASC
    `;

    return json({ post: posts[0], comments });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to load post', 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user) return errorJson('กรุณาเข้าสู่ระบบก่อนดำเนินการ', 401);

  try {
    const postId = Number(params.id);
    if (!Number.isFinite(postId)) return errorJson('Invalid post id', 400);

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '');
    const sql = getSql(env);

    if (action === 'like') {
      const existing = await sql`
        SELECT id FROM forum_post_likes WHERE post_id = ${postId} AND user_id = ${user.id} LIMIT 1
      `;
      let liked = false;
      if (existing.length > 0) {
        await sql`DELETE FROM forum_post_likes WHERE post_id = ${postId} AND user_id = ${user.id}`;
      } else {
        await sql`INSERT INTO forum_post_likes (post_id, user_id) VALUES (${postId}, ${user.id})`;
        liked = true;
      }
      const [cnt] = await sql`
        SELECT COUNT(*)::int AS likes_count FROM forum_post_likes WHERE post_id = ${postId}
      `;
      return json({ ok: true, liked, likes_count: cnt.likes_count });
    }

    if (action === 'comment') {
      const content = String(body.content || '').trim();
      if (!content) return errorJson('กรุณากรอกข้อความความคิดเห็น', 400);
      const [comment] = await sql`
        INSERT INTO forum_comments (post_id, user_id, author_name, content)
        VALUES (${postId}, ${user.id}, ${user.name}, ${content})
        RETURNING *
      `;
      return json({ ok: true, comment }, 201);
    }

    if (action === 'pin') {
      if (user.role !== 'admin') return errorJson('เฉพาะแอดมินเท่านั้นที่ปักหมุดได้', 403);
      const [updated] = await sql`
        UPDATE forum_posts
        SET is_pinned = NOT is_pinned, updated_at = NOW()
        WHERE id = ${postId}
        RETURNING is_pinned
      `;
      if (!updated) return errorJson('ไม่พบโพสต์นี้', 404);
      return json({ ok: true, is_pinned: updated.is_pinned });
    }

    return errorJson('Unknown action', 400);
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to process action', 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ params, request, env }) => {
  const user = await getSessionUser(request, env);
  if (!user) return errorJson('กรุณาเข้าสู่ระบบ', 401);

  try {
    const postId = Number(params.id);
    if (!Number.isFinite(postId)) return errorJson('Invalid post id', 400);

    const url = new URL(request.url);
    const commentId = url.searchParams.get('comment_id');
    const sql = getSql(env);

    if (commentId) {
      const cId = Number(commentId);
      if (user.role === 'admin') {
        await sql`DELETE FROM forum_comments WHERE id = ${cId} AND post_id = ${postId}`;
      } else {
        await sql`DELETE FROM forum_comments WHERE id = ${cId} AND post_id = ${postId} AND user_id = ${user.id}`;
      }
      return json({ ok: true });
    }

    if (user.role === 'admin') {
      await sql`DELETE FROM forum_posts WHERE id = ${postId}`;
    } else {
      await sql`DELETE FROM forum_posts WHERE id = ${postId} AND user_id = ${user.id}`;
    }
    return json({ ok: true });
  } catch (err) {
    return errorJson(err instanceof Error ? err.message : 'Failed to delete', 500);
  }
};
