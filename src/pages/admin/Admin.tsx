import { useMemo, useState } from 'react'
import { BadgeCheck, Bell, CheckCircle2, Landmark, ShieldCheck, Trash2, Users } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
  StatusPill,
  Tabs,
  TextArea,
  TextInput,
} from '../../components/ui'
import { FormGrid, KeyValue, SourceNote, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, deleteDocById, listDocs, newId, updateDocById } from '../../services/db'
import { ReferenceLibrary } from '../../components/admin/ReferenceLibrary'
import { bundledReference, seedReferenceLibrary } from '../../services/reference'
import type { SeedResult } from '../../services/reference'
import { formatDate, formatNumber, timeAgo } from '../../lib/format'
import { tamilCoverage } from '../../i18n'
import type {
  AwarenessArticle,
  CommunityPost,
  EmergencyRequest,
  FarmerProfile,
  AppNotification,
  Order,
  Product,
  UserDoc,
  Voucher,
} from '../../types'

type TabId = 'overview' | 'farmers' | 'products' | 'moderation' | 'emergencies' | 'content' | 'broadcast'

const EMERGENCY_STATUS: EmergencyRequest['status'][] = [
  'submitted',
  'under-review',
  'assistance-assigned',
  'in-progress',
  'resolved',
]

export function Admin() {
  const { user } = useApp()
  if (user?.role !== 'admin') {
    return (
      <>
        <PageHeader title="Admin Console" subtitle="Restricted area." />
        <InfoNote tone="warn" title="Administrators only">
          This account does not have the administrator role. Roles are assigned server-side with custom claims and cannot
          be granted from the browser — if you believe you should have access, ask the platform team to set the claim on
          your account.
        </InfoNote>
      </>
    )
  }
  return <AdminConsole />
}

function AdminConsole() {
  const { user, toast } = useApp()
  const [tab, setTab] = useState<TabId>('overview')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [broadcast, setBroadcast] = useState({ target: 'all', title: '', body: '', link: '/app' })
  const [sending, setSending] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [seedResults, setSeedResults] = useState<SeedResult[] | null>(null)

  const state = useAsync(async () => {
    const [users, profiles, products, orders, posts, emergencies, articles, vouchers] = await Promise.all([
      listDocs<UserDoc>('users'),
      listDocs<FarmerProfile>('farmerProfiles'),
      listDocs<Product>('products'),
      listDocs<Order>('orders'),
      listDocs<CommunityPost>('communityPosts', { orderBy: [['createdAt', 'desc']] }),
      listDocs<EmergencyRequest>('emergencyRequests', { orderBy: [['createdAt', 'desc']] }),
      listDocs<AwarenessArticle>('awarenessArticles'),
      listDocs<Voucher>('vouchers'),
    ])
    return {
      users,
      profiles,
      products,
      orders,
      posts,
      emergencies,
      articles,
      vouchers: vouchers.length ? vouchers : bundledReference<Voucher>('vouchers'),
    }
  }, [])

  const farmers = state.data?.users ?? []
  const profiles = state.data?.profiles ?? []
  const products = state.data?.products ?? []
  const orders = state.data?.orders ?? []
  const posts = state.data?.posts ?? []
  const emergencies = state.data?.emergencies ?? []
  const articles = state.data?.articles ?? []
  const vouchers = state.data?.vouchers ?? []

  const reported = useMemo(() => posts.filter((post) => post.reportedBy.length > 0 || post.hidden), [posts])
  const openEmergencies = emergencies.filter((request) => request.status !== 'resolved')
  const gmv = orders.filter((order) => order.status === 'delivered').reduce((sum, order) => sum + order.goodsAmount, 0)

  const verifyFarmer = async (profile: FarmerProfile) => {
    setBusyId(profile.id)
    try {
      await updateDocById<FarmerProfile>('farmerProfiles', profile.id, {
        verificationStatus: 'verified',
        updatedAt: Date.now(),
      })
      await createDoc<AppNotification>('notifications', {
        id: newId('ntf'),
        userId: profile.uid,
        type: 'system',
        title: 'Your farmer account is verified',
        body: 'An administrator reviewed your account. Verified status is now shown on your profile.',
        link: '/app/profile',
        read: false,
        createdAt: Date.now(),
      })
      toast(`${profile.fullName} verified.`)
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not verify this farmer.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const unlistProduct = async (product: Product) => {
    setBusyId(product.id)
    try {
      await updateDocById<Product>('products', product.id, {
        availability: product.availability === 'unavailable' ? 'available' : 'unavailable',
        updatedAt: Date.now(),
      })
      await createDoc<AppNotification>('notifications', {
        id: newId('ntf'),
        userId: product.farmerId,
        type: 'system',
        title:
          product.availability === 'unavailable'
            ? 'Your listing was restored by an administrator'
            : 'A listing was unlisted by an administrator',
        body: `${product.name} (${product.productCode}) — contact the platform team if you have questions about this moderation decision.`,
        link: '/app/products',
        read: false,
        createdAt: Date.now(),
      })
      toast(product.availability === 'unavailable' ? 'Listing restored.' : 'Listing unlisted.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update this listing.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const toggleHidden = async (post: CommunityPost) => {
    setBusyId(post.id)
    try {
      await updateDocById<CommunityPost>('communityPosts', post.id, {
        hidden: !post.hidden,
        updatedAt: Date.now(),
      })
      toast(post.hidden ? 'Post restored.' : 'Post hidden from the community.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not moderate this post.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const removePost = async (post: CommunityPost) => {
    setBusyId(post.id)
    try {
      await deleteDocById('communityPosts', post.id)
      toast('Post deleted.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not delete this post.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const updateEmergency = async (request: EmergencyRequest, status: EmergencyRequest['status']) => {
    setBusyId(request.id)
    try {
      await updateDocById<EmergencyRequest>('emergencyRequests', request.id, {
        status,
        updatedAt: Date.now(),
        updates: [
          ...request.updates,
          { at: Date.now(), status, note: `Status set to ${status.replace(/-/g, ' ')} by an administrator.` },
        ],
      })
      await createDoc<AppNotification>('notifications', {
        id: newId('ntf'),
        userId: request.farmerId,
        type: 'emergency',
        title: `Emergency request ${status.replace(/-/g, ' ')}`,
        body: `Your ${request.type.toLowerCase()} request was updated to “${status.replace(/-/g, ' ')}”.`,
        link: '/app/emergency',
        read: false,
        createdAt: Date.now(),
      })
      toast('Emergency status updated.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update the request.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const togglePublished = async (article: AwarenessArticle) => {
    setBusyId(article.id)
    try {
      await updateDocById<AwarenessArticle>('awarenessArticles', article.id, {
        published: article.published === false,
      })
      toast(article.published === false ? 'Article published.' : 'Article unpublished.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update the article.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const seedReference = async () => {
    setSeeding(true)
    try {
      const results = await seedReferenceLibrary()
      setSeedResults(results)
      const added = results.reduce((sum, result) => sum + result.added, 0)
      toast(
        added
          ? `Seeded ${added} reference record(s).`
          : 'Reference library is already complete — nothing was missing.',
      )
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not seed the reference library.', 'error')
    } finally {
      setSeeding(false)
    }
  }

  const sendNotification = async (event: React.FormEvent) => {
    event.preventDefault()
    if (broadcast.title.trim().length < 4 || broadcast.body.trim().length < 8) {
      toast('Give the notification a title and a short body.', 'error')
      return
    }
    setSending(true)
    try {
      const recipients =
        broadcast.target === 'all' ? farmers : farmers.filter((farmer) => farmer.uid === broadcast.target)
      for (const farmer of recipients) {
        await createDoc<AppNotification>('notifications', {
          id: newId('ntf'),
          userId: farmer.uid,
          type: 'system',
          title: broadcast.title.trim(),
          body: broadcast.body.trim(),
          link: broadcast.link || '/app',
          read: false,
          createdAt: Date.now(),
        })
      }
      toast(`Notification sent to ${recipients.length} farmer(s).`)
      setBroadcast({ target: 'all', title: '', body: '', link: '/app' })
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not send the notification.', 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Admin Console"
        subtitle="Platform management for farmers, products, moderation, emergencies, content and announcements."
        badge={
          <Badge tone="green">
            <span style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{user?.email}</span>
          </Badge>
        }
      />

      <Tabs<TabId>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'farmers', label: 'Farmers', count: farmers.length },
          { id: 'products', label: 'Products', count: products.length },
          { id: 'moderation', label: 'Moderation', count: reported.length },
          { id: 'emergencies', label: 'Emergencies', count: openEmergencies.length },
          { id: 'content', label: 'Content', count: articles.length },
          { id: 'broadcast', label: 'Announce' },
        ]}
      />

      <div style={{ marginTop: '1rem' }}>
        {state.loading ? (
          <LoadingBlock label="Loading platform records…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : tab === 'overview' ? (
          <>
            <div className="gg-grid-stats">
              <StatCard label="Registered farmers" value={formatNumber(farmers.length)} icon={<Users size={18} />} />
              <StatCard label="Verified farmers" value={formatNumber(profiles.filter((profile) => profile.verificationStatus === 'verified').length)} icon={<BadgeCheck size={18} />} tone="green" />
              <StatCard label="Products listed" value={formatNumber(products.length)} tone="blue" />
              <StatCard label="Orders" value={formatNumber(orders.length)} />
              <StatCard label="Delivered value" value={`₹${formatNumber(gmv)}`} tone="green" />
              <StatCard label="Open emergencies" value={formatNumber(openEmergencies.length)} tone={openEmergencies.length ? 'red' : 'green'} />
              <StatCard label="Reported posts" value={formatNumber(reported.length)} tone="amber" />
              <StatCard label="Tamil coverage" value={`${tamilCoverage()}%`} tone="blue" />
            </div>
            <div style={{ marginTop: '1rem' }}>
              <SectionCard title="Platform notes">
                <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem', color: 'var(--color-muted)', display: 'grid', gap: 5 }}>
                  <li>Role checks are enforced by Firestore rules against custom claims, not by this UI.</li>
                  <li>Verifying a farmer writes the profile record and notifies the farmer — it does not grant any new capability beyond the verified badge.</li>
                  <li>Emergency requests are never marked “forwarded to an authority” unless a real integration acknowledged them.</li>
                  <li>Government scheme and awareness content are reference records; edits are logged in the audit collection when the Cloud Function is enabled.</li>
                </ul>
              </SectionCard>
            </div>
          </>
        ) : tab === 'farmers' ? (
          <SectionCard title="Registered farmers" description="Verify accounts after checking the registration details.">
            {farmers.length === 0 ? (
              <EmptyState title="No farmers yet" body="Registrations appear here once the first farmer signs up." />
            ) : (
              <div className="table-wrap">
                <table className="gg">
                  <thead>
                    <tr>
                      <th>Farmer</th>
                      <th>Farmer ID</th>
                      <th>Location</th>
                      <th>Email / phone</th>
                      <th>Profile</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {farmers.map((farmer) => {
                      const profile = profiles.find((item) => item.uid === farmer.uid)
                      return (
                        <tr key={farmer.uid}>
                          <td>
                            <strong>{farmer.fullName}</strong>
                            <div style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>joined {formatDate(farmer.createdAt)}</div>
                          </td>
                          <td>
                            <code>{farmer.farmerId}</code>
                          </td>
                          <td>{[farmer.village, farmer.district].filter(Boolean).join(', ')}</td>
                          <td>
                            <div>{farmer.email}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>{farmer.mobile}</div>
                          </td>
                          <td>{profile ? `${profile.profileCompletion}%` : '—'}</td>
                          <td>
                            <Badge tone={profile?.verificationStatus === 'verified' ? 'green' : 'amber'}>
                              {profile?.verificationStatus ?? 'no profile'}
                            </Badge>
                          </td>
                          <td>
                            {profile && profile.verificationStatus !== 'verified' ? (
                              <Button size="sm" loading={busyId === profile.id} onClick={() => verifyFarmer(profile)}>
                                Verify
                              </Button>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: 'var(--color-muted)' }}>—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        ) : tab === 'products' ? (
          <SectionCard
            title="Product listings"
            description="Every listing on the platform. Unlisting hides it from buyers without destroying the farmer's record."
          >
            {products.length === 0 ? (
              <EmptyState title="No products" body="Listings appear here as farmers publish them." />
            ) : (
              <div className="table-wrap">
                <table className="gg">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Farmer</th>
                      <th>Category</th>
                      <th>Quantity</th>
                      <th>Asking price</th>
                      <th>Availability</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => {
                      const owner = farmers.find((farmer) => farmer.uid === product.farmerId)
                      return (
                        <tr key={product.id}>
                          <td>
                            <strong>{product.name}</strong>
                            <div style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>{product.productCode}</div>
                          </td>
                          <td>{owner?.fullName ?? product.farmerId}</td>
                          <td>{product.category}</td>
                          <td>
                            {formatNumber(product.quantityAvailable)} {product.unit}
                          </td>
                          <td>
                            ₹{formatNumber(product.expectedPrice)} / {product.unit}
                          </td>
                          <td>
                            <StatusPill status={product.availability} />
                          </td>
                          <td>
                            <Button size="sm" variant="outline" loading={busyId === product.id} onClick={() => unlistProduct(product)}>
                              {product.availability === 'unavailable' ? 'Restore' : 'Unlist'}
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="hint" style={{ marginTop: 8 }}>
              Categories are a fixed, validated list shared by the app and the rules (Vegetables, Fruits, Grains,
              Pulses, Oilseeds, Spices, Flowers, Organic produce, Other agricultural products). The
              <code> productCategories</code> collection exists so display names and ordering can be edited by an
              administrator without a code change.
            </p>
          </SectionCard>
        ) : tab === 'moderation' ? (
          <SectionCard title="Reported and hidden posts" description="Hide a post from the community feed rather than deleting evidence outright.">
            {reported.length === 0 ? (
              <EmptyState title="Nothing reported" body="Reported posts appear here for review with their report count." />
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {reported.map((post) => (
                  <article key={post.id} className="card-flat" style={{ padding: '0.8rem' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{post.title}</strong>
                      <Badge tone="amber">{post.reportedBy.length} report(s)</Badge>
                      {post.hidden ? <Badge tone="red">Hidden</Badge> : null}
                      <span style={{ flex: 1 }} />
                      <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>{timeAgo(post.createdAt)}</span>
                    </div>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem' }}>{post.body}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.76rem', color: 'var(--color-muted)' }}>
                      {post.authorName} · {post.authorVillage || 'village not set'} · {post.category}
                    </p>
                    <div style={{ display: 'flex', gap: 6, marginTop: '0.5rem', flexWrap: 'wrap' }}>
                      <Button size="sm" variant="outline" loading={busyId === post.id} onClick={() => toggleHidden(post)}>
                        {post.hidden ? 'Restore post' : 'Hide post'}
                      </Button>
                      <Button size="sm" variant="danger" icon={<Trash2 size={14} aria-hidden />} onClick={() => removePost(post)}>
                        Delete
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        ) : tab === 'emergencies' ? (
          <SectionCard title="Emergency requests" description="Every request is farmer-private; only administrators and the owner can read them.">
            {emergencies.length === 0 ? (
              <EmptyState title="No requests" body="Emergency requests raised by farmers appear here." />
            ) : (
              <div style={{ display: 'grid', gap: '0.75rem' }}>
                {emergencies.map((request) => (
                  <article key={request.id} className="card-flat" style={{ padding: '0.8rem' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{request.type}</strong>
                      <StatusPill status={request.status} />
                      <Badge tone={request.routedToAuthority ? 'green' : 'grey'}>
                        {request.routedToAuthority ? 'Forwarded to authority' : 'Platform only'}
                      </Badge>
                      <span style={{ flex: 1 }} />
                      <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>{timeAgo(request.createdAt)}</span>
                    </div>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.86rem' }}>{request.description}</p>
                    <dl style={{ margin: '0.35rem 0 0' }}>
                      <KeyValue label="Farmer" value={`${request.farmerName} · ${request.contactPhone}`} />
                      <KeyValue label="Location" value={request.location || 'Not shared'} />
                    </dl>
                    <div style={{ marginTop: '0.5rem', maxWidth: 300 }}>
                      <Select
                        label="Update status"
                        value={request.status}
                        onChange={(event) => updateEmergency(request, event.target.value as EmergencyRequest['status'])}
                        options={EMERGENCY_STATUS.map((status) => ({ value: status, label: status.replace(/-/g, ' ') }))}
                      />
                    </div>
                    {busyId === request.id ? <p className="hint">Saving…</p> : null}
                  </article>
                ))}
              </div>
            )}
          </SectionCard>
        ) : tab === 'content' ? (
          <SectionCard title="Awareness content" description="Publish or unpublish articles. Unpublished items disappear from the farmer hub immediately.">
            {articles.length === 0 ? (
              <EmptyState title="No articles" body="Use the reference library below to seed the bundled articles, or add them in Firestore." />
            ) : (
              <div className="table-wrap">
                <table className="gg">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Language</th>
                      <th>Verified</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {articles.map((article) => (
                      <tr key={article.id}>
                        <td>{article.title}</td>
                        <td>{article.category}</td>
                        <td>{article.language}</td>
                        <td>{formatDate(article.lastVerified)}</td>
                        <td>
                          <Badge tone={article.published === false ? 'grey' : 'green'}>
                            {article.published === false ? 'unpublished' : 'published'}
                          </Badge>
                        </td>
                        <td>
                          <Button size="sm" variant="outline" loading={busyId === article.id} onClick={() => togglePublished(article)}>
                            {article.published === false ? 'Publish' : 'Unpublish'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="hint" style={{ marginTop: 8 }}>
              Government scheme records are curated reference data. Edit them in Firestore and confirm the{' '}
              <code>lastVerified</code> date and official link on every row — never publish a scheme without both.
            </p>

            <ReferenceLibrary results={seedResults} seeding={seeding} onSeed={seedReference} />

            <h3 style={{ fontSize: '0.95rem', marginTop: '1.2rem' }}>Vouchers</h3>
            <p className="hint" style={{ marginTop: 2 }}>
              Only verified partners with a future expiry date are shown to farmers as live offers.
            </p>
            {vouchers.length === 0 ? (
              <p className="hint">No voucher records.</p>
            ) : (
              <div className="table-wrap">
                <table className="gg">
                  <thead>
                    <tr>
                      <th>Offer</th>
                      <th>Partner</th>
                      <th>Discount</th>
                      <th>Expires</th>
                      <th>Partner status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vouchers.map((voucher) => (
                      <tr key={voucher.id}>
                        <td>{voucher.title}</td>
                        <td>{voucher.partner}</td>
                        <td>{voucher.discountPct}%</td>
                        <td>{formatDate(voucher.expiresAt)}</td>
                        <td>
                          <Badge tone={voucher.verifiedPartner ? 'green' : 'amber'}>
                            {voucher.verifiedPartner ? 'verified' : 'unverified'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        ) : (
          <SectionCard title="Publish a notification" description="Creates an in-app notification for the chosen farmers." icon={<Bell size={18} aria-hidden />}>
            <form onSubmit={sendNotification} style={{ display: 'grid', gap: '0.85rem' }}>
              <FormGrid>
                <Select
                  label="Recipients"
                  value={broadcast.target}
                  onChange={(event) => setBroadcast({ ...broadcast, target: event.target.value })}
                  options={[
                    { value: 'all', label: `All farmers (${farmers.length})` },
                    ...farmers.map((farmer) => ({ value: farmer.uid, label: `${farmer.fullName} — ${farmer.farmerId}` })),
                  ]}
                />
                <TextInput
                  label="Link (in-app path)"
                  value={broadcast.link}
                  onChange={(event) => setBroadcast({ ...broadcast, link: event.target.value })}
                  placeholder="/app/schemes"
                />
              </FormGrid>
              <TextInput
                label="Title"
                value={broadcast.title}
                onChange={(event) => setBroadcast({ ...broadcast, title: event.target.value })}
                required
              />
              <TextArea
                label="Message"
                value={broadcast.body}
                onChange={(event) => setBroadcast({ ...broadcast, body: event.target.value })}
                rows={3}
                required
              />
              <Button type="submit" loading={sending} icon={<CheckCircle2 size={16} aria-hidden />}>
                Send notification
              </Button>
            </form>
            <SourceNote source="Notifications are written to Firestore per recipient. Push, email and SMS delivery additionally require the corresponding Cloud Function provider to be configured." />
          </SectionCard>
        )}
      </div>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="warn" title="Administrator operations" icon={<ShieldCheck size={15} aria-hidden />}>
          Every action here must also be permitted by <code>firebase/firestore.rules</code>, which checks the{' '}
          <code>admin</code> custom claim. If you see permission errors, the claim is missing on this account — that is
          expected for a client-side role edit, which is never trusted.{' '}
          <Landmark size={14} aria-hidden /> Scheme records live in <code>governmentSchemes</code>.
        </InfoNote>
      </div>
    </>
  )
}
