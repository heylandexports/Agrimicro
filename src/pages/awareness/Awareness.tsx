import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Bookmark, BookmarkCheck, Download, ExternalLink, Search, Video } from 'lucide-react'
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
  SpeakButton,
  Tabs,
} from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, deleteDocById, listDocs, newId } from '../../services/db'
import { loadReferenceCollection } from '../../services/reference'
import { formatDate } from '../../lib/format'
import { AWARENESS_CATEGORIES, type AwarenessArticle } from '../../types'

interface BookmarkRow {
  id: string
  userId: string
  articleId: string
  createdAt: number
}

type TabId = 'all' | 'bookmarks'

const RECENT_KEY = 'agrigrow.recentlyViewed.v1'

export function Awareness() {
  const { uid, toast, language } = useApp()
  const [tab, setTab] = useState<TabId>('all')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<AwarenessArticle | null>(null)
  const [recentIds, setRecentIds] = useState<string[]>([])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY)
      if (raw) setRecentIds(JSON.parse(raw) as string[])
    } catch {
      /* device preference only */
    }
  }, [])

  const reference = useAsync(async () => loadReferenceCollection<AwarenessArticle>('awarenessArticles'), [])

  const bookmarks = useAsync<BookmarkRow[]>(async () => {
    if (!uid) return []
    return listDocs<BookmarkRow>('awarenessBookmarks', { where: [['userId', '==', uid]] })
  }, [uid])

  const articles = useMemo(
    () => (reference.data?.rows ?? []).filter((article) => article.published !== false),
    [reference.data],
  )
  const bookmarkedIds = new Set((bookmarks.data ?? []).map((row) => row.articleId))

  const visible = useMemo(() => {
    let rows = articles
    if (tab === 'bookmarks') rows = rows.filter((article) => bookmarkedIds.has(article.id))
    if (category) rows = rows.filter((article) => article.category === category)
    if (search.trim()) {
      const needle = search.trim().toLowerCase()
      rows = rows.filter(
        (article) =>
          article.title.toLowerCase().includes(needle) ||
          (article.titleTa ?? '').toLowerCase().includes(needle) ||
          article.summary.toLowerCase().includes(needle) ||
          article.category.toLowerCase().includes(needle),
      )
    }
    return rows
  }, [articles, bookmarkedIds, category, search, tab])

  const recent = articles.filter((article) => recentIds.includes(article.id)).slice(0, 3)

  const openArticle = (article: AwarenessArticle) => {
    setOpen(article)
    const next = [article.id, ...recentIds.filter((id) => id !== article.id)].slice(0, 12)
    setRecentIds(next)
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* storage may be blocked; the article still opens */
    }
  }

  const toggleBookmark = async (article: AwarenessArticle) => {
    if (!uid) return
    const existing = (bookmarks.data ?? []).find((row) => row.articleId === article.id)
    try {
      if (existing) {
        await deleteDocById('awarenessBookmarks', existing.id)
        toast('Removed from bookmarks.')
      } else {
        await createDoc<BookmarkRow>('awarenessBookmarks', {
          id: newId('bkm'),
          userId: uid,
          articleId: article.id,
          createdAt: Date.now(),
        })
        toast('Saved to bookmarks.')
      }
      bookmarks.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update bookmarks.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Awareness Hub"
        subtitle="Soil, water, pests and money — short, practical guides."
        badge={<Badge tone="blue">{articles.length} articles</Badge>}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: '1rem' }}>
        <Tabs<TabId>
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'All content', count: articles.length },
            { id: 'bookmarks', label: 'Bookmarks', count: bookmarkedIds.size },
          ]}
        />
        <span style={{ flex: 1 }} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search soil, water, pests, finance…" />
        <label htmlFor="awareness-category" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
          Filter by category
        </label>
        <select
          id="awareness-category"
          className="select"
          style={{ width: 'auto', minHeight: 44 }}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {AWARENESS_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      {reference.loading ? (
        <LoadingBlock label="Loading the awareness library…" />
      ) : reference.error ? (
        <ErrorBlock message={reference.error} onRetry={reference.reload} />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tab === 'bookmarks' ? 'No bookmarks yet' : 'Nothing matches this filter'}
          body={
            tab === 'bookmarks'
              ? 'Bookmark an article and it waits here for the next time you are in the field.'
              : 'Try a different category or clear the search.'
          }
          icon={<BookOpen size={20} />}
        />
      ) : (
        <div className="gg-grid">
          {visible.map((article) => (
            <article key={article.id} className="card" style={{ padding: '0.9rem', display: 'grid', gap: '0.45rem' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <Badge tone="blue">{article.category}</Badge>
                <Badge tone="grey">{article.mediaType}</Badge>
                <Badge tone="grey">{article.readMinutes} min</Badge>
              </div>
              <h3 style={{ margin: 0, fontSize: '0.98rem' }}>{language === 'ta' && article.titleTa ? article.titleTa : article.title}</h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-muted)' }}>{article.summary}</p>
              <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--color-muted)' }}>
                {article.author} · published {formatDate(article.publishedAt)} · last verified {formatDate(article.lastVerified)}
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Button size="sm" variant="outline" onClick={() => openArticle(article)}>
                  Read
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={bookmarkedIds.has(article.id) ? <BookmarkCheck size={15} aria-hidden /> : <Bookmark size={15} aria-hidden />}
                  onClick={() => toggleBookmark(article)}
                >
                  {bookmarkedIds.has(article.id) ? 'Saved' : 'Bookmark'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {recent.length ? (
        <div style={{ marginTop: '1rem' }}>
          <SectionCard title="Recently viewed" description="On this device only.">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {recent.map((article) => (
                <Button key={article.id} size="sm" variant="outline" onClick={() => openArticle(article)}>
                  {article.title}
                </Button>
              ))}
            </div>
          </SectionCard>
        </div>
      ) : null}

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="Content is published by administrators">
          Published by administrators, so a wrong number is fixed in one place. Spot an outdated rule? Report it in the
          farmer community.
        </InfoNote>
      </div>

      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open ? (language === 'ta' && open.titleTa ? open.titleTa : open.title) : ''} size="lg">
        {open ? (
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <Badge tone="blue">{open.category}</Badge>
              <Badge tone="grey">{open.readMinutes} min read</Badge>
              <span style={{ flex: 1 }} />
              <SpeakButton text={[open.title, open.summary, ...open.body].join('. ')} label="Read aloud" />
            </div>

            {open.videoUrl ? (
              <a className="btn btn-outline btn-sm" href={open.videoUrl} target="_blank" rel="noreferrer noopener">
                <Video size={15} aria-hidden />
                Watch the video
              </a>
            ) : null}

            <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600 }}>{open.summary}</p>
            <div style={{ display: 'grid', gap: '0.55rem' }}>
              {open.body.map((paragraph, index) => (
                <p key={index} style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.65 }}>
                  {paragraph}
                </p>
              ))}
            </div>

            {open.downloadable?.length ? (
              <div>
                <p style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem' }}>Downloadable material</p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  {open.downloadable.map((item) => (
                    <span key={item.label} className="badge badge-grey">
                      <Download size={13} aria-hidden />
                      {item.label} ({item.format})
                    </span>
                  ))}
                </div>
                <p className="hint" style={{ marginTop: 4 }}>
                  Attached by administrators. Where no file is attached, the label shows without a link.
                </p>
              </div>
            ) : null}

            <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--color-muted)' }}>
              {open.author} · last verified {formatDate(open.lastVerified)} ·{' '}
              <a href="https://agritech.tnau.ac.in/" target="_blank" rel="noreferrer noopener" style={{ fontWeight: 700 }}>
                TNAU advisory <ExternalLink size={12} aria-hidden />
              </a>
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  )
}
