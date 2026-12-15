import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AudioLines, CalendarDays, Check, ChevronDown, CircleHelp, FileText,
  LogOut, Menu, Mic2, Music2, Plus, RefreshCw, Search,
  Settings2, ShieldCheck, Upload, X, BookOpen, Radio, BarChart3, Bug,
  Eye, Heart, MessageCircle, Play, Users,
} from 'lucide-react'
import { configReady, supabase } from './supabase'

type Section = 'Posts' | 'Podcasts' | 'Events' | 'Devotions' | 'Live Service' | 'Feedback' | 'Stats' | 'Users'
type Row = Record<string, unknown> & { id: string; title?: string; status?: string }
type AdminActivity = { action: string; happenedAt: string }
type Alert = { kind: 'ok' | 'error'; message: string } | null

const sections: { name: Section; icon: typeof FileText; table: string }[] = [
  { name: 'Posts', icon: FileText, table: 'posts' },
  { name: 'Podcasts', icon: Mic2, table: 'podcasts' },
  { name: 'Events', icon: CalendarDays, table: 'events' },
  { name: 'Devotions', icon: BookOpen, table: 'devotions' },
  { name: 'Live Service', icon: Radio, table: 'live_streams' },
  { name: 'Feedback', icon: Bug, table: 'feature_requests' },
  { name: 'Stats', icon: BarChart3, table: 'content_views' },
  { name: 'Users', icon: Users, table: 'profiles' },
]

function App() {
  const [session, setSession] = useState<Awaited<ReturnType<NonNullable<typeof supabase>['auth']['getSession']>>['data']['session']>(null)
  const [section, setSection] = useState<Section>('Posts')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [alert, setAlert] = useState<Alert>(null)
  const [editor, setEditor] = useState<Row | 'new' | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [statsMode, setStatsMode] = useState<'Overview' | 'Comments'>('Overview')
  const [statsMetrics, setStatsMetrics] = useState<Row[]>([])
  const [totalUsers, setTotalUsers] = useState<number | null>(null)
  const [expandedUser, setExpandedUser] = useState<string | null>(null)
  const isAdmin = session?.user.app_metadata?.role === 'admin'
  const current = sections.find((item) => item.name === section)!
  const signOut = () => {
    if (supabase) void supabase.auth.signOut()
  }

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const load = useCallback(async () => {
    if (!supabase || !session || !isAdmin) return
    setLoading(true)
    if (section === 'Users') {
      const { data, error } = await supabase.functions.invoke('admin-user-directory')
      if (error) setAlert({ kind: 'error', message: `Could not load users: ${error.message}` })
      else setRows(((data?.users ?? []) as Row[]))
      setLoading(false)
      return
    }
    if (section === 'Stats') {
      const { data: userCount, error: countError } = await supabase.functions.invoke('admin-user-directory', { body: { mode: 'count' } })
      if (!countError) setTotalUsers(Number(userCount?.total ?? 0))
      if (statsMode === 'Comments') {
        const [posts, podcasts, postComments, podcastComments, profiles] = await Promise.all([
          supabase.from('posts').select('id,title'),
          supabase.from('podcasts').select('id,title'),
          supabase.from('post_comments').select('id,user_id,post_id,body,created_at,status').eq('status', 'published').order('created_at', { ascending: false }).limit(500),
          supabase.from('podcast_comments').select('id,user_id,podcast_id,body,created_at,status').eq('status', 'published').order('created_at', { ascending: false }).limit(500),
          supabase.from('profiles').select('id,username'),
        ])
        const postTitles = new Map((posts.data ?? []).map((row) => [row.id, row.title]))
        const podcastTitles = new Map((podcasts.data ?? []).map((row) => [row.id, row.title]))
        const people = new Map((profiles.data ?? []).map((row) => [row.id, row.username || 'Member']))
        if (posts.error || podcasts.error || postComments.error || podcastComments.error || profiles.error) {
          setAlert({ kind: 'error', message: posts.error?.message ?? podcasts.error?.message ?? postComments.error?.message ?? podcastComments.error?.message ?? profiles.error?.message ?? 'Could not load comments.' })
        }
        const comments = [
          ...(postComments.data ?? []).map((row) => ({ ...row, content: postTitles.get(row.post_id) ?? 'Post', contentType: 'Post' })),
          ...(podcastComments.data ?? []).map((row) => ({ ...row, content: podcastTitles.get(row.podcast_id) ?? 'Podcast', contentType: 'Podcast' })),
        ].map((row) => ({ ...row, userName: people.get(row.user_id) ?? 'Member' }))
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        setRows(comments as Row[])
        setLoading(false)
        return
      }
      const [posts, events, podcasts, views] = await Promise.all([
        supabase.from('posts').select('id,title,post_likes(count),post_comments(count)').eq('status', 'published'),
        supabase.from('events').select('id,title'),
        supabase.from('podcasts').select('id,title,play_count,podcast_like_counts(like_count),podcast_comments(count)').eq('status', 'published'),
        supabase.from('content_performance').select('content_type,content_id,unique_viewers'),
      ])
      const viewCounts = new Map<string, number>()
      for (const view of views.data ?? []) { viewCounts.set(`${view.content_type}:${view.content_id}`, Number(view.unique_viewers ?? 0)) }
      const audience = (kind: string, id: string) => viewCounts.get(`${kind}:${id}`) ?? 0
      const postRows = (posts.data ?? []).map((row) => ({ ...row, type: 'Post', views: audience('posts', row.id), likes: row.post_likes?.[0]?.count ?? 0, comments: row.post_comments?.[0]?.count ?? 0 }))
      const eventRows = (events.data ?? []).map((row) => ({ ...row, type: 'Event', views: audience('events', row.id), likes: 0, comments: 0 }))
      const podcastRows = (podcasts.data ?? []).map((row) => ({ ...row, type: 'Podcast', views: audience('podcasts', row.id), plays: row.play_count ?? 0, likes: row.podcast_like_counts?.[0]?.like_count ?? 0, comments: row.podcast_comments?.[0]?.count ?? 0 }))
      const metrics = [...postRows, ...eventRows, ...podcastRows] as Row[]
      setStatsMetrics(metrics)
      setRows(metrics)
      setLoading(false)
      return
    }
    const { data, error } = await supabase.from(current.table).select('*').order(
      current.table === 'events' || current.table === 'live_streams' ? 'starts_at' : current.table === 'devotions' ? 'devotion_date' : 'created_at',
      { ascending: false },
    ).limit(100)
    if (error) setAlert({ kind: 'error', message: error.message })
    else setRows((data ?? []) as Row[])
    setLoading(false)
  }, [session, isAdmin, current.table, section, statsMode])

  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => rows.filter((row) => {
    const text = Object.values(row).map((value) => typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')).join(' ').toLowerCase()
    return text.includes(search.toLowerCase())
  }), [rows, search])

  async function signIn(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setAuthBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setAlert({ kind: 'error', message: error.message })
    setAuthBusy(false)
  }

  if (!configReady || !supabase) return <SetupScreen />
  if (!session) return <SignIn email={email} password={password} setEmail={setEmail} setPassword={setPassword} onSubmit={signIn} busy={authBusy} alert={alert} />
  if (!isAdmin) return <AccessDenied email={session.user.email ?? ''} onSignOut={signOut} />

  return <div className="shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark">P</div><div><strong>PICC</strong><span>CONTENT STUDIO</span></div><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{sections.map(({ name, icon: Icon }) => <button key={name} className={`nav-item ${section === name ? 'active' : ''}`} onClick={() => { setSection(name); setMobileNav(false) }}><Icon size={18} /><span>{name}</span><ChevronDown size={14} className="nav-chevron" /></button>)}</nav>
      <div className="sidebar-bottom"><div className="secure-note"><ShieldCheck size={16} /><span>Securely connected to<br />PICC Supabase</span></div><button className="nav-item" onClick={signOut}><LogOut size={18} /><span>Sign out</span></button><div className="account"><div className="avatar">{(session.user.email ?? 'A')[0].toUpperCase()}</div><div className="account-text"><strong>{session.user.email}</strong><span>Administrator</span></div><Settings2 size={17} /></div></div>
    </aside>
    {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
    <main className="main">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button><div className="crumb">Content <span>/</span> <strong>{section}</strong></div><div className="top-actions"><span className="live-dot" /> Connected <div className="top-avatar">{(session.user.email ?? 'A')[0].toUpperCase()}</div></div></header>
      <div className="page-wrap">
        <div className="page-heading"><div><div className="eyebrow">PICC · ESAU BANDA APP</div><h1>{section}</h1><p>{section === 'Devotions' ? 'Publish today’s Rivers of Hope reading and prayer.' : section === 'Live Service' ? 'Set the featured service, artwork, date and YouTube video.' : section === 'Stats' ? 'Views, likes, comments and listens across published content.' : section === 'Feedback' ? 'Review feature requests and bug reports from app members.' : section === 'Users' ? 'Registered members and their recorded app activity.' : 'Manage the content your community sees in the mobile app.'}</p></div>{section !== 'Stats' && section !== 'Feedback' && section !== 'Users' && <button className="primary-button" onClick={() => setEditor('new')}><Plus size={17} /> New {section === 'Live Service' ? 'Service' : section.slice(0, -1)}</button>}</div>
        {section === 'Users' ? <><section className="stats-row"><Stat icon={Users} label="Total app users" value={rows.length.toLocaleString()} /></section><section className="content-card"><div className="table-toolbar"><div className="toolbar-title"><div className="tiny-icon"><Users size={16} /></div><div><strong>Members</strong><span>{filtered.length} registered users</span></div></div><div className="toolbar-actions"><label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" /></label><button className="icon-button refresh" onClick={() => void load()} aria-label="Refresh"><RefreshCw size={16} /></button></div></div>{loading ? <div className="empty-state">Loading users…</div> : <div className="table-scroll"><table><thead><tr><th>MEMBER</th><th>EMAIL</th><th>JOINED</th><th>LAST SIGN IN</th></tr></thead><tbody>{filtered.map((row) => { const activity = (row.activity ?? []) as AdminActivity[]; const open = expandedUser === row.id; return <Fragment key={row.id}><tr className="user-row" onClick={() => setExpandedUser(open ? null : row.id)}><td><div className="row-copy"><strong>{String(row.name ?? 'Member')}</strong><span>{row.username ? `@${String(row.username).replace(/^@/, '')}` : 'App member'}</span></div></td><td>{String(row.email ?? '')}</td><td>{formatDate(String(row.createdAt ?? ''))}</td><td>{row.lastSignInAt ? formatDateTime(String(row.lastSignInAt)) : 'Not signed in yet'}</td></tr>{open && <tr key={`${row.id}-activity`}><td colSpan={4}><div className="activity-list"><strong>Recent recorded activity</strong>{activity.length ? activity.map((item, index) => <div key={`${item.happenedAt}-${index}`}><span>{item.action}</span><time>{formatDateTime(item.happenedAt)}</time></div>) : <span>No content views, likes, comments, or podcast listens recorded yet.</span>}</div></td></tr>}</Fragment> })}</tbody></table></div>}</section></> : section === 'Stats' ? <><section className="stats-row studio-stats"><Stat icon={Eye} label="Unique viewers" value={statsMetrics.reduce((sum, row) => sum + Number(row.views ?? 0), 0).toLocaleString()} /><Stat icon={Heart} label="Likes" value={statsMetrics.reduce((sum, row) => sum + Number(row.likes ?? 0), 0).toLocaleString()} /><Stat icon={MessageCircle} label="Comments" value={statsMetrics.reduce((sum, row) => sum + Number(row.comments ?? 0), 0).toLocaleString()} onClick={() => setStatsMode('Comments')} /><Stat icon={Play} label="Podcast listens" value={statsMetrics.reduce((sum, row) => sum + Number(row.plays ?? 0), 0).toLocaleString()} /><Stat icon={Users} label="App users" value={(totalUsers ?? 0).toLocaleString()} onClick={() => { setSection('Users'); setSearch('') }} /></section><div className="stats-tabs"><button className={statsMode === 'Overview' ? 'selected' : ''} onClick={() => setStatsMode('Overview')}>Overview</button><button className={statsMode === 'Comments' ? 'selected' : ''} onClick={() => setStatsMode('Comments')}>Comments</button></div><section className="content-card"><div className="table-toolbar"><div className="toolbar-title"><div className="tiny-icon"><BarChart3 size={16} /></div><div><strong>{statsMode === 'Comments' ? 'Recent comments' : 'Content performance'}</strong><span>{statsMode === 'Comments' ? `${filtered.length} comments` : `${filtered.length} published items`}</span></div></div><div className="toolbar-actions"><label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search content" /></label><button className="icon-button refresh" onClick={() => void load()} aria-label="Refresh"><RefreshCw size={16} className={loading ? 'spin' : ''} /></button></div></div>{statsMode === 'Comments' ? <div className="table-scroll"><table><thead><tr><th>USER</th><th>COMMENT</th><th>ON</th><th>DATE</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td>{String(row.userName ?? 'Member')}</td><td className="comment-preview">{String(row.body ?? '')}</td><td>{String(row.contentType ?? '')}: {String(row.content ?? '')}</td><td>{formatDateTime(String(row.created_at ?? ''))}</td></tr>)}</tbody></table></div> : <div className="table-scroll"><table><thead><tr><th>CONTENT</th><th>UNIQUE VIEWERS</th><th>LIKES</th><th>COMMENTS</th><th>LISTENS</th></tr></thead><tbody>{filtered.map((row) => <tr key={`${row.type}:${row.id}`}><td><div className="row-copy"><strong>{String(row.title ?? 'Untitled')}</strong><span>{String(row.type)}</span></div></td><td>{Number(row.views ?? 0).toLocaleString()}</td><td>{Number(row.likes ?? 0).toLocaleString()}</td><td>{Number(row.comments ?? 0).toLocaleString()}</td><td>{Number(row.plays ?? 0).toLocaleString()}</td></tr>)}</tbody></table></div>}</section></> : <>
        <section className="stats-row"><Stat icon={section === 'Posts' ? FileText : section === 'Podcasts' ? AudioLines : current.icon} label={`Total ${section.toLowerCase()}`} value={rows.length} /><Stat icon={Check} label="Published" value={rows.filter((r) => r.status === 'published' || r.status === 'live' || r.status === 'scheduled').length} /><Stat icon={Music2} label={section === 'Podcasts' ? 'Total listens' : 'Drafts'} value={section === 'Podcasts' ? rows.reduce((sum, r) => sum + Number(r.play_count ?? 0), 0).toLocaleString() : rows.filter((r) => r.status === 'draft' || r.status === 'new').length} /></section>
        <section className="content-card"><div className="table-toolbar"><div className="toolbar-title"><div className="tiny-icon"><current.icon size={16} /></div><div><strong>{section === 'Devotions' ? 'Rivers of Hope devotion' : section === 'Live Service' ? 'Featured service' : section === 'Feedback' ? 'Requests and bug reports' : `All ${section}`}</strong><span>{filtered.length} items</span></div></div><div className="toolbar-actions"><label className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${section.toLowerCase()}`} /></label><button className="icon-button refresh" onClick={() => void load()} aria-label="Refresh"><RefreshCw size={16} className={loading ? 'spin' : ''} /></button></div></div>
          {alert && <div className={`alert ${alert.kind}`}>{alert.message}<button onClick={() => setAlert(null)} aria-label="Dismiss"><X size={15} /></button></div>}
          {loading ? <div className="empty-state">Loading {section.toLowerCase()}…</div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-icon"><current.icon size={23} /></div><strong>No {section.toLowerCase()} yet</strong><span>{section === 'Feedback' ? 'New user submissions will appear here.' : 'Create the first item and publish it to the app.'}</span>{section !== 'Feedback' && <button className="secondary-button" onClick={() => setEditor('new')}><Plus size={16} /> Create {section === 'Live Service' ? 'Service' : section.slice(0, -1)}</button>}</div> : <div className="table-scroll"><table><thead><tr><th>CONTENT</th><th>STATUS</th><th>{section === 'Events' || section === 'Live Service' ? 'DATE' : section === 'Podcasts' ? 'LISTENS' : section === 'Devotions' ? 'DEVOTION DATE' : section === 'Feedback' ? 'SUBMITTED' : 'UPDATED'}</th><th></th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id} onClick={() => setEditor(row)}><td><div className="content-cell"><div className="content-thumb">{section === 'Podcasts' ? <AudioLines size={17} /> : section === 'Events' ? <CalendarDays size={17} /> : section === 'Devotions' ? <BookOpen size={17} /> : section === 'Live Service' ? <Radio size={17} /> : section === 'Feedback' ? <Bug size={17} /> : <FileText size={17} />}</div><div className="row-copy"><strong>{String(row.title || 'Untitled')}</strong><span>{String(row.details || row.description || row.prayer || row.body || (row.speaker ? `By ${row.speaker}` : 'No description')).replace(/\s+/g, ' ').slice(0, 100)}</span></div></div></td><td><span className={`status status-${String(row.status ?? 'draft')}`}>{String(row.status ?? 'draft')}</span></td><td className="date-cell">{section === 'Events' || section === 'Live Service' ? formatDate(String(row.starts_at ?? '')) : section === 'Devotions' ? formatDate(String(row.devotion_date ?? '')) : section === 'Podcasts' ? `${Number(row.play_count ?? 0).toLocaleString()} listens` : formatDate(String(row.updated_at ?? row.created_at ?? ''))}</td><td><button className="row-more" aria-label="Edit item"><ChevronDown size={16} /></button></td></tr>)}</tbody></table></div>}
        </section></> }<div className="footer-note"><ShieldCheck size={14} /> Changes are saved directly to PICC Supabase and appear in the app according to publish status.</div>
      </div>
    </main>
    {editor && <Editor section={section} row={editor === 'new' ? null : editor} onClose={() => setEditor(null)} onSaved={(message) => { setEditor(null); setAlert({ kind: 'ok', message }); void load() }} onError={(message) => setAlert({ kind: 'error', message })} />}
  </div>
}

function Stat({ icon: Icon, label, value, onClick }: { icon: typeof FileText; label: string; value: string | number; onClick?: () => void }) { const content = <><div className="stat-icon"><Icon size={18} /></div><span>{label}</span><strong>{value}</strong></>; return onClick ? <button className="stat-card stat-clickable" onClick={onClick}>{content}</button> : <div className="stat-card">{content}</div> }

function SignIn({ email, password, setEmail, setPassword, onSubmit, busy, alert }: { email: string; password: string; setEmail: (v: string) => void; setPassword: (v: string) => void; onSubmit: (e: FormEvent) => void; busy: boolean; alert: Alert }) {
  return <div className="auth-screen"><div className="auth-card"><div className="brand auth-brand"><div className="brand-mark">P</div><div><strong>PICC</strong><span>CONTENT STUDIO</span></div></div><div className="eyebrow">ADMINISTRATOR ACCESS</div><h1>Welcome back</h1><p>Sign in with your PICC admin account to manage app content.</p>{alert && <div className="alert error">{alert.message}</div>}<form onSubmit={onSubmit}><label>Email address<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@piccworldwide.org" /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" /></label><button className="primary-button full-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button></form><div className="auth-help"><ShieldCheck size={15} /> Access is restricted to authorized administrators.</div></div></div>
}

function SetupScreen() { return <div className="auth-screen"><div className="auth-card"><div className="brand auth-brand"><div className="brand-mark">P</div><div><strong>PICC</strong><span>CONTENT STUDIO</span></div></div><h1>Connect Supabase</h1><p>Set the project URL and public anon key in <code>.env.local</code>, then restart the dev server.</p><pre>VITE_SUPABASE_URL=https://…supabase.co<br />VITE_SUPABASE_ANON_KEY=…</pre><div className="auth-help"><CircleHelp size={15} /> Never put the service-role key in this web app.</div></div></div> }

function AccessDenied({ email, onSignOut }: { email: string; onSignOut: () => void }) { return <div className="auth-screen"><div className="auth-card"><div className="denied-icon"><ShieldCheck size={25} /></div><h1>Admin access required</h1><p><strong>{email}</strong> is signed in but does not have the administrator role needed to manage content.</p><p>Ask a project owner to set this account’s <code>app_metadata.role</code> to <code>admin</code>, then sign in again.</p><button className="secondary-button" onClick={onSignOut}><LogOut size={16} /> Sign out</button></div></div> }

function Editor({ section, row, onClose, onSaved, onError }: { section: Section; row: Row | null; onClose: () => void; onSaved: (message: string) => void; onError: (message: string) => void }) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<Record<string, string>>(() => ({
    title: String(row?.title ?? ''), body: String(row?.body ?? ''), description: String(row?.description ?? ''),
    status: String(row?.status ?? 'draft'), speaker: String(row?.speaker ?? 'Pastor Esau Banda'),
    media_type: String(row?.media_type ?? 'audio'), audio_path: String(row?.audio_path ?? ''), artwork_path: String(row?.artwork_path ?? ''),
    youtube_url: String(row?.youtube_url ?? ''), duration_seconds: String(row?.duration_seconds ?? ''),
    category: String(row?.category ?? 'Church'), starts_at: asLocalDateTime(String(row?.starts_at ?? '')),
    ends_at: asLocalDateTime(String(row?.ends_at ?? '')), location_name: String(row?.location_name ?? 'PICC Lilongwe'),
    photo_url: String(row?.photo_url ?? ''), media_path: String(row?.media_path ?? ''),
    devotion_date: String(row?.devotion_date ?? localDateInput()), reference: String(row?.reference ?? ''), prayer: String(row?.prayer ?? ''),
    kind: String(row?.kind ?? 'bug'), details: String(row?.details ?? ''),
  }))
  const [asset, setAsset] = useState<File | null>(null)
  const [art, setArt] = useState<File | null>(null)

  function change(name: string, value: string) { setForm((previous) => ({ ...previous, [name]: value })) }

  async function uploadFile(file: File, bucket: string, prefix: string) {
    if (!supabase) throw new Error('Supabase is not configured.')
    const extension = file.name.split('.').pop()?.toLowerCase() || 'bin'
    const safeName = `${prefix}/${crypto.randomUUID()}.${extension}`
    const { error } = await supabase.storage.from(bucket).upload(safeName, file, { upsert: false, contentType: file.type })
    if (error) throw error
    return safeName
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    try {
      const values: Record<string, unknown> = { title: form.title.trim(), status: form.status }
      if (section === 'Posts') {
        if (!form.body.trim()) throw new Error('Post text is required.')
        values.body = form.body.trim()
        values.author_id = row?.author_id ?? (await supabase.auth.getUser()).data.user?.id
        values.media_path = asset ? await uploadFile(asset, 'post-media', 'posts') : form.media_path || null
        values.updated_at = new Date().toISOString()
      } else if (section === 'Podcasts') {
        values.description = form.description.trim()
        values.speaker = form.speaker.trim()
        values.media_type = 'audio'
        values.audio_path = asset ? await uploadFile(asset, 'podcast-audio', 'episodes') : form.audio_path || null
        values.artwork_path = art ? await uploadFile(art, 'podcast-artwork', 'artwork') : form.artwork_path || null
        values.duration_seconds = Number(form.duration_seconds || 0)
        values.youtube_url = form.youtube_url.trim() || null
        if (form.status === 'published' && !values.audio_path) throw new Error('Add an audio file before publishing this podcast.')
        if (form.status === 'published') values.published_at = row?.published_at ?? new Date().toISOString()
      } else if (section === 'Events') {
        if (!form.starts_at) throw new Error('Choose the event start date and time.')
        values.description = form.description.trim()
        values.category = form.category.trim() || 'Church'
        values.starts_at = new Date(form.starts_at).toISOString()
        values.ends_at = form.ends_at ? new Date(form.ends_at).toISOString() : null
        values.location_name = form.location_name.trim() || 'PICC Lilongwe'
        values.photo_url = asset ? supabase.storage.from('event-media').getPublicUrl(await uploadFile(asset, 'event-media', 'events')).data.publicUrl : form.photo_url || null
      } else if (section === 'Devotions') {
        if (!form.devotion_date || !form.reference.trim() || !form.body.trim()) throw new Error('Date, Bible reference, and devotion text are required.')
        values.devotion_date = form.devotion_date
        values.reference = form.reference.trim()
        values.body = form.body.trim()
        values.prayer = form.prayer.trim()
        values.language = 'en'
      } else if (section === 'Live Service') {
        if (!form.starts_at || !form.youtube_url.trim()) throw new Error('Choose a service date and add its YouTube link.')
        values.description = form.description.trim()
        values.youtube_url = form.youtube_url.trim()
        values.starts_at = new Date(form.starts_at).toISOString()
        values.photo_url = asset ? supabase.storage.from('event-media').getPublicUrl(await uploadFile(asset, 'event-media', 'word-encounter')).data.publicUrl : form.photo_url || null
      } else if (section === 'Feedback') {
        values.kind = form.kind
        values.details = form.details.trim()
      }
      const table = sections.find((entry) => entry.name === section)!.table
      const result = row
        ? await supabase.from(table).update(values).eq('id', row.id)
        : await supabase.from(table).insert(values)
      const { error } = result
      if (error) throw error
      onSaved(`${section.slice(0, -1)} ${form.status === 'published' ? 'published' : 'saved'} successfully.`)
    } catch (e) { onError(e instanceof Error ? e.message : 'Could not save content.') }
    finally { setSaving(false) }
  }

  async function remove() {
    if (!supabase || !row || !window.confirm(`Delete “${row.title ?? 'this item'}”? This cannot be undone.`)) return
    const table = sections.find((entry) => entry.name === section)!.table
    const { error } = await supabase.from(table).delete().eq('id', row.id)
    if (error) onError(error.message)
    else onSaved(`${section.slice(0, -1)} deleted.`)
  }

  function fileInput(label: string, accept: string, file: File | null, setFile: (file: File | null) => void, currentPath: string) {
    return <div className="field"><label>{label}</label><label className="file-drop"><Upload size={17} /><span>{file?.name ?? (currentPath ? currentPath.split('/').pop() : `Choose ${label.toLowerCase()}`)}</span><input type="file" accept={accept} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label></div>
  }

  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}><section className="editor-panel"><header><div><div className="eyebrow">{row ? 'EDIT CONTENT' : 'NEW CONTENT'}</div><h2>{row ? 'Edit' : 'Create'} {section.slice(0, -1)}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></header><form onSubmit={save}><div className="editor-body"><div className="field"><label>Title <em>*</em></label><input required value={form.title} onChange={(e) => change('title', e.target.value)} placeholder="Give this content a title" /></div>
    {section === 'Posts' ? <><div className="field"><label>Post text <em>*</em></label><textarea required rows={8} maxLength={5000} value={form.body} onChange={(e) => change('body', e.target.value)} placeholder="Write a message for the church community…" /><small>{form.body.length}/5000 characters</small></div>{fileInput('Image or video', 'image/jpeg,image/png,image/webp,video/mp4', asset, setAsset, form.media_path)}</> : section === 'Podcasts' ? <><div className="field"><label>Description</label><textarea rows={4} value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="What will listeners learn from this episode?" /></div><div className="form-grid"><div className="field"><label>Speaker</label><input value={form.speaker} onChange={(e) => change('speaker', e.target.value)} /></div><div className="field"><label>Duration (seconds)</label><input type="number" min="0" value={form.duration_seconds} onChange={(e) => change('duration_seconds', e.target.value)} /></div></div>{fileInput('Audio file', 'audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav', asset, setAsset, form.audio_path)}{fileInput('Artwork', 'image/jpeg,image/png,image/webp', art, setArt, form.artwork_path)}<div className="field"><label>Full message YouTube link (optional)</label><input type="url" value={form.youtube_url} onChange={(e) => change('youtube_url', e.target.value)} placeholder="https://youtu.be/…" /></div></> : section === 'Events' ? <><div className="field"><label>Description</label><textarea rows={4} value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="Event details" /></div><div className="form-grid"><div className="field"><label>Category</label><input value={form.category} onChange={(e) => change('category', e.target.value)} /></div><div className="field"><label>Location</label><input value={form.location_name} onChange={(e) => change('location_name', e.target.value)} /></div></div><div className="form-grid"><div className="field"><label>Starts <em>*</em></label><input type="datetime-local" required value={form.starts_at} onChange={(e) => change('starts_at', e.target.value)} /></div><div className="field"><label>Ends</label><input type="datetime-local" value={form.ends_at} onChange={(e) => change('ends_at', e.target.value)} /></div></div>{fileInput('Event artwork', 'image/jpeg,image/png,image/webp', asset, setAsset, form.photo_url)}</> : section === 'Devotions' ? <><div className="form-grid"><div className="field"><label>Devotion date <em>*</em></label><input type="date" required value={form.devotion_date} onChange={(e) => change('devotion_date', e.target.value)} /></div><div className="field"><label>Bible reference <em>*</em></label><input required value={form.reference} onChange={(e) => change('reference', e.target.value)} placeholder="2 Corinthians 5:21" /></div></div><div className="field"><label>Devotion text <em>*</em></label><textarea required rows={7} value={form.body} onChange={(e) => change('body', e.target.value)} /></div><div className="field"><label>Today’s prayer</label><textarea rows={3} value={form.prayer} onChange={(e) => change('prayer', e.target.value)} /></div></> : section === 'Live Service' ? <><div className="field"><label>Description</label><textarea rows={3} value={form.description} onChange={(e) => change('description', e.target.value)} placeholder="Service details" /></div><div className="field"><label>Service date and time <em>*</em></label><input type="datetime-local" required value={form.starts_at} onChange={(e) => change('starts_at', e.target.value)} /></div><div className="field"><label>YouTube link <em>*</em></label><input type="url" required value={form.youtube_url} onChange={(e) => change('youtube_url', e.target.value)} placeholder="https://youtu.be/…" /></div>{fileInput('Circle artwork', 'image/jpeg,image/png,image/webp', asset, setAsset, form.photo_url)}</> : <><div className="field"><label>Feedback type</label><select value={form.kind} onChange={(e) => change('kind', e.target.value)}><option value="bug">Bug report</option><option value="feature">Feature request</option></select></div><div className="field"><label>Details</label><textarea rows={7} value={form.details} onChange={(e) => change('details', e.target.value)} /></div></>}
    <div className="field"><label>{section === 'Live Service' ? 'Service status' : section === 'Feedback' ? 'Review status' : 'Visibility'}</label><select value={form.status} onChange={(e) => change('status', e.target.value)}>{section === 'Live Service' ? <><option value="draft">Draft — only admins can see it</option><option value="scheduled">Scheduled</option><option value="live">Live — visible in the app</option><option value="ended">Ended</option></> : section === 'Feedback' ? <><option value="new">New</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="closed">Closed</option></> : <><option value="draft">Draft — only admins can see it</option><option value="published">Published — visible in the app</option>{section === 'Posts' && <option value="hidden">Hidden</option>}</>}</select></div><div className="publish-hint"><ShieldCheck size={16} /><span>Published items become visible in the mobile app. Drafts stay private.</span></div></div><footer>{row && <button type="button" className="delete-button" onClick={() => void remove()}>Delete</button>}<div className="footer-right"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? 'Saving…' : section === 'Live Service' && form.status === 'scheduled' ? 'Schedule service' : form.status === 'published' || form.status === 'live' ? 'Publish content' : 'Save draft'}</button></div></footer></form></section></div>
}

function localDateInput() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` }
function formatDate(value: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) }
function formatDateTime(value: string) { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
function asLocalDateTime(value: string) { if (!value) return ''; const d = new Date(value); if (Number.isNaN(d.getTime())) return ''; return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export default App
