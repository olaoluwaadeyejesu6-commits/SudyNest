import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownUp, ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, Circle, Clock3, Coffee, Download, Ellipsis, FileText, Flame,
  GraduationCap, LayoutDashboard, ListChecks, Moon, NotebookPen,
  Plus, Search, Settings, Sun, Timer, Trash2, TrendingUp, Upload, X,
} from 'lucide-react'
import './App.css'

type Page = 'Dashboard' | 'Homework' | 'Timetable' | 'My Notes' | 'Study Timer' | 'My Progress' | 'Settings'
type Task = { id: string; title: string; subject: string; dueDate: string; description: string; completed: boolean; completedAt?: string }
type Note = { id: string; title: string; subject: string; content: string; updatedAt: string }
type Lesson = { id: string; subject: string; day: number; start: string; end: string; room: string }
type Session = { id: string; minutes: number; date: string; taskId?: string }
type Theme = 'light' | 'dark'
type SavedTimer = { deadline: number | null; remainingSeconds: number; sessionMinutes: number; taskId: string }
type StudyNestBackup = {
  version: 1
  tasks: Task[]
  notes: Note[]
  lessons: Lesson[]
  sessions: Session[]
  theme: Theme
  studentName: string
  focusMinutes: number
  timer: SavedTimer
}

const navigation: { name: Page; icon: typeof LayoutDashboard }[] = [
  { name: 'Dashboard', icon: LayoutDashboard },
  { name: 'Homework', icon: ListChecks },
  { name: 'Timetable', icon: Clock3 },
  { name: 'My Notes', icon: NotebookPen },
  { name: 'Study Timer', icon: Timer },
  { name: 'My Progress', icon: TrendingUp },
]
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const subjects = ['Biology', 'Chemistry', 'English', 'History', 'Maths', 'Physics', 'Other']
const localDateISO = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}
const todayISO = () => localDateISO(new Date())
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const prettyDate = (date: string) => date ? new Date(`${date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' }) : 'No date'
const dayIndexToday = (date = new Date()) => (date.getDay() + 6) % 7
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function isStudyNestBackup(value: unknown): value is StudyNestBackup {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.tasks) || !Array.isArray(value.notes)
    || !Array.isArray(value.lessons) || !Array.isArray(value.sessions) || !isRecord(value.timer)) return false
  const validTasks = value.tasks.every((task) => isRecord(task)
    && typeof task.id === 'string' && typeof task.title === 'string' && typeof task.subject === 'string'
    && typeof task.dueDate === 'string' && typeof task.description === 'string' && typeof task.completed === 'boolean'
    && (task.completedAt === undefined || typeof task.completedAt === 'string'))
  const validNotes = value.notes.every((note) => isRecord(note)
    && typeof note.id === 'string' && typeof note.title === 'string' && typeof note.subject === 'string'
    && typeof note.content === 'string' && typeof note.updatedAt === 'string' && !Number.isNaN(Date.parse(note.updatedAt)))
  const validLessons = value.lessons.every((lesson) => isRecord(lesson)
    && typeof lesson.id === 'string' && typeof lesson.subject === 'string' && Number.isInteger(lesson.day)
    && Number(lesson.day) >= 0 && Number(lesson.day) <= 6 && typeof lesson.room === 'string'
    && typeof lesson.start === 'string' && /^\d{2}:\d{2}$/.test(lesson.start)
    && typeof lesson.end === 'string' && /^\d{2}:\d{2}$/.test(lesson.end))
  const validSessions = value.sessions.every((session) => isRecord(session)
    && typeof session.id === 'string' && Number.isInteger(session.minutes) && Number(session.minutes) > 0
    && typeof session.date === 'string' && !Number.isNaN(Date.parse(session.date))
    && (session.taskId === undefined || typeof session.taskId === 'string'))
  const timer = value.timer
  const validTimer = (timer.deadline === null || (typeof timer.deadline === 'number' && Number.isFinite(timer.deadline)))
    && Number.isInteger(timer.remainingSeconds) && Number(timer.remainingSeconds) >= 0
    && Number.isInteger(timer.sessionMinutes) && Number(timer.sessionMinutes) >= 1 && Number(timer.sessionMinutes) <= 180
    && typeof timer.taskId === 'string'
  return validTasks && validNotes && validLessons && validSessions && validTimer
    && (value.theme === 'light' || value.theme === 'dark')
    && typeof value.studentName === 'string'
    && Number.isInteger(value.focusMinutes) && Number(value.focusMinutes) >= 1 && Number(value.focusMinutes) <= 180
}

function usePersistentState<T>(key: string, fallback: T) {
  const [initial] = useState(() => {
    try {
      const saved = window.localStorage.getItem(key)
      return { value: saved ? JSON.parse(saved) as T : fallback, error: '' }
    } catch (error) {
      return { value: fallback, error: `Could not read saved ${key.replace('studynest-', '')}: ${String(error)}` }
    }
  })
  const [value, setValue] = useState<T>(initial.value)
  const [error, setError] = useState(initial.error)
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
      // oxlint-disable-next-line react/set-state-in-effect -- Clear an earlier write error once storage recovers.
      setError('')
    } catch (reason) {
      setError(`Could not save your changes: ${String(reason)}`)
    }
  }, [key, value])
  return [value, setValue, error] as const
}

function App() {
  const [page, setPage] = useState<Page>('Dashboard')
  const [now] = useState(() => new Date())
  const [tasks, setTasks, taskError] = usePersistentState<Task[]>('studynest-tasks', [])
  const [notes, setNotes, noteError] = usePersistentState<Note[]>('studynest-notes', [])
  const [lessons, setLessons, lessonError] = usePersistentState<Lesson[]>('studynest-lessons', [])
  const [sessions, setSessions, sessionError] = usePersistentState<Session[]>('studynest-sessions', [])
  const [theme, setTheme, themeError] = usePersistentState<Theme>('studynest-theme', 'light')
  const [studentName, setStudentName, nameError] = usePersistentState('studynest-name', 'Alex')
  const [focusMinutes, setFocusMinutes] = usePersistentState('studynest-focus-minutes', 25)
  const [timer, setTimer, timerError] = usePersistentState<SavedTimer>('studynest-timer', {
    deadline: null, remainingSeconds: focusMinutes * 60, sessionMinutes: focusMinutes, taskId: '',
  })
  const [storageMessage, setStorageMessage] = useState('')
  const [backupError, setBackupError] = useState('')
  const importInput = useRef<HTMLInputElement>(null)

  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])

  const [taskModal, setTaskModal] = useState<Task | null | false>(false)
  const [noteModal, setNoteModal] = useState<Note | null | false>(false)
  const [lessonModal, setLessonModal] = useState<Lesson | null | false>(false)
  const [taskFilter, setTaskFilter] = useState('All')
  const [taskSubject, setTaskSubject] = useState('All subjects')
  const [taskDeadline, setTaskDeadline] = useState('Any deadline')
  const [noteQuery, setNoteQuery] = useState('')
  const [noteSubject, setNoteSubject] = useState('All subjects')
  const [selectedDay, setSelectedDay] = useState(dayIndexToday())
  const [timetableMode, setTimetableMode] = useState<'Week' | 'Day'>('Week')
  const [timerTask, setTimerTask] = useState('')
  const [clockNow, setClockNow] = useState(() => Date.now())
  const completedDeadlines = useRef(new Set<number>())
  const timerRunning = timer.deadline !== null
  const secondsLeft = timerRunning
    ? Math.max(0, Math.ceil((timer.deadline! - clockNow) / 1000))
    : timer.remainingSeconds

  useEffect(() => {
    if (timer.deadline === null) return
    const deadline = timer.deadline
    const interval = window.setInterval(() => {
      const currentTime = Date.now()
      setClockNow(currentTime)
      if (currentTime < deadline || completedDeadlines.current.has(deadline)) return
      completedDeadlines.current.add(deadline)
      setTimer((current) => current.deadline === deadline
        ? { ...current, deadline: null, remainingSeconds: 0, taskId: '' }
        : current)
      setSessions((current) => [...current, {
        id: makeId(), minutes: timer.sessionMinutes, date: new Date(deadline).toISOString(),
        taskId: timer.taskId || undefined,
      }])
    }, 1000)
    return () => window.clearInterval(interval)
  }, [timer.deadline, timer.sessionMinutes, timer.taskId, setSessions, setTimer])

  const todayTasks = tasks.filter((task) => task.dueDate === todayISO())
  const openTasks = tasks.filter((task) => !task.completed)
  const completedTasks = tasks.filter((task) => task.completed)
  const totalFocused = sessions.reduce((sum, session) => sum + session.minutes, 0)
  const errors = [taskError, noteError, lessonError, sessionError, themeError, nameError, timerError].filter(Boolean)

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const task: Task = {
      id: typeof taskModal === 'object' && taskModal ? taskModal.id : makeId(),
      title: String(form.get('title')).trim(),
      subject: String(form.get('subject')),
      dueDate: String(form.get('dueDate')),
      description: String(form.get('description')).trim(),
      completed: typeof taskModal === 'object' && !!taskModal?.completed,
      completedAt: typeof taskModal === 'object' && taskModal ? taskModal.completedAt : undefined,
    }
    setTasks((current) => taskModal ? current.map((item) => item.id === task.id ? task : item) : [...current, task])
    setTaskModal(false)
  }
  function toggleTask(task: Task) {
    const completed = !task.completed
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, completed, completedAt: completed ? new Date().toISOString() : undefined } : item))
  }
  function removeTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id))
  }
  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const note: Note = {
      id: typeof noteModal === 'object' && noteModal ? noteModal.id : makeId(),
      title: String(form.get('title')).trim(),
      subject: String(form.get('subject')),
      content: String(form.get('content')).trim(),
      updatedAt: new Date().toISOString(),
    }
    setNotes((current) => noteModal ? current.map((item) => item.id === note.id ? note : item) : [note, ...current])
    setNoteModal(false)
  }
  function saveLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const start = String(form.get('start'))
    const end = String(form.get('end'))
    if (end <= start) {
      const endField = event.currentTarget.elements.namedItem('end')
      if (endField instanceof HTMLInputElement) {
        endField.setCustomValidity('End time must be after the start time.')
        endField.reportValidity()
      }
      return
    }
    const lesson: Lesson = {
      id: typeof lessonModal === 'object' && lessonModal ? lessonModal.id : makeId(),
      subject: String(form.get('subject')).trim(),
      day: Number(form.get('day')),
      start,
      end,
      room: String(form.get('room')).trim(),
    }
    setLessons((current) => lessonModal ? current.map((item) => item.id === lesson.id ? lesson : item) : [...current, lesson])
    setLessonModal(false)
  }
  function exportData() {
    const data: StudyNestBackup = { version: 1, tasks, notes, lessons, sessions, theme, studentName, focusMinutes, timer }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'studynest-backup.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
    setStorageMessage('Your StudyNest backup has been downloaded.')
    setBackupError('')
  }
  function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onerror = () => setBackupError('Could not read that file. Please try selecting it again.')
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result))
        const normalized = isRecord(parsed) && parsed.version === undefined && parsed.timer === undefined
          && Number.isInteger(parsed.focusMinutes)
          ? {
            ...parsed,
            version: 1,
            timer: {
              deadline: null,
              remainingSeconds: Number(parsed.focusMinutes) * 60,
              sessionMinutes: Number(parsed.focusMinutes),
              taskId: '',
            },
          }
          : parsed
        if (!isStudyNestBackup(normalized)) {
          setBackupError('This file is not a valid StudyNest backup. Your current data has not been changed.')
          return
        }
        if (!window.confirm('Restore this backup? It will replace the tasks, notes, timetable, settings, and sessions currently saved in this browser.')) return
        setTasks(normalized.tasks)
        setNotes(normalized.notes)
        setLessons(normalized.lessons)
        setSessions(normalized.sessions)
        setTheme(normalized.theme)
        setStudentName(normalized.studentName)
        setFocusMinutes(normalized.focusMinutes)
        setTimer(normalized.timer)
        setTimerTask(normalized.timer.taskId)
        setStorageMessage('Your StudyNest backup has been restored.')
        setBackupError('')
      } catch {
        setBackupError('This file could not be parsed as a StudyNest backup. Your current data has not been changed.')
      }
    }
    reader.readAsText(file)
  }
  function startTimer() {
    const remainingSeconds = secondsLeft || focusMinutes * 60
    setTimer({
      deadline: Date.now() + remainingSeconds * 1000,
      remainingSeconds,
      sessionMinutes: focusMinutes,
      taskId: timerTask || timer.taskId,
    })
  }
  function pauseTimer() {
    if (timer.deadline === null) return
    const remainingSeconds = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000))
    setTimer({ ...timer, deadline: null, remainingSeconds })
  }
  function resetTimer() {
    setTimer({ deadline: null, remainingSeconds: focusMinutes * 60, sessionMinutes: focusMinutes, taskId: '' })
    setTimerTask('')
  }
  function updateFocusMinutes(value: number) {
    setFocusMinutes(value)
    if (timer.deadline === null) setTimer({ ...timer, remainingSeconds: value * 60, sessionMinutes: value })
  }

  const pageTitles: Record<Page, string> = {
    Dashboard: 'Your study space', Homework: 'Homework', Timetable: 'Timetable',
    'My Notes': 'My Notes', 'Study Timer': 'Study Timer', 'My Progress': 'My Progress', Settings: 'Settings',
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setPage('Dashboard')} aria-label="StudyNest dashboard">
          <span className="brand-icon"><GraduationCap size={22} strokeWidth={2.2} /></span>
          <span>study<span className="brand-accent">nest</span><small>YOUR SPACE TO GROW</small></span>
        </button>
        <div className="side-label">YOUR WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <button key={name} aria-label={name} onClick={() => setPage(name)} className={`nav-item ${page === name ? 'active' : ''}`}>
              <Icon size={18} /><span>{name}</span>{name === 'Homework' && openTasks.length > 0 && <span className="nav-count">{openTasks.length}</span>}
            </button>
          ))}
        </nav>
        <div className="side-spacer" />
        <div className="sidebar-quote"><span className="quote-mark">“</span><p>Small steps every day add up to big results.</p><span className="quote-by">YOUR STUDY REMINDER</span></div>
        <button aria-label="Settings" className={`nav-item settings-link ${page === 'Settings' ? 'active' : ''}`} onClick={() => setPage('Settings')}><Settings size={18} /><span>Settings</span></button>
        <div className="profile-mini"><span className="avatar">{studentName.charAt(0).toUpperCase() || 'A'}</span><span className="profile-names"><strong>{studentName}</strong><small>STUDENT ACCOUNT</small></span><button className="icon-btn" onClick={() => setPage('Settings')} aria-label="Open profile settings"><Ellipsis size={19} /></button></div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{pageTitles[page]}</strong></div>
          <div className="topbar-right"><span className="today-date">{now.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}</span><button className="theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button><span className="avatar top-avatar">{studentName.charAt(0).toUpperCase() || 'A'}</span></div>
        </header>
        <section className="page-body">
          {errors.length > 0 && <div className="storage-error" role="alert">{errors.join(' ')}</div>}
          {storageMessage && <div className="success-message" role="status">{storageMessage}<button onClick={() => setStorageMessage('')} aria-label="Dismiss message"><X size={15} /></button></div>}
          {backupError && <div className="storage-error" role="alert">{backupError}<button onClick={() => setBackupError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
          <input ref={importInput} className="file-input-hidden" type="file" accept=".json,application/json" aria-hidden="true" tabIndex={-1} onChange={importBackup} />
          {page === 'Dashboard' && <DashboardPage
            now={now} name={studentName} tasks={tasks} todayTasks={todayTasks} openTasks={openTasks} completedTasks={completedTasks}
            sessions={sessions} totalFocused={totalFocused} lessons={lessons}
            onNavigate={setPage} onAddTask={() => setTaskModal(null)} onToggleTask={toggleTask}
          />}
          {page === 'Homework' && <HomeworkPage
            tasks={tasks} filter={taskFilter} subject={taskSubject} deadline={taskDeadline} onFilter={setTaskFilter} onSubject={setTaskSubject} onDeadline={setTaskDeadline}
            onAdd={() => setTaskModal(null)} onEdit={setTaskModal} onToggle={toggleTask} onRemove={removeTask}
          />}
          {page === 'Timetable' && <TimetablePage
            lessons={lessons} mode={timetableMode} day={selectedDay} onMode={setTimetableMode} onDay={setSelectedDay}
            onAdd={() => setLessonModal(null)} onEdit={setLessonModal} onRemove={(id) => setLessons((items) => items.filter((item) => item.id !== id))}
          />}
          {page === 'My Notes' && <NotesPage
            notes={notes} query={noteQuery} subject={noteSubject} onQuery={setNoteQuery} onSubject={setNoteSubject}
            onAdd={() => setNoteModal(null)} onEdit={setNoteModal} onRemove={(id) => setNotes((items) => items.filter((item) => item.id !== id))}
          />}
          {page === 'Study Timer' && <TimerPage
            focusMinutes={timer.sessionMinutes} secondsLeft={secondsLeft} running={timerRunning} sessions={sessions}
            openTasks={openTasks} selectedTask={timerRunning ? timer.taskId : timerTask || timer.taskId} onTask={setTimerTask} onStart={startTimer}
            onPause={pauseTimer} onReset={resetTimer}
            onNavigate={setPage}
          />}
          {page === 'My Progress' && <ProgressPage tasks={tasks} sessions={sessions} />}
          {page === 'Settings' && <SettingsPage
            name={studentName} onName={setStudentName} theme={theme} onTheme={setTheme}
            focusMinutes={focusMinutes} onFocusMinutes={updateFocusMinutes}
            onExport={exportData} onImport={() => importInput.current?.click()}
            onClear={() => {
              if (!window.confirm('Delete all your StudyNest tasks, notes, timetable and study sessions? This cannot be undone.')) return
              setTasks([]); setNotes([]); setLessons([]); setSessions([])
              resetTimer()
              setStorageMessage('Your study data has been cleared.')
            }}
          />}
        </section>
      </main>

      {taskModal !== false && <Modal title={taskModal ? 'Edit homework' : 'Add homework'} onClose={() => setTaskModal(false)}>
        <form className="form-stack" onSubmit={saveTask}>
          <label>Task name<input name="title" required maxLength={100} placeholder="e.g. Finish chapter 4 exercises" defaultValue={taskModal?.title ?? ''} autoFocus /></label>
          <div className="form-row"><label>Subject<select name="subject" defaultValue={taskModal?.subject ?? 'Maths'}>{subjects.map((s) => <option key={s}>{s}</option>)}</select></label><label>Due date<input name="dueDate" type="date" defaultValue={taskModal?.dueDate ?? ''} /></label></div>
          <label>Description <span className="optional">Optional</span><textarea name="description" rows={3} maxLength={500} placeholder="Add any useful details..." defaultValue={taskModal?.description ?? ''} /></label>
          <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={() => setTaskModal(false)}>Cancel</button><button className="btn btn-primary">{taskModal ? 'Save changes' : 'Add homework'}</button></div>
        </form>
      </Modal>}
      {noteModal !== false && <Modal title={noteModal ? 'Edit note' : 'Create a note'} onClose={() => setNoteModal(false)}>
        <form className="form-stack" onSubmit={saveNote}>
          <label>Note title<input name="title" required maxLength={100} placeholder="e.g. Cell biology revision" defaultValue={noteModal?.title ?? ''} autoFocus /></label>
          <label>Subject<select name="subject" defaultValue={noteModal?.subject ?? 'Biology'}>{subjects.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Your notes<textarea name="content" required rows={8} maxLength={10000} placeholder="Write down what you want to remember..." defaultValue={noteModal?.content ?? ''} /></label>
          <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={() => setNoteModal(false)}>Cancel</button><button className="btn btn-primary">{noteModal ? 'Save changes' : 'Save note'}</button></div>
        </form>
      </Modal>}
      {lessonModal !== false && <Modal title={lessonModal ? 'Edit lesson' : 'Add a lesson'} onClose={() => setLessonModal(false)}>
        <form className="form-stack" onSubmit={saveLesson}>
          <label>Subject<input name="subject" required maxLength={60} placeholder="e.g. Physics" defaultValue={lessonModal?.subject ?? ''} autoFocus /></label>
          <div className="form-row"><label>Day<select name="day" defaultValue={String(lessonModal?.day ?? dayIndexToday())}>{weekdays.map((day, i) => <option value={i} key={day}>{day}</option>)}</select></label><label>Classroom<input name="room" maxLength={50} placeholder="e.g. Room 204" defaultValue={lessonModal?.room ?? ''} /></label></div>
          <div className="form-row"><label>Starts<input name="start" type="time" required defaultValue={lessonModal?.start ?? '09:00'} onChange={(event) => {
            const endField = event.currentTarget.form?.elements.namedItem('end')
            if (endField instanceof HTMLInputElement) endField.setCustomValidity('')
          }} /></label><label>Ends<input name="end" type="time" required defaultValue={lessonModal?.end ?? '10:00'} onChange={(event) => event.currentTarget.setCustomValidity('')} /></label></div>
          <div className="form-actions"><button type="button" className="btn btn-ghost" onClick={() => setLessonModal(false)}>Cancel</button><button className="btn btn-primary">{lessonModal ? 'Save changes' : 'Add lesson'}</button></div>
        </form>
      </Modal>}
    </div>
  )
}

function SectionHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="section-heading"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function DashboardPage({ now, name, tasks, todayTasks, openTasks, completedTasks, sessions, totalFocused, lessons, onNavigate, onAddTask, onToggleTask }: {
  now: Date; name: string; tasks: Task[]; todayTasks: Task[]; openTasks: Task[]; completedTasks: Task[]; sessions: Session[]; totalFocused: number; lessons: Lesson[]
  onNavigate: (page: Page) => void; onAddTask: () => void; onToggleTask: (task: Task) => void
}) {
  const upcoming = [...openTasks].filter((task) => task.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4)
  const todaysDone = todayTasks.filter((task) => task.completed).length
  const todaysLessons = lessons.filter((lesson) => lesson.day === dayIndexToday(now)).sort((a, b) => a.start.localeCompare(b.start))
  const greeting = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'
  return <>
    <div className="welcome-banner"><div className="welcome-copy"><span className="eyebrow light-eyebrow">YOUR LITTLE CORNER OF PRODUCTIVITY</span><h1>Good {greeting}, {name} <span className="wave">✦</span></h1><p>A fresh page, a clear mind. Let's make today count.</p><button className="btn btn-white" onClick={onAddTask}><Plus size={16} /> Add a homework task</button></div><div className="welcome-art" aria-hidden="true"><div className="sun-disc" /><div className="art-book"><BookOpen size={54} strokeWidth={1.5} /></div><span className="sparkle sparkle-one">✳</span><span className="sparkle sparkle-two">✦</span><span className="art-caption">one thing at a time</span></div></div>
    <div className="stats-grid">
      <StatCard icon={<ListChecks size={18} />} tone="lavender" label="To-do list" value={String(openTasks.length)} caption="tasks to work on" onClick={() => onNavigate('Homework')} />
      <StatCard icon={<CheckCircle2 size={18} />} tone="mint" label="All-time wins" value={String(completedTasks.length)} caption="tasks completed" onClick={() => onNavigate('My Progress')} />
      <StatCard icon={<Flame size={18} />} tone="peach" label="Focus time" value={`${Math.floor(totalFocused / 60)}h ${totalFocused % 60}m`} caption="total time well spent" onClick={() => onNavigate('Study Timer')} />
      <StatCard icon={<Timer size={18} />} tone="blue" label="Sessions" value={String(sessions.length)} caption="focus sessions done" onClick={() => onNavigate('My Progress')} />
    </div>
    <div className="dashboard-grid">
      <div className="panel todays-panel"><div className="panel-heading"><div><span className="eyebrow">A LITTLE PROGRESS, DAILY</span><h2>Today's focus</h2></div><span className="date-chip">{now.toLocaleDateString('en', { month: 'short', day: 'numeric' })}</span></div><div className="today-progress"><div className="progress-ring" style={{ '--progress': `${todayTasks.length ? todaysDone / todayTasks.length * 100 : 0}%` } as React.CSSProperties}><span><strong>{todaysDone}/{todayTasks.length}</strong><small>done</small></span></div><div><strong>You’ve got this!</strong><p>{todayTasks.length ? `${todaysDone} of ${todayTasks.length} tasks due today are complete.` : 'Add a task due today to plan your day.'}</p><button className="text-link" onClick={() => onNavigate('Homework')}>See your homework <ArrowRight size={14} /></button></div></div>
        <div className="divider" /><div className="panel-heading subheading"><h3>Due today</h3><button className="text-link" onClick={() => onNavigate('Homework')}>View all <ArrowRight size={13} /></button></div>
        {todayTasks.length ? <div className="task-list compact-list">{todayTasks.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggleTask(task)} />)}</div> : <div className="mini-empty"><span className="mini-empty-icon"><Check size={17} /></span><span>Nothing due today. Enjoy the breathing room!</span></div>}
      </div>
      <div className="panel upcoming-panel"><div className="panel-heading"><div><span className="eyebrow">DON'T LET IT SNEAK UP</span><h2>Coming up</h2></div><button className="icon-btn" onClick={() => onNavigate('Homework')} aria-label="See all homework"><ArrowRight size={18} /></button></div>
        {upcoming.length ? <div className="upcoming-list">{upcoming.map((task) => <div className="upcoming-item" key={task.id}><span className={`subject-dot subject-${task.subject.toLowerCase()}`} /><div className="upcoming-info"><strong>{task.title}</strong><span>{task.subject}</span></div><span className="due-date">{prettyDate(task.dueDate)}</span></div>)}</div> : <div className="empty-state compact-empty"><span className="empty-illustration"><CheckCircle2 size={25} /></span><h3>All clear for now</h3><p>Your upcoming deadlines will show up here.</p><button className="text-link" onClick={onAddTask}>Add a task <ArrowRight size={14} /></button></div>}
      </div>
    </div>
    <div className="dashboard-bottom">
      <div className="panel today-schedule"><div className="panel-heading"><div><span className="eyebrow">YOUR SCHOOL DAY</span><h2>Today's timetable</h2></div><button className="text-link" onClick={() => onNavigate('Timetable')}>Full timetable <ArrowRight size={14} /></button></div>
        {todaysLessons.length ? <div className="schedule-list">{todaysLessons.slice(0, 3).map((lesson) => <div className="schedule-item" key={lesson.id}><span className="schedule-time">{lesson.start}</span><span className="schedule-line" /><span className="schedule-subject"><strong>{lesson.subject}</strong><small>{lesson.room || 'Room not set'}</small></span><span className="schedule-end">{lesson.end}</span></div>)}</div> : <div className="mini-empty"><span className="mini-empty-icon"><Clock3 size={17} /></span><span>No classes planned today.</span><button className="text-link" onClick={() => onNavigate('Timetable')}>Build your timetable <ArrowRight size={13} /></button></div>}
      </div>
      <div className="panel little-note"><span className="eyebrow">A GENTLE REMINDER</span><div className="note-quote">“You don’t have to see the whole staircase, just take the first step.”</div><div className="note-author"><span className="quote-dot">✿</span><span>ONE FOCUS SESSION AT A TIME</span></div><button className="note-cta" onClick={() => onNavigate('Study Timer')}><span>Start a focus session</span><ArrowRight size={15} /></button></div>
    </div>
    <div className="bottom-summary"><span>{tasks.length} homework task{tasks.length === 1 ? '' : 's'} in your space</span><span className="summary-dot">·</span><span>{completedTasks.length} completed</span><span className="summary-dot">·</span><span>{totalFocused} minutes focused</span></div>
  </>
}

function StatCard({ icon, tone, label, value, caption, onClick }: { icon: ReactNode; tone: string; label: string; value: string; caption: string; onClick: () => void }) {
  return <button className="stat-card" onClick={onClick}><span className={`stat-icon ${tone}`}>{icon}</span><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-caption">{caption}<ArrowRight size={13} /></span></button>
}

function TaskRow({ task, onToggle, onEdit, onRemove }: { task: Task; onToggle: () => void; onEdit?: () => void; onRemove?: () => void }) {
  const overdue = !task.completed && task.dueDate && task.dueDate < todayISO()
  return <div className={`task-row ${task.completed ? 'is-complete' : ''}`}><button className="check-task" onClick={onToggle} aria-label={task.completed ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}>{task.completed ? <CheckCircle2 size={19} /> : <Circle size={19} />}</button><button className="task-main" onClick={onEdit} disabled={!onEdit}><span className="task-title">{task.title}</span><span className="task-subject">{task.subject}{task.dueDate && <> <span className="meta-separator">·</span> <span className={overdue ? 'overdue' : ''}>{overdue ? 'Overdue' : prettyDate(task.dueDate)}</span></>}</span></button>{task.description && <span className="task-has-description" title={task.description}><FileText size={14} /></span>}{onRemove && <button className="icon-btn row-delete" onClick={onRemove} aria-label={`Delete ${task.title}`}><Trash2 size={15} /></button>}</div>
}

function HomeworkPage({ tasks, filter, subject, deadline, onFilter, onSubject, onDeadline, onAdd, onEdit, onToggle, onRemove }: {
  tasks: Task[]; filter: string; subject: string; deadline: string; onFilter: (filter: string) => void; onSubject: (subject: string) => void; onDeadline: (deadline: string) => void
  onAdd: () => void; onEdit: (task: Task) => void; onToggle: (task: Task) => void; onRemove: (id: string) => void
}) {
  const filtered = tasks.filter((task) => {
    const statusMatches = filter === 'All' || (filter === 'To do' ? !task.completed : task.completed)
    const subjectMatches = subject === 'All subjects' || task.subject === subject
    const deadlineMatches = deadline === 'Any deadline'
      || (deadline === 'Overdue' && !task.completed && !!task.dueDate && task.dueDate < todayISO())
      || (deadline === 'Today' && task.dueDate === todayISO())
      || (deadline === 'Upcoming' && task.dueDate > todayISO())
      || (deadline === 'No date' && !task.dueDate)
    return statusMatches && subjectMatches && deadlineMatches
  }).sort((a, b) => (a.completed ? 1 : 0) - (b.completed ? 1 : 0) || a.dueDate.localeCompare(b.dueDate))
  return <><SectionHeading eyebrow="ONE THING AT A TIME" title="Homework" subtitle="Keep track of what’s due and celebrate every little win." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17} /> Add homework</button>} />
    <div className="panel list-panel"><div className="list-toolbar"><div className="filter-tabs">{['All', 'To do', 'Completed'].map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => onFilter(item)}>{item}{item === 'All' ? ` ${tasks.length}` : item === 'To do' ? ` ${tasks.filter((t) => !t.completed).length}` : ''}</button>)}</div><div className="homework-selects"><label className="select-wrap"><ArrowDownUp size={14} /><select aria-label="Filter by subject" value={subject} onChange={(e) => onSubject(e.target.value)}><option>All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select><ChevronDown size={14} /></label><label className="select-wrap"><select aria-label="Filter by deadline" value={deadline} onChange={(e) => onDeadline(e.target.value)}>{['Any deadline', 'Overdue', 'Today', 'Upcoming', 'No date'].map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label></div></div>
      {filtered.length ? <div className="task-list">{filtered.map((task) => <TaskRow key={task.id} task={task} onToggle={() => onToggle(task)} onEdit={() => onEdit(task)} onRemove={() => onRemove(task.id)} />)}</div> : <EmptyState icon={<ListChecks size={24} />} title={tasks.length ? 'No homework matches this filter' : 'Your homework list is clear'} description={tasks.length ? 'Try another subject or status to see more tasks.' : 'Add your first task and make a plan that feels manageable.'} action={!tasks.length ? <button className="btn btn-primary" onClick={onAdd}><Plus size={16} /> Add your first task</button> : undefined} />}
    </div>
  </>
}

function TimetablePage({ lessons, mode, day, onMode, onDay, onAdd, onEdit, onRemove }: {
  lessons: Lesson[]; mode: 'Week' | 'Day'; day: number; onMode: (mode: 'Week' | 'Day') => void; onDay: (day: number) => void
  onAdd: () => void; onEdit: (lesson: Lesson) => void; onRemove: (id: string) => void
}) {
  const visibleDays = mode === 'Day' ? [day] : weekdays.map((_, i) => i)
  const sortedFor = (index: number) => lessons.filter((lesson) => lesson.day === index).sort((a, b) => a.start.localeCompare(b.start))
  return <><SectionHeading eyebrow="A LITTLE STRUCTURE GOES A LONG WAY" title="Timetable" subtitle="Your week at a glance. Add classes as you go." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17} /> Add a lesson</button>} />
    <div className="timetable-controls"><div className="day-selector">{mode === 'Day' && <><button className="icon-btn" onClick={() => onDay((day + 6) % 7)} aria-label="Previous day"><ChevronLeft size={17} /></button><strong>{weekdays[day]}</strong><button className="icon-btn" onClick={() => onDay((day + 1) % 7)} aria-label="Next day"><ChevronRight size={17} /></button></>}<button className="today-button" onClick={() => onDay(dayIndexToday())}>Today</button></div><div className="view-switch"><button className={mode === 'Week' ? 'selected' : ''} onClick={() => onMode('Week')}>Week</button><button className={mode === 'Day' ? 'selected' : ''} onClick={() => onMode('Day')}>Day</button></div></div>
    {!lessons.length ? <div className="panel"><EmptyState icon={<Clock3 size={24} />} title="Your timetable is a blank page" description="Add your classes to get a clear picture of the week ahead." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={16} /> Add your first lesson</button>} /></div> : <div className={`timetable-grid ${mode === 'Day' ? 'day-view' : ''}`}>{visibleDays.map((index) => <div className={`timetable-column ${index === dayIndexToday() ? 'current-day' : ''}`} key={index}><button className="day-heading" onClick={() => { onDay(index); onMode('Day') }}><span>{weekdays[index].slice(0, 3)}</span><strong>{weekdays[index]}</strong>{index === dayIndexToday() && <i>Today</i>}</button><div className="lesson-stack">{sortedFor(index).length ? sortedFor(index).map((lesson) => <article className={`lesson-card lesson-${(lesson.subject.length % 5) + 1}`} key={lesson.id}><div className="lesson-time">{lesson.start} – {lesson.end}</div><strong>{lesson.subject}</strong><span>{lesson.room || 'Room not set'}</span><div className="lesson-actions"><button onClick={() => onEdit(lesson)} aria-label={`Edit ${lesson.subject}`}><NotebookPen size={13} /></button><button onClick={() => onRemove(lesson.id)} aria-label={`Delete ${lesson.subject}`}><Trash2 size={13} /></button></div></article>) : <button className="day-add" onClick={() => { onDay(index); onAdd() }}><Plus size={14} /> Add class</button>}</div></div>)}</div>}
  </>
}

function NotesPage({ notes, query, subject, onQuery, onSubject, onAdd, onEdit, onRemove }: {
  notes: Note[]; query: string; subject: string; onQuery: (query: string) => void; onSubject: (subject: string) => void
  onAdd: () => void; onEdit: (note: Note) => void; onRemove: (id: string) => void
}) {
  const filtered = notes.filter((note) => (subject === 'All subjects' || note.subject === subject) && `${note.title} ${note.content} ${note.subject}`.toLowerCase().includes(query.toLowerCase()))
  return <><SectionHeading eyebrow="COLLECT YOUR THOUGHTS" title="My Notes" subtitle="A home for the ideas you want to remember." action={<button className="btn btn-primary" onClick={onAdd}><Plus size={17} /> Create a note</button>} />
    <div className="notes-toolbar"><label className="search-field"><Search size={16} /><input aria-label="Search your notes" placeholder="Search your notes..." value={query} onChange={(e) => onQuery(e.target.value)} /></label><label className="select-wrap"><select value={subject} onChange={(e) => onSubject(e.target.value)}><option>All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select><ChevronDown size={14} /></label></div>
    {filtered.length ? <div className="notes-grid">{filtered.map((note) => <article className="note-card" key={note.id}><div className="note-card-top"><span className={`subject-pill subject-pill-${note.subject.toLowerCase()}`}>{note.subject}</span><div className="note-card-actions"><button className="icon-btn" onClick={() => onEdit(note)} aria-label={`Edit ${note.title}`}><NotebookPen size={15} /></button><button className="icon-btn" onClick={() => onRemove(note.id)} aria-label={`Delete ${note.title}`}><Trash2 size={15} /></button></div></div><button className="note-card-body" onClick={() => onEdit(note)}><h3>{note.title}</h3><p>{note.content}</p></button><div className="note-card-footer"><span>Updated {new Date(note.updatedAt).toLocaleDateString('en', { month: 'short', day: 'numeric' })}</span><ArrowRight size={14} /></div></article>)}</div> : <div className="panel"><EmptyState icon={<NotebookPen size={24} />} title={notes.length ? 'No notes found' : 'Start your collection'} description={notes.length ? 'Try a different search or subject filter.' : 'Save your class notes, revision ideas, and those important little details.'} action={!notes.length ? <button className="btn btn-primary" onClick={onAdd}><Plus size={16} /> Create your first note</button> : undefined} /></div>}
  </>
}

function TimerPage({ focusMinutes, secondsLeft, running, sessions, openTasks, selectedTask, onTask, onStart, onPause, onReset, onNavigate }: {
  focusMinutes: number; secondsLeft: number; running: boolean; sessions: Session[]; openTasks: Task[]; selectedTask: string
  onTask: (id: string) => void; onStart: () => void; onPause: () => void; onReset: () => void; onNavigate: (page: Page) => void
}) {
  const display = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  const progress = (focusMinutes * 60 - secondsLeft) / (focusMinutes * 60) * 100
  const todaySessions = sessions.filter((session) => localDateISO(new Date(session.date)) === todayISO())
  return <><SectionHeading eyebrow="MAKE SPACE TO FOCUS" title="Study Timer" subtitle="One focused moment can make all the difference." />
    <div className="timer-layout"><div className="panel timer-panel"><div className="timer-mode"><span className="mode-dot" /> FOCUS SESSION</div><div className="timer-circle" style={{ '--timer-progress': `${progress}%` } as React.CSSProperties}><div className="timer-inner"><span className="timer-digits">{display}</span><span className="timer-caption">{running ? 'You’re doing great' : secondsLeft === 0 ? 'Session complete!' : 'Time to focus'}</span></div></div>
      {openTasks.length > 0 && <label className="timer-task-select">What are you working on?<select value={selectedTask} disabled={running} onChange={(e) => onTask(e.target.value)}><option value="">Just focusing</option>{openTasks.map((task) => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label>}
      <div className="timer-controls">{running ? <button className="btn btn-primary timer-main-btn" onClick={onPause}>Pause</button> : <button className="btn btn-primary timer-main-btn" onClick={onStart}>{secondsLeft === 0 ? 'Start another session' : 'Start focusing'}</button>}<button className="btn btn-ghost" onClick={onReset}>Reset</button></div><p className="timer-tip"><Coffee size={15} /> A short break after each session can help you recharge.</p></div>
      <aside className="timer-side"><div className="panel session-today"><span className="eyebrow">TODAY, AT YOUR PACE</span><h2>{todaySessions.length} session{todaySessions.length === 1 ? '' : 's'} complete</h2><p>{todaySessions.reduce((sum, session) => sum + session.minutes, 0)} minutes of focused study today.</p><div className="session-dots">{Array.from({ length: Math.max(4, todaySessions.length) }, (_, i) => <span className={i < todaySessions.length ? 'filled' : ''} key={i}><Check size={13} /></span>)}</div></div><div className="panel timer-history"><div className="panel-heading"><div><span className="eyebrow">RECENTLY</span><h2>Your sessions</h2></div></div>{sessions.length ? sessions.slice(-5).reverse().map((session) => <div className="session-row" key={session.id}><span className="session-check"><Check size={13} /></span><span><strong>{session.minutes} minute focus</strong><small>{new Date(session.date).toLocaleDateString('en', { month: 'short', day: 'numeric' })}</small></span></div>) : <div className="mini-empty"><span>Complete your first session and it’ll appear here.</span></div>}<button className="text-link" onClick={() => onNavigate('My Progress')}>See your progress <ArrowRight size={14} /></button></div></aside></div>
  </>
}

function ProgressPage({ tasks, sessions }: { tasks: Task[]; sessions: Session[] }) {
  const last7 = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    const key = localDateISO(date)
    const focused = sessions.filter((s) => localDateISO(new Date(s.date)) === key).reduce((sum, s) => sum + s.minutes, 0)
    const completed = tasks.filter((task) => task.completedAt && localDateISO(new Date(task.completedAt)) === key).length
    return { key, label: date.toLocaleDateString('en', { weekday: 'short' }), focused, completed, today: index === 6 }
  }), [sessions, tasks])
  const maxMinutes = Math.max(...last7.map((day) => day.focused), 60)
  const chartLabels = [maxMinutes, maxMinutes * .75, maxMinutes * .5, maxMinutes * .25, 0].map((value) => `${Math.round(value)}m`)
  const weekMinutes = last7.reduce((sum, day) => sum + day.focused, 0)
  return <><SectionHeading eyebrow="LOOK HOW FAR YOU'VE COME" title="My Progress" subtitle="Every little effort counts. Here's your week so far." />
    <div className="progress-overview"><div className="panel progress-hero"><span className="eyebrow">THIS WEEK</span><div className="weekly-total">{Math.floor(weekMinutes / 60)}<span>h</span> {weekMinutes % 60}<span>m</span></div><p>of focused study time</p><div className="week-compare"><TrendingUp size={15} /> Keep showing up for yourself</div></div><div className="panel progress-stat"><span className="stat-icon mint"><CheckCircle2 size={19} /></span><span className="eyebrow">HOMEWORK WINS</span><strong>{tasks.filter((task) => task.completed).length}</strong><p>tasks completed altogether</p></div><div className="panel progress-stat"><span className="stat-icon lavender"><Timer size={19} /></span><span className="eyebrow">FOCUS SESSIONS</span><strong>{sessions.length}</strong><p>sessions completed altogether</p></div></div>
    <div className="panel chart-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR LAST 7 DAYS</span><h2>A little goes a long way</h2></div><span className="chart-legend"><i /> Focus minutes</span></div><div className="chart-area"><div className="chart-y-labels">{chartLabels.map((label, index) => <span key={index}>{label}</span>)}</div><div className="chart-plot"><div className="chart-gridlines"><i /><i /><i /><i /><i /></div><div className="chart-bars">{last7.map((day) => <div className="chart-day" key={day.key}><div className="bar-track"><div className={`bar-fill ${day.today ? 'today-bar' : ''}`} style={{ height: `${Math.min(day.focused / maxMinutes * 100, 100)}%` }} title={`${day.focused} focused minutes`} /></div><span className={day.today ? 'today-label' : ''}>{day.label}</span></div>)}</div></div></div></div>
    <div className="panel weekly-detail"><div className="panel-heading"><div><span className="eyebrow">DAY BY DAY</span><h2>Your daily check-in</h2></div></div><div className="week-table">{last7.map((day) => <div className={`week-row ${day.today ? 'is-today' : ''}`} key={day.key}><span>{day.label}<small>{new Date(`${day.key}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' })}</small></span><span><Timer size={15} /> {day.focused} min focused</span><span><CheckCircle2 size={15} /> {day.completed} task{day.completed === 1 ? '' : 's'} done</span></div>)}</div></div>
  </>
}

function SettingsPage({ name, onName, theme, onTheme, focusMinutes, onFocusMinutes, onExport, onImport, onClear }: {
  name: string; onName: (name: string) => void; theme: Theme; onTheme: (theme: Theme) => void; focusMinutes: number
  onFocusMinutes: (minutes: number) => void; onExport: () => void; onImport: () => void; onClear: () => void
}) {
  return <><SectionHeading eyebrow="MAKE IT FEEL LIKE YOURS" title="Settings" subtitle="A few small touches to make your study space feel right." />
    <div className="settings-layout"><div className="settings-main">
      <div className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon lavender"><GraduationCap size={18} /></span><span><h2>Your profile</h2><p>Just the basics. Your details stay on this device.</p></span></div><label className="setting-field">What should we call you?<input value={name} maxLength={40} onChange={(e) => onName(e.target.value)} /></label></div>
      <div className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon peach"><Sun size={18} /></span><span><h2>Look & feel</h2><p>Choose the atmosphere that works for you.</p></span></div><div className="theme-options"><button className={`theme-option ${theme === 'light' ? 'chosen' : ''}`} onClick={() => onTheme('light')}><span className="theme-preview light-preview"><Sun size={18} /></span><span><strong>Light</strong><small>Bright and clear</small></span>{theme === 'light' && <CheckCircle2 size={18} />}</button><button className={`theme-option ${theme === 'dark' ? 'chosen' : ''}`} onClick={() => onTheme('dark')}><span className="theme-preview dark-preview"><Moon size={18} /></span><span><strong>Dark</strong><small>Easy on the eyes</small></span>{theme === 'dark' && <CheckCircle2 size={18} />}</button></div></div>
      <div className="panel settings-card"><div className="settings-card-heading"><span className="settings-icon mint"><Timer size={18} /></span><span><h2>Focus timer</h2><p>Set the length of your focus sessions.</p></span></div><label className="setting-field">Session length <span className="duration-input"><input type="number" min={1} max={180} value={focusMinutes} onChange={(e) => onFocusMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))} /><span>minutes</span></span></label></div>
      <div className="panel settings-card data-card"><div className="settings-card-heading"><span className="settings-icon blue"><Download size={18} /></span><span><h2>Your data</h2><p>Take a copy of your study space or start fresh.</p></span></div><div className="data-actions"><div><strong>Download a backup</strong><p>Save your tasks, notes, timetable and sessions to a JSON file.</p></div><div className="data-buttons"><button className="btn btn-secondary" onClick={onExport}><Download size={15} /> Export data</button><button className="btn btn-ghost" onClick={onImport}><Upload size={15} /> Import backup</button></div></div><div className="data-actions danger-action"><div><strong>Clear all study data</strong><p>Remove your saved tasks, notes, timetable and focus sessions.</p></div><button className="btn btn-danger" onClick={onClear}><Trash2 size={15} /> Clear data</button></div></div>
    </div><aside className="settings-aside"><div className="panel privacy-panel"><span className="privacy-lock">⌑</span><h3>Your space is yours</h3><p>Your data is saved locally in this browser. StudyNest doesn’t send your personal information anywhere.</p><span className="privacy-badge"><CheckCircle2 size={13} /> PRIVATE BY DESIGN</span></div><div className="panel about-panel"><span className="eyebrow">ABOUT STUDYNEST</span><h3>A little more room to grow.</h3><p>Made for students, one small step at a time.</p><div className="about-brand"><span className="brand-icon"><GraduationCap size={18} /></span><strong>study<span className="brand-accent">nest</span></strong></div><small>VERSION 1.0.0</small></div></aside></div>
  </>
}

function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-illustration">{icon}</span><h3>{title}</h3><p>{description}</p>{action}</div>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading"><div className="modal-heading"><h2 id="modal-heading">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>{children}</section></div>
}

export default App
