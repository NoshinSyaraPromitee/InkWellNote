import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useVault, createNote, getNote, patchNote, addFile, updateFileMeta, today, uid, vaultExists, isUnlocked, lock, flush } from './lib/db'
import { niceDay, plain } from './lib/text'
import { openPdf, pdfText } from './lib/pdf'
import { ocrImage } from './lib/ocr'
import { loader } from './lib/loader'
import { cleanTitle, safeUrl, str } from './lib/safe'
import { TEMPLATES } from './lib/templates'
import { THEMES, migrateTheme } from './lib/themes'
import { Background } from './components/Decor'
import { Header, BottomBar, NoteGrid, NoteList, EmptyState, TemplatePicker, ViewToggle } from './components/Shell'
import NoteView from './components/NoteView'
import { nextPage } from './components/DocEditor'
import { GraphView, TasksView, CalendarView, SearchView } from './components/Views'
import { SettingsView } from './components/Misc'
import QuickCapture from './components/QuickCapture'
import { penState } from './components/Ink'
import { recording } from './components/Media'
import { agreed, termsAreNew } from './components/LockGate'
import Gate from './components/Gate'
import Toasts from './components/Toasts'
import { problem } from './lib/toast'
import PaperLoader from './components/PaperLoader'
import PopScore from './components/PopScore'

const NoteGallery = lazy(() => import('./components/NoteGallery'))
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

const DEFAULTS = { theme: 'library', mode: 'light', penOnly: false, userName: '', homeView: 'gallery', autoLock: 5, lockOnHide: false, blurOnHide: true, splash: true, liveBg: true }
const loadSettings = () => {
  try { const s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('inkwell-settings')) }; return { ...s, theme: migrateTheme(s.theme), autoLock: Number.isFinite(+s.autoLock) ? +s.autoLock : 5 } }
  catch { return DEFAULTS }
}

/* Read what Android's share sheet / app shortcuts sent us, then clean the address bar. */
function readEntry() {
  const u = new URL(location.href), p = u.searchParams
  const out = { share: null, action: p.get('new') }
  if (u.pathname === '/share' || p.get('url') || p.get('text')) {
    const text = str(p.get('text') || '', 5000)
    const url = safeUrl(p.get('url') || (text.match(/https?:\/\/\S+/) || [])[0] || '')
    out.share = { title: str(p.get('title') || 'Web clip', 200).replace(/[\r\n]+/g, ' '), text: url ? text.replace(p.get('url') || url, '').trim() : text, url }
  }
  if ([...p.keys()].length || u.pathname !== '/') history.replaceState(null, '', '/')
  return out
}

class GalleryBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export default function App() {
  const [settings, setSettingsRaw] = useState(loadSettings)
  const setSettings = s => { setSettingsRaw(s); try { localStorage.setItem('inkwell-settings', JSON.stringify(s)) } catch { /* ignore */ } }
  const [hasVault, setHasVault] = useState(null)
  const [unlocked, setUnlocked] = useState(isUnlocked())
  const [introDone, setIntroDone] = useState(reduce || settings.splash === false)
  const [leaving, setLeaving] = useState(false)
  const [warning, setWarning] = useState('')
  useEffect(() => { const on = e => setWarning(e.detail); addEventListener('inkwell-warning', on); return () => removeEventListener('inkwell-warning', on) }, [])
  const entry = useRef(null)
  if (!entry.current) entry.current = readEntry()

  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])
  useEffect(() => { vaultExists().then(setHasVault).catch(() => setHasVault(false)) }, [])
  useEffect(() => { if (!introDone) { const t = setTimeout(() => setIntroDone(true), 1300); return () => clearTimeout(t) } }, [introDone])

  const lockNow = async () => {
    await recording.stop?.()                                             // end and keep a running recording first
    dispatchEvent(new Event('inkwell-flush'))
    await flush()
    lock(); setLeaving(false); setUnlocked(false); setHasVault(true)
  }
  const [news, setNews] = useState(false)
  const onUnlocked = () => { setNews(termsAreNew()); setUnlocked(true); setLeaving(true); setTimeout(() => setLeaving(false), reduce ? 0 : 900) }

  // auto-lock after inactivity, and (optionally) when the app goes to the background
  useEffect(() => {
    if (!unlocked) return
    let lastActive = Date.now(), hiddenAt = 0
    const poke = () => { lastActive = Date.now() }
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    evs.forEach(e => addEventListener(e, poke, { passive: true }))
    const iv = setInterval(() => { if (settings.autoLock > 0 && !recording.on && Date.now() - lastActive > settings.autoLock * 60000) lockNow() }, 10000)
    const vis = () => {
      document.documentElement.classList.toggle('privacy-blur', document.hidden && settings.blurOnHide)
      if (document.hidden) { hiddenAt = Date.now(); dispatchEvent(new CustomEvent('inkwell-flush', { detail: 'hidden' })); if (settings.lockOnHide && !recording.on) lockNow() }      // Android may close a hidden app at any moment
      else if (hiddenAt && !recording.on && settings.autoLock > 0 && Date.now() - hiddenAt > settings.autoLock * 60000) lockNow()
    }
    document.addEventListener('visibilitychange', vis)
    return () => { evs.forEach(e => removeEventListener(e, poke)); clearInterval(iv); document.removeEventListener('visibilitychange', vis) }
    // eslint-disable-next-line
  }, [unlocked, settings.autoLock, settings.lockOnHide, settings.blurOnHide])

  const showGate = !unlocked || leaving
  // one live scene for the whole app: it starts on the lock screen and keeps running after you unlock
  return <>
    <div className={`stage theme-${settings.theme} mode-${settings.mode}`}>
      <Background theme={settings.theme} mode={settings.mode} motion={settings.liveBg !== false} />
    </div>
    {unlocked && <Toasts />}
    {unlocked && <Main settings={settings} setSettings={setSettings} lockNow={lockNow} entry={entry} />}
    {showGate && <Gate theme={settings.theme} mode={settings.mode} hasVault={hasVault} intro={!reduce && settings.splash !== false}
      ready={introDone} leaving={unlocked && leaving} onUnlocked={onUnlocked} />}
    {unlocked && news && <div className="warn-banner news" role="status"><span>The <a href="/privacy.html#terms" target="_blank" rel="noopener">Terms and conditions</a> and <a href="/privacy.html#privacy" target="_blank" rel="noopener">Privacy policy</a> were updated. By continuing you accept them.</span><button onClick={() => { agreed(); setNews(false) }}>OK</button></div>}
    {warning && <div className="warn-banner" role="alert"><span>{warning}</span><button onClick={() => setWarning('')} aria-label="Dismiss">OK</button></div>}
    <PaperLoader />
    <PopScore />
  </>
}

function Main({ settings, setSettings, lockNow, entry }) {
  const [day, setDay] = useState(today)                                    // a new day starts: dates, due tasks and the quote follow by themselves
  useEffect(() => { const f = () => setDay(today()), iv = setInterval(f, 30000); document.addEventListener('visibilitychange', f); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', f) } }, [])
  const [view, setView] = useState('home')
  const [filter, setFilter] = useState({ kind: 'all' })
  const [noteId, setNoteId] = useState(null)
  const [q, setQ] = useState('')
  const [picker, setPicker] = useState(false)
  const [quick, setQuick] = useState(null)
  const [menu, setMenu] = useState(false)
  const pdfInput = useRef(null), scanInput = useRef(null)
  const vault = useVault()
  const notebooks = vault.notebooks
  const notes = useMemo(() => vault.notes.filter(n => !n.trashed), [vault.notes])
  const trash = useMemo(() => vault.notes.filter(n => n.trashed), [vault.notes])
  const theme = settings.theme
  const split = THEMES[theme].split
  const homeView = settings.homeView === 'list' ? 'list' : 'gallery'
  const [sel, setSelIds] = useState(null)                                 // ids ticked in the list, null = not selecting
  const setSel = s => { if (s && view === 'note') closeNote(); setSelIds(s) }
  useEffect(() => setSelIds(null), [filter, homeView, theme])

  useEffect(() => { penState.only = !!settings.penOnly }, [settings.penOnly])

  const open = id => { setNoteId(id); setView('note'); setMenu(false); history.pushState({ id }, '') }
  const closeNote = () => history.back()
  useEffect(() => {
    const onPop = e => { if (e.state?.id) { setNoteId(e.state.id); setView('note') } else { setNoteId(null); setView('home') } }
    if (history.state?.id) history.replaceState(null, '')               // left over from before the app locked; Back would seem dead
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  const make = async (type, extra = {}) => {
    const nbId = filter.kind === 'notebook' ? filter.value : null
    const n = await createNote(type, { notebookId: nbId, ...extra })
    open(n.id); return n
  }
  const openTitle = title => {
    const n = notes.find(x => x.title.trim().toLowerCase() === title.trim().toLowerCase())
    if (n) open(n.id)
    else if (confirm(`Create note "${title.slice(0, 120)}"?`)) make('doc', { title: title.slice(0, 300) })
  }
  const quickSave = async (text, strokes = [], pad) => {
    setQuick(null)
    const body = text.slice(0, 20000).replace(/(\n?- \[ \] ?)+$/, '').trimEnd()
    if (!body && !strokes.length) return
    const first = plain(body.split('\n').find(l => plain(l)) || '').slice(0, 50), title = first || 'Quick note'
    const down = body ? body.split('\n').reduce((a, l) => a + Math.ceil((l.length + 1) / (pad ? pad.w / 11 : 60)) * 40, 40) : 0      // ink goes below any typed text
    const n = await createNote('doc', { title, body, tags: ['quick'], ...(strokes.length && { ink: { paper: 'lines', w: pad.w, strokes: strokes.map(s => ({ ...s, pts: s.pts.map(([x, y, p]) => [x, y + down, p]) })) } }) })
    if (!strokes.length) return
    // saved already; now read it quietly so the note gets a real title and can be found by search
    const read = await import('./lib/ocr').then(m => m.recognizeStrokes(strokes)).then(t => t.trim(), () => '')
    if (read) patchNote(n.id, { ocrText: read, ...(!first && getNote(n.id)?.title === title && { title: plain(read.split('\n')[0]).slice(0, 50) }) })
  }

  // share target + home-screen shortcuts (handled once, after unlocking)
  useEffect(() => {
    const e = entry.current; if (!e) return
    entry.current = { share: null, action: null }
    if (e.share) {
      const { title, text, url } = e.share
      const body = `> ${(text || title).replace(/\n/g, '\n> ')}\n\n${url ? `Source: <${url}>\n\n` : ''}Clipped ${new Date().toLocaleString()}`
      createNote('doc', { title: 'Clip: ' + title, body, tags: ['clip'] }).then(n => open(n.id))
    }
    if (e.action === 'quick') setQuick({})
    if (e.action === 'checklist') setQuick({ checklist: true })
    if (e.action === 'ink') { nextPage.draw = true; make('doc', { title: 'Ink, ' + niceDay(today()) }) }
  }, []) // eslint-disable-line

  useEffect(() => {
    const k = e => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); setQuick({}) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])

  const pick = t => {
    setPicker(false)
    if (t.type === 'pdf') return pdfInput.current.click()
    if (t.type === 'scan') return scanInput.current.click()
    make(t.type, t.make ? t.make() : {})
  }
  const importPdf = file => loader.run('Opening your PDF', async () => {
    const doc = await openPdf(file), text = await pdfText(doc)             // opened before saving, so a broken or locked PDF leaves nothing behind
    const id = uid(), f = await addFile(id, file, file.name)
    await createNote('pdf', { id, title: file.name.replace(/\.pdf$/i, '').slice(0, 200), pdf: { fileId: f.id, pages: doc.numPages, text, ann: {} }, tags: ['pdf'] })
    open(id)
  }).catch(e => problem('Could not import PDF: ' + e.message))
  const importScan = file => loader.run('Scanning your page', async () => {
    if (!file.type.startsWith('image/')) throw new Error('That file is not an image.')
    const id = uid(), f = await addFile(id, file, 'scan-' + today())
    const text = await ocrImage(file).catch(() => '')
    await updateFileMeta(f.id, { text })
    await createNote('doc', { id, title: 'Scan, ' + niceDay(today()), body: `![[file:${f.id}|scan]]\n\n**Scanned text:**\n${text}`, ocrText: text, tags: ['scan'] })
    open(id)
  }).catch(e => problem('Scan failed: ' + e.message))

  const tagCounts = useMemo(() => {
    const c = {}; notes.forEach(n => (n.tags || []).forEach(t => { c[t] = (c[t] || 0) + 1 }))
    return Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]))
  }, [notes])
  const counts = { all: notes.length, pinned: notes.filter(n => n.pinned).length, trash: trash.length }
  const filtered = useMemo(() => {
    if (filter.kind === 'trash') return trash
    if (filter.kind === 'notebook') {
      const ids = new Set([filter.value]); let grew = true
      while (grew) { grew = false; notebooks.forEach(b => { if (ids.has(b.parentId) && !ids.has(b.id)) { ids.add(b.id); grew = true } }) }
      return notes.filter(n => ids.has(n.notebookId))
    }
    if (filter.kind === 'tag') return notes.filter(n => (n.tags || []).includes(filter.value))
    if (filter.kind === 'pinned') return notes.filter(n => n.pinned)
    if (filter.kind === 'recent') return notes.slice(0, 20)
    return [...notes].sort((a, b) => b.pinned - a.pinned)
  }, [notes, trash, filter, notebooks])
  const nav = THEMES[theme].nav
  const gridTitle = filter.kind === 'notebook' ? notebooks.find(b => b.id === filter.value)?.name
    : filter.kind === 'tag' ? '#' + filter.value : filter.kind === 'pinned' ? nav.pinned[0] : filter.kind === 'recent' ? nav.drafts[0]
    : filter.kind === 'trash' ? nav.trash[0] : nav.all[0]
  const toggle = <ViewToggle value={homeView} onChange={v => setSettings({ ...settings, homeView: v })} />

  const picking = { sel, setSel, notebooks, inTrash: filter.kind === 'trash', kind: filter.kind, onNew: () => setPicker(true) }
  const listView = split
    ? <div className={'split' + (view === 'note' && noteId ? ' has-note' : '')}>
        <NoteList theme={theme} notes={filtered} open={open} activeId={view === 'note' ? noteId : null} title={filter.kind === 'all' ? '' : gridTitle} toggle={toggle} {...picking} />
        <div className="detail">
          {view === 'note' && noteId ? <NoteView key={noteId} mode={settings.mode} setMode={m => setSettings({ ...settings, mode: m })} id={noteId} notes={notes} notebooks={notebooks} theme={theme} open={open} openTitle={openTitle} close={closeNote} />
            : <EmptyState theme={theme} onNew={() => setPicker(true)} />}
        </div>
      </div>
    : <NoteGrid theme={theme} notes={filtered} open={open} title={gridTitle} toggle={toggle} {...picking} />
  const galleryView = (
    <GalleryBoundary fallback={listView}>
      <Suspense fallback={<div className="gallery-wait">Opening the library...</div>}>
        <NoteGallery notes={filtered} theme={theme} mode={settings.mode} open={open} onTheme={t => setSettings({ ...settings, theme: t })} onNew={() => setPicker(true)}
          headline={filter.kind === 'all' ? 'THE NOTE LIBRARY' : String(gridTitle || '').toUpperCase()} toggle={toggle} />
      </Suspense>
    </GalleryBoundary>)

  let main, full = false
  if (view === 'home' && homeView === 'gallery') { main = galleryView; full = true }
  else if (split && (view === 'home' || view === 'note')) { main = listView; full = true }
  else if (view === 'note' && noteId) main = <NoteView key={noteId} mode={settings.mode} setMode={m => setSettings({ ...settings, mode: m })} id={noteId} notes={notes} notebooks={notebooks} theme={theme} open={open} openTitle={openTitle} close={closeNote} />
  else if (view === 'graph') main = <GraphView notes={notes} open={open} />
  else if (view === 'tasks') main = <TasksView notes={notes} open={open} onNew={() => pick(TEMPLATES.find(t => t.id === 'checklist'))} />
  else if (view === 'calendar') main = <CalendarView key={day} notes={notes} open={open} createDaily={d => {
    const ex = notes.find(n => n.date === d && (n.tags || []).includes('journal'))
    ex ? open(ex.id) : make('doc', { title: niceDay(d), date: d, tags: ['journal'], body: '## Notes\n\n\n## Tasks\n- [ ] \n' })
  }} />
  else if (view === 'search') main = <SearchView notes={notes} q={q} open={open} onNew={t => make('doc', { title: cleanTitle(t) })} />
  else if (view === 'settings') main = <SettingsView settings={settings} setSettings={setSettings} lockNow={lockNow} />
  else main = listView

  return (
    <div className={`app theme-${theme} mode-${settings.mode}${split ? ' layout-split' : ''}`}>
      <div className="frame">
        <Header theme={theme} onNew={() => setPicker(true)} q={q} setQ={v => { setQ(v.slice(0, 200)); setView('search') }} onSearch={() => setView('search')}
          mode={settings.mode} setMode={m => setSettings({ ...settings, mode: m })} userName={settings.userName} onLock={lockNow} />
        <div className="body">
          <main className={'main' + (full ? ' full' : '')}>{main}</main>
        </div>
      </div>
      <BottomBar theme={theme} mode={settings.mode} view={view} setView={setView} filter={filter} setFilter={setFilter} notebooks={notebooks} tagCounts={tagCounts} counts={counts}
        open={menu} setOpen={setMenu} onNew={() => setPicker(true)} onQuick={() => setQuick({})} mini={view === 'note' && !!noteId} />
      {picker && <TemplatePicker onPick={pick} onClose={() => setPicker(false)} />}
      {quick && <QuickCapture initialChecklist={quick.checklist} onSave={quickSave} onClose={() => setQuick(null)} />}
      <input ref={pdfInput} type="file" accept="application/pdf" hidden onChange={e => { e.target.files[0] && importPdf(e.target.files[0]); e.target.value = '' }} />
      <input ref={scanInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { e.target.files[0] && importScan(e.target.files[0]); e.target.value = '' }} />
    </div>)
}
