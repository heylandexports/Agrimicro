import { useMemo, useState } from 'react'
import { Flag, Heart, MessageCircle, MessageSquarePlus, Plus, Search, UserPlus, Users } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  Modal,
  PageHeader,
  SearchInput,
  SectionCard,
  Select,
  TextArea,
  TextInput,
  Tabs,
} from '../../components/ui'
import { FormGrid, ImagePicker } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, deleteDocById, listDocs, newId, updateDocById } from '../../services/db'
import { formatDateTime, timeAgo } from '../../lib/format'
import {
  COMMUNITY_CATEGORIES,
  type CommunityCategory,
  type CommunityComment,
  type CommunityPost,
} from '../../types'

interface FollowRow {
  id: string
  followerId: string
  followingId: string
  createdAt: number
}

type SortMode = 'recent' | 'popular'

export function Community() {
  const { uid, user, profile, toast, saveUser } = useApp()

  const [sort, setSort] = useState<SortMode>('recent')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [commentPost, setCommentPost] = useState<CommunityPost | null>(null)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState({
    title: '',
    category: 'Crop cultivation' as CommunityCategory,
    body: '',
    images: [] as string[],
  })

  const postsState = useAsync<CommunityPost[]>(async () => {
    return listDocs<CommunityPost>('communityPosts', { orderBy: [['createdAt', 'desc']] })
  }, [])

  const followsState = useAsync<FollowRow[]>(async () => {
    if (!uid) return []
    return listDocs<FollowRow>('communityFollows', { where: [['followerId', '==', uid]] })
  }, [uid])

  const posts = (postsState.data ?? []).filter((post) => !post.hidden)
  const blocked = user?.blockedUsers ?? []
  const following = new Set((followsState.data ?? []).map((row) => row.followingId))

  const visible = useMemo(() => {
    let rows = posts.filter((post) => !blocked.includes(post.authorId))
    if (category) rows = rows.filter((post) => post.category === category)
    if (search.trim()) {
      const needle = search.trim().toLowerCase()
      rows = rows.filter(
        (post) =>
          post.title.toLowerCase().includes(needle) ||
          post.body.toLowerCase().includes(needle) ||
          post.authorName.toLowerCase().includes(needle),
      )
    }
    if (sort === 'popular') rows = [...rows].sort((a, b) => b.likes.length + b.commentCount - (a.likes.length + a.commentCount))
    return rows
  }, [blocked, category, posts, search, sort])

  const createPost = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!uid) return
    if (draft.title.trim().length < 6) {
      toast('Give your post a clear title of at least 6 characters.', 'error')
      return
    }
    if (draft.body.trim().length < 15) {
      toast('Add a little more detail so other farmers can answer usefully.', 'error')
      return
    }
    setCreating(true)
    try {
      const now = Date.now()
      const post: CommunityPost = {
        id: newId('post'),
        authorId: uid,
        authorName: profile?.fullName || user?.fullName || 'Farmer',
        authorVillage: profile?.farmLocation?.village || user?.village || '',
        category: draft.category,
        title: draft.title.trim(),
        body: draft.body.trim(),
        images: draft.images,
        likes: [],
        commentCount: 0,
        reportedBy: [],
        hidden: false,
        createdAt: now,
        updatedAt: now,
      }
      await createDoc<CommunityPost>('communityPosts', post)
      toast('Posted to the farmer community.')
      setComposerOpen(false)
      setDraft({ title: '', category: 'Crop cultivation', body: '', images: [] })
      postsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not publish your post.', 'error')
    } finally {
      setCreating(false)
    }
  }

  const toggleLike = async (post: CommunityPost) => {
    if (!uid) return
    const likes = post.likes.includes(uid) ? post.likes.filter((id) => id !== uid) : [...post.likes, uid]
    try {
      await updateDocById<CommunityPost>('communityPosts', post.id, { likes, updatedAt: Date.now() })
      postsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update the like.', 'error')
    }
  }

  const report = async (post: CommunityPost) => {
    if (!uid) return
    if (post.reportedBy.includes(uid)) {
      toast('You already reported this post. A moderator will review it.', 'info')
      return
    }
    try {
      await updateDocById<CommunityPost>('communityPosts', post.id, {
        reportedBy: [...post.reportedBy, uid],
        updatedAt: Date.now(),
      })
      toast('Reported. A moderator will review this post.')
      postsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not report this post.', 'error')
    }
  }

  const remove = async (post: CommunityPost) => {
    try {
      await deleteDocById('communityPosts', post.id)
      toast('Post deleted.')
      postsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not delete this post.', 'error')
    }
  }

  const toggleFollow = async (authorId: string) => {
    if (!uid || authorId === uid) return
    const existing = (followsState.data ?? []).find((row) => row.followingId === authorId)
    try {
      if (existing) {
        await deleteDocById('communityFollows', existing.id)
        toast('Unfollowed.')
      } else {
        await createDoc<FollowRow>('communityFollows', {
          id: newId('flw'),
          followerId: uid,
          followingId: authorId,
          createdAt: Date.now(),
        })
        toast('Following this farmer.')
      }
      followsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update following.', 'error')
    }
  }

  const blockAuthor = async (authorId: string) => {
    if (!uid || authorId === uid) return
    try {
      await saveUser({ blockedUsers: Array.from(new Set([...(user?.blockedUsers ?? []), authorId])) })
      toast('You will no longer see posts from this farmer.')
      postsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not block this farmer.', 'error')
    }
  }

  const nearbyFarmers = useMemo(() => {
    const district = profile?.farmLocation?.district
    const map = new Map<string, { id: string; name: string; village: string; posts: number }>()
    for (const post of posts) {
      if (post.authorId === uid) continue
      if (district && post.authorVillage && post.authorVillage === profile?.farmLocation?.village) {
        const existing = map.get(post.authorId)
        if (existing) existing.posts += 1
        else map.set(post.authorId, { id: post.authorId, name: post.authorName, village: post.authorVillage, posts: 1 })
      }
    }
    return Array.from(map.values())
  }, [posts, profile?.farmLocation?.district, profile?.farmLocation?.village, uid])

  return (
    <>
      <PageHeader
        title="Farmer Community"
        subtitle="Ask, answer and share. Your phone number and address are never shown."
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={() => setComposerOpen(true)}>
            New post
          </Button>
        }
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: '1rem' }}>
        <Tabs<SortMode>
          active={sort}
          onChange={setSort}
          tabs={[
            { id: 'recent', label: 'Recent' },
            { id: 'popular', label: 'Most discussed' },
          ]}
        />
        <span style={{ flex: 1 }} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search discussions and questions" />
        <label htmlFor="community-category" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
          Filter by category
        </label>
        <select
          id="community-category"
          className="select"
          style={{ width: 'auto', minHeight: 44 }}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {COMMUNITY_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <SectionCard title="Discussions" icon={<Users size={18} aria-hidden />}>
        {postsState.loading ? (
          <LoadingBlock label="Loading community posts…" />
        ) : postsState.error ? (
          <ErrorBlock message={postsState.error} onRetry={postsState.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            title={posts.length ? 'No posts match this filter' : 'No discussions yet'}
            body={
              posts.length
                ? 'Try another category or clear the search.'
                : 'Start the first thread — a question about a pest you cannot identify is a good place to begin.'
            }
            icon={<Search size={20} />}
            action={<Button onClick={() => setComposerOpen(true)}>Write the first post</Button>}
          />
        ) : (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {visible.map((post) => {
              const liked = uid ? post.likes.includes(uid) : false
              const mine = post.authorId === uid
              return (
                <article key={post.id} className="card-flat" style={{ padding: '0.85rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <span
                      aria-hidden
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 999,
                        background: 'var(--color-mint)',
                        color: 'var(--color-primary-ink)',
                        display: 'grid',
                        placeItems: 'center',
                        fontWeight: 800,
                        fontSize: '0.82rem',
                      }}
                    >
                      {post.authorName.trim().charAt(0).toUpperCase() || 'F'}
                    </span>
                    <div style={{ flex: '1 1 180px' }}>
                      <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>{post.authorName}</p>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                        {post.authorVillage || 'Village not set'} · {timeAgo(post.createdAt)}
                      </p>
                    </div>
                    <Badge tone="blue">{post.category}</Badge>
                    {post.reportedBy.length ? <Badge tone="amber">Reported ×{post.reportedBy.length}</Badge> : null}
                  </div>

                  <h3 style={{ margin: '0.6rem 0 0.2rem', fontSize: '1rem', overflowWrap: 'anywhere' }}>{post.title}</h3>
                  <p style={{ margin: 0, fontSize: '0.88rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{post.body}</p>

                  {post.images.length ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: '0.55rem' }}>
                      {post.images.map((image, index) => (
                        <img
                          key={`${post.id}_img_${index}`}
                          src={image}
                          alt={`Photo shared by ${post.authorName}, ${index + 1}`}
                          style={{ width: 110, height: 88, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--color-line)' }}
                        />
                      ))}
                    </div>
                  ) : null}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: '0.65rem', alignItems: 'center' }}>
                    <Button
                      size="sm"
                      variant={liked ? 'accent' : 'outline'}
                      icon={<Heart size={15} aria-hidden />}
                      onClick={() => toggleLike(post)}
                    >
                      {post.likes.length}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<MessageCircle size={15} aria-hidden />}
                      onClick={() => setCommentPost(post)}
                    >
                      {post.commentCount} comments
                    </Button>
                    {!mine ? (
                      <Button size="sm" variant="outline" icon={<UserPlus size={15} aria-hidden />} onClick={() => toggleFollow(post.authorId)}>
                        {following.has(post.authorId) ? 'Following' : 'Follow'}
                      </Button>
                    ) : null}
                    <span style={{ flex: 1 }} />
                    {!mine ? (
                      <>
                        <Button size="sm" variant="ghost" icon={<Flag size={14} aria-hidden />} onClick={() => report(post)}>
                          Report
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => blockAuthor(post.authorId)}>
                          Block author
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="danger" onClick={() => remove(post)}>
                        Delete
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </SectionCard>

      {nearbyFarmers.length ? (
        <div style={{ marginTop: '1rem' }}>
          <SectionCard title="Farmers near you" description="Authors from your village." icon={<Users size={18} aria-hidden />}>
            <div style={{ display: 'grid', gap: 6 }}>
              {nearbyFarmers.map((farmer) => (
                <div key={farmer.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ flex: '1 1 160px', fontSize: '0.88rem', fontWeight: 600 }}>
                    {farmer.name} · {farmer.village} · {farmer.posts} post(s)
                  </span>
                  <Button size="sm" variant="outline" onClick={() => toggleFollow(farmer.id)}>
                    {following.has(farmer.id) ? 'Following' : 'Follow'}
                  </Button>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      ) : null}

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="warn" title="Moderation and safety">
          Reported posts are reviewed. Blocking hides a farmer from your feed only. Never post phone numbers, bank details
          or ID numbers. Treat pesticide advice here as a starting point, not a prescription.
        </InfoNote>
      </div>

      {/* Composer */}
      <Modal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        title="Share with the community"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setComposerOpen(false)}>
              Cancel
            </Button>
            <Button form="community-form" type="submit" loading={creating}>
              Publish post
            </Button>
          </>
        }
      >
        <form id="community-form" onSubmit={createPost} style={{ display: 'grid', gap: '0.85rem' }} noValidate>
          <TextInput
            label="Title"
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="e.g. White spots on brinjal leaves after rain — what is this?"
            required
          />
          <Select
            label="Category"
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value as CommunityCategory })}
            options={COMMUNITY_CATEGORIES}
          />
          <TextArea
            label="Details"
            value={draft.body}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
            rows={5}
            placeholder="Crop, stage, what you applied so far, and what you are seeing in the field."
            required
          />
          <ImagePicker
            label="Photos"
            urls={draft.images}
            onChange={(images) => setDraft({ ...draft, images })}
            folder="community"
            max={3}
          />
          <FormGrid columns={1}>
            <InfoNote tone="info">
              Your name and village are shown with the post. Phone number, address and farmer ID are not.
            </InfoNote>
          </FormGrid>
        </form>
      </Modal>

      <CommentsModal
        post={commentPost}
        onClose={() => {
          setCommentPost(null)
          postsState.reload()
        }}
      />
    </>
  )
}

function CommentsModal({ post, onClose }: { post: CommunityPost | null; onClose: () => void }) {
  const { uid, profile, user, toast } = useApp()
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)

  const comments = useAsync<CommunityComment[]>(async () => {
    if (!post) return []
    return listDocs<CommunityComment>('communityComments', {
      where: [['postId', '==', post.id]],
      orderBy: [['createdAt', 'asc']],
    })
  }, [post?.id])

  const add = async () => {
    if (!post || !uid) return
    if (body.trim().length < 3) {
      toast('Write a little more before posting.', 'error')
      return
    }
    setSaving(true)
    try {
      await createDoc<CommunityComment>('communityComments', {
        id: newId('cmt'),
        postId: post.id,
        authorId: uid,
        authorName: profile?.fullName || user?.fullName || 'Farmer',
        body: body.trim(),
        likes: [],
        createdAt: Date.now(),
      })
      await updateDocById<CommunityPost>('communityPosts', post.id, {
        commentCount: post.commentCount + 1,
        updatedAt: Date.now(),
      })
      setBody('')
      comments.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not post your comment.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const accept = async (comment: CommunityComment) => {
    if (!post || post.authorId !== uid) return
    try {
      await updateDocById<CommunityPost>('communityPosts', post.id, {
        answersAccepted: comment.id,
        updatedAt: Date.now(),
      })
      toast('Marked as the accepted answer.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not mark the answer.', 'error')
    }
  }

  return (
    <Modal open={Boolean(post)} onClose={onClose} title={post ? post.title : 'Comments'} size="lg">
      {post ? (
        <div style={{ display: 'grid', gap: '0.9rem' }}>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            {post.authorName} · {formatDateTime(post.createdAt)}
          </p>

          {comments.loading ? (
            <LoadingBlock label="Loading comments…" />
          ) : (comments.data?.length ?? 0) === 0 ? (
            <p className="hint" style={{ margin: 0 }}>No answers yet. If you know this crop, a short reply helps more than a long one.</p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.6rem' }}>
              {comments.data?.map((comment) => (
                <li
                  key={comment.id}
                  style={{
                    border: `1px solid ${post.answersAccepted === comment.id ? 'var(--color-primary-ink)' : 'var(--color-line)'}`,
                    background: post.answersAccepted === comment.id ? 'var(--color-mint)' : '#fff',
                    borderRadius: 10,
                    padding: '0.6rem 0.7rem',
                  }}
                >
                  <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 700 }}>
                    {comment.authorName} · {timeAgo(comment.createdAt)}
                    {post.answersAccepted === comment.id ? <Badge tone="green"> Accepted answer</Badge> : null}
                  </p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment.body}</p>
                  {post.authorId === uid && post.answersAccepted !== comment.id && comment.authorId !== uid ? (
                    <Button size="sm" variant="ghost" onClick={() => accept(comment)}>
                      Mark as accepted answer
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          <TextArea
            label="Your answer or follow-up"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={3}
            placeholder="What did you do that worked? Mention quantity and timing if you can."
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={add} loading={saving} icon={<MessageSquarePlus size={16} aria-hidden />}>
              Post comment
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
