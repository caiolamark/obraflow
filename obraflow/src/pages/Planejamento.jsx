import { useState, useEffect } from 'react'
import styles from './Planejamento.module.css'

// ─── Helpers ────────────────────────────────────────────────────────────────
const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const DAYS_SHORT = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate()
}
function getDayOfWeek(year, month, day) {
  return new Date(year, month, day).getDay()
}
function isWeekend(year, month, day) {
  const d = getDayOfWeek(year, month, day)
  return d === 0 || d === 6
}
function dateToKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return { y, m: m - 1, d }
}
function today() {
  const n = new Date()
  return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }
}

const STATUS_META = {
  concluido: { label: 'Concluído',        color: 'var(--accent)',  bg: 'rgba(26,92,42,.12)'  },
  andamento: { label: 'Em andamento',     color: 'var(--accent2)', bg: 'rgba(106,191,62,.12)' },
  prazo:     { label: 'Próx. do prazo',   color: 'var(--warn)',    bg: 'rgba(176,125,16,.12)' },
  atrasado:  { label: 'Atrasado',         color: '#c0392b',        bg: 'rgba(192,57,43,.12)'  },
  planejado: { label: 'Planejado',        color: 'var(--muted)',   bg: 'rgba(122,116,104,.12)' },
}

const ICONS = {
  eletrica: '⚡', hidraulica: '💧', drywall: '🧱', piso: '🟫',
  pintura: '🎨', alvenaria: '🪨', revestimento: '🔲',
  estrutura: '🏗️', impermeabilizacao: '🛡️', acabamento: '🔨', outro: '🔧',
}

const SEED = [
  {
    id: 'pav44', name: 'Pavimento 44', collapsed: false,
    activities: [
      { id:'a1', name:'Instalação Elétrica', icon:'eletrica',  start:dateToKey(2026,5,1),  end:dateToKey(2026,5,16), status:'andamento', progress:70 },
      { id:'a2', name:'Drywall',             icon:'drywall',   start:dateToKey(2026,5,1),  end:dateToKey(2026,5,10), status:'concluido', progress:100 },
      { id:'a3', name:'Piso',               icon:'piso',      start:dateToKey(2026,5,11), end:dateToKey(2026,5,25), status:'prazo',     progress:48 },
      { id:'a4', name:'Pintura',            icon:'pintura',   start:dateToKey(2026,5,15), end:dateToKey(2026,5,30), status:'planejado', progress:0 },
    ]
  },
  {
    id: 'pav43', name: 'Pavimento 43', collapsed: false,
    activities: [
      { id:'a5', name:'Instalação Hidráulica', icon:'hidraulica', start:dateToKey(2026,5,1),  end:dateToKey(2026,5,14), status:'andamento', progress:80 },
      { id:'a6', name:'Alvenaria',             icon:'alvenaria',  start:dateToKey(2026,5,1),  end:dateToKey(2026,5,12), status:'concluido', progress:100 },
      { id:'a7', name:'Revestimento',          icon:'revestimento',start:dateToKey(2026,5,13),end:dateToKey(2026,5,28), status:'prazo',     progress:20 },
    ]
  },
  {
    id: 'pav42', name: 'Pavimento 42', collapsed: false,
    activities: [
      { id:'a8',  name:'Estrutura',         icon:'estrutura',         start:dateToKey(2026,5,1), end:dateToKey(2026,5,10), status:'concluido', progress:100 },
      { id:'a9',  name:'Impermeabilização', icon:'impermeabilizacao', start:dateToKey(2026,5,1), end:dateToKey(2026,5,22), status:'planejado', progress:0 },
      { id:'a10', name:'Acabamento',        icon:'acabamento',        start:dateToKey(2026,5,1), end:dateToKey(2026,5,30), status:'atrasado',  progress:10 },
    ]
  },
]

const STORAGE_KEY = 'evo_planejamento'

// ─── Componente principal ────────────────────────────────────────────────────
export default function Planejamento({ onNav }) {
  const t = today()
  const [viewMonth, setViewMonth] = useState(t.m)
  const [viewYear,  setViewYear]  = useState(t.y)
  const [floors, setFloors] = useState(() => {
    try { const s = localStorage.getItem(STORAGE_KEY); return s ? JSON.parse(s) : SEED }
    catch { return SEED }
  })

  const [modal, setModal]       = useState(null) // null | 'floor' | 'activity' | 'edit' | 'delete'
  const [target, setTarget]     = useState(null) // dados do item em edição/exclusão

  // form
  const [fNome,     setFNome]     = useState('')
  const [fIcon,     setFIcon]     = useState('outro')
  const [fStart,    setFStart]    = useState('')
  const [fEnd,      setFEnd]      = useState('')
  const [fStatus,   setFStatus]   = useState('planejado')
  const [fProgress, setFProgress] = useState(0)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(floors))
  }, [floors])

  const days = daysInMonth(viewYear, viewMonth)
  const isCurrentMonth = t.m === viewMonth && t.y === viewYear

  // KPIs
  const all   = floors.flatMap(f => f.activities)
  const total = all.length
  const progGeral = total ? Math.round(all.reduce((s, a) => s + a.progress, 0) / total) : 0

  const kpis = [
    { val: `${progGeral}%`,                                          label: 'Concluído',         icon: '✅', cls: styles.kpiGreen  },
    { val: all.filter(a => a.status === 'andamento').length,        label: 'Em andamento',      icon: '▶', cls: styles.kpiAccent2 },
    { val: all.filter(a => a.status === 'prazo').length,            label: 'Próximos do prazo', icon: '⏰', cls: styles.kpiWarn   },
    { val: all.filter(a => a.status === 'atrasado').length,         label: 'Atrasados',         icon: '●', cls: styles.kpiRed    },
    { val: total,                                                    label: 'Total de serviços', icon: '▦', cls: styles.kpiMuted  },
  ]

  // Nav de mês
  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1) }
    else setViewMonth(m => m + 1)
  }

  function toggleFloor(id) {
    setFloors(fs => fs.map(f => f.id === id ? { ...f, collapsed: !f.collapsed } : f))
  }

  // ── Barra do Gantt ──
  function getBar(act) {
    const start = parseKey(act.start)
    const end   = parseKey(act.end)
    const startDate = new Date(start.y, start.m, start.d)
    const endDate   = new Date(end.y,   end.m,   end.d)
    const mStart    = new Date(viewYear, viewMonth, 1)
    const mEnd      = new Date(viewYear, viewMonth, days)
    if (endDate < mStart || startDate > mEnd) return null
    const visStart = startDate < mStart ? 1 : start.d
    const visEnd   = endDate   > mEnd   ? days : end.d
    return { col: visStart, span: visEnd - visStart + 1, meta: STATUS_META[act.status] || STATUS_META.planejado }
  }

  // ── CRUD ──
  function openAddFloor() {
    setFNome('')
    setModal('floor')
  }
  function handleAddFloor() {
    if (!fNome.trim()) return
    setFloors(fs => [{ id: 'f_' + Date.now(), name: fNome.trim(), collapsed: false, activities: [] }, ...fs])
    setModal(null)
  }

  function openAddActivity(floorId) {
    setTarget({ floorId })
    setFNome(''); setFIcon('outro'); setFStart(''); setFEnd(''); setFStatus('planejado'); setFProgress(0)
    setModal('activity')
  }
  function handleAddActivity() {
    if (!fNome.trim() || !fStart || !fEnd) return
    const act = { id: 'a_' + Date.now(), name: fNome, icon: fIcon, start: fStart, end: fEnd, status: fStatus, progress: Number(fProgress) }
    setFloors(fs => fs.map(f => f.id === target.floorId ? { ...f, activities: [...f.activities, act] } : f))
    setModal(null)
  }

  function openEdit(floorId, act) {
    setTarget({ floorId, act })
    setFNome(act.name); setFIcon(act.icon || 'outro'); setFStart(act.start); setFEnd(act.end)
    setFStatus(act.status); setFProgress(act.progress)
    setModal('edit')
  }
  function handleEdit() {
    if (!fNome.trim() || !fStart || !fEnd) return
    setFloors(fs => fs.map(f => {
      if (f.id !== target.floorId) return f
      return { ...f, activities: f.activities.map(a =>
        a.id === target.act.id
          ? { ...a, name: fNome, icon: fIcon, start: fStart, end: fEnd, status: fStatus, progress: Number(fProgress) }
          : a
      )}
    }))
    setModal(null)
  }

  function openDelete(type, floorId, actId) {
    setTarget({ type, floorId, actId })
    setModal('delete')
  }
  function handleDelete() {
    if (target.type === 'floor') {
      setFloors(fs => fs.filter(f => f.id !== target.floorId))
    } else {
      setFloors(fs => fs.map(f => f.id !== target.floorId ? f :
        { ...f, activities: f.activities.filter(a => a.id !== target.actId) }
      ))
    }
    setModal(null)
  }

  const COL_W    = 34
  const ROW_H    = 38
  const LABEL_W  = 300
  const SERV_W   = 180

  return (
    <div className={styles.page}>

      {/* ── Cabeçalho ── */}
      <div className={styles.head}>
        <div className={styles.breadcrumb}>
          <span className={styles.crumb} onClick={() => onNav?.('obras')}>Obras</span>
          <span className={styles.sep}>›</span>
          <span>Planejamento</span>
        </div>
        <div className={styles.headRow}>
          <div>
            <h1 className={styles.titulo}>Planejamento</h1>
            <p className={styles.sub}>Gráfico de Gantt · {MONTHS[viewMonth]} {viewYear}</p>
          </div>
          <div className={styles.headAcoes}>
            <button className="btn btn-ghost btn-sm">↓ Exportar</button>
            <button className="btn btn-primary" onClick={openAddFloor}>+ Novo Pavimento</button>
          </div>
        </div>

        {/* KPIs */}
        <div className={styles.kpiRow}>
          {kpis.map(k => (
            <div key={k.label} className={`${styles.kpiCard} ${k.cls}`}>
              <span className={styles.kpiIcon}>{k.icon}</span>
              <div>
                <div className={styles.kpiVal}>{k.val}</div>
                <div className={styles.kpiLabel}>{k.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <select className={styles.sel} value={viewMonth} onChange={e => setViewMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
          </select>
          <select className={styles.sel} value={viewYear} onChange={e => setViewYear(Number(e.target.value))}>
            {[2024, 2025, 2026, 2027, 2028].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className={styles.toolbarRight}>
          <button className="btn btn-ghost btn-sm" onClick={prevMonth}>‹</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setViewMonth(t.m); setViewYear(t.y) }}>Hoje</button>
          <button className="btn btn-ghost btn-sm" onClick={nextMonth}>›</button>
        </div>
      </div>

      {/* ── Gantt ── */}
      <div className={styles.ganttWrap}>
        <div style={{ minWidth: LABEL_W + SERV_W + days * COL_W }}>

          {/* Header dias */}
          <div className={styles.calHeader} style={{ paddingLeft: LABEL_W + SERV_W }}>
            {Array.from({ length: days }, (_, i) => i + 1).map(d => {
              const dow  = getDayOfWeek(viewYear, viewMonth, d)
              const wknd = isWeekend(viewYear, viewMonth, d)
              const isToday = isCurrentMonth && d === t.d
              return (
                <div
                  key={d}
                  className={`${styles.dayCol} ${wknd ? styles.dayWknd : ''} ${isToday ? styles.dayToday : ''}`}
                  style={{ width: COL_W, minWidth: COL_W }}
                >
                  <span className={styles.dayDow}>{DAYS_SHORT[dow]}</span>
                  <span className={styles.dayNum}>{String(d).padStart(2, '0')}</span>
                </div>
              )
            })}
          </div>

          {/* Cabeçalho colunas de label */}
          <div className={styles.colHeaders}>
            <div className={styles.colPav} style={{ width: LABEL_W, minWidth: LABEL_W }}>Pavimento</div>
            <div className={styles.colServ} style={{ width: SERV_W, minWidth: SERV_W }}>Serviço</div>
            <div style={{ flex: 1 }} />
          </div>

          {/* Pavimentos */}
          {floors.map(floor => (
            <div key={floor.id}>
              {/* Floor header */}
              <div className={styles.floorRow} style={{ height: ROW_H }}>
                <div className={styles.floorLabel} style={{ width: LABEL_W, minWidth: LABEL_W }}>
                  <button className={styles.chevronBtn}
                    onClick={() => toggleFloor(floor.id)}
                    style={{ transform: floor.collapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</button>
                  <span className={styles.floorName}>{floor.name}</span>
                  <span className={styles.floorCount}>({floor.activities.length})</span>
                  <div className={styles.floorAcoes}>
                    <button className={styles.btnAdd} onClick={() => openAddActivity(floor.id)} title="Adicionar serviço">+</button>
                    <button className={styles.btnDel} onClick={() => openDelete('floor', floor.id)} title="Excluir pavimento">✕</button>
                  </div>
                </div>
                {/* Célula de serviço vazia no header */}
                <div className={styles.servCell} style={{ width: SERV_W, minWidth: SERV_W }} />
                {/* Fundo do grid */}
                <div className={styles.gridTrack} style={{ flex: 1 }}>
                  {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                    <div key={d}
                      className={`${styles.cell} ${isWeekend(viewYear, viewMonth, d) ? styles.cellWknd : ''}`}
                      style={{ width: COL_W, minWidth: COL_W, height: ROW_H }}
                    />
                  ))}
                </div>
              </div>

              {/* Atividades */}
              {!floor.collapsed && floor.activities.map(act => {
                const bar  = getBar(act)
                const meta = STATUS_META[act.status] || STATUS_META.planejado
                return (
                  <div key={act.id} className={styles.actRow} style={{ height: ROW_H }}>
                    {/* Pavimento col (vazio nas atividades) */}
                    <div className={styles.actPavCol} style={{ width: LABEL_W, minWidth: LABEL_W }} />

                    {/* Serviço label */}
                    <div className={styles.actLabel} style={{ width: SERV_W, minWidth: SERV_W }}>
                      <span className={styles.actIcon}>{ICONS[act.icon] || '🔧'}</span>
                      <span className={styles.actName}>{act.name}</span>
                      <div className={styles.actAcoes}>
                        <button className={styles.btnEdit} onClick={() => openEdit(floor.id, act)} title="Editar">✏</button>
                        <button className={styles.btnDel2} onClick={() => openDelete('activity', floor.id, act.id)} title="Excluir">✕</button>
                      </div>
                    </div>

                    {/* Grid + barra */}
                    <div className={styles.gridTrack} style={{ flex: 1, position: 'relative' }}>
                      {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                        <div key={d}
                          className={`${styles.cell} ${isWeekend(viewYear, viewMonth, d) ? styles.cellWknd : ''}`}
                          style={{ width: COL_W, minWidth: COL_W, height: ROW_H }}
                        />
                      ))}

                      {/* Linha hoje */}
                      {isCurrentMonth && (
                        <div className={styles.todayLine}
                          style={{ left: (t.d - 1) * COL_W + COL_W / 2 }} />
                      )}

                      {/* Barra */}
                      {bar && (
                        <div
                          className={`${styles.bar} ${act.status === 'planejado' ? styles.barPlanejado : ''}`}
                          style={{
                            left: (bar.col - 1) * COL_W + 3,
                            width: bar.span * COL_W - 6,
                            background: act.status === 'planejado' ? undefined : meta.color,
                          }}
                          onClick={() => openEdit(floor.id, act)}
                        >
                          {act.status !== 'planejado' && act.progress > 0 && (
                            <div className={styles.barProgress} style={{ width: `${act.progress}%` }} />
                          )}
                          <span className={styles.barLabel}>{act.progress}%</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          {/* Legenda */}
          <div className={styles.legenda}>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <div key={k} className={styles.legendaItem}>
                <div className={`${styles.legendaDot} ${k === 'planejado' ? styles.legendaDotPlan : ''}`}
                  style={{ background: k === 'planejado' ? undefined : v.color }} />
                <span>{v.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Modais ─── */}
      {modal && (
        <div className="modal-bg" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>

            {/* Adicionar Pavimento */}
            {modal === 'floor' && (
              <>
                <h3>Novo Pavimento</h3>
                <div className="fg">
                  <label>Nome do Pavimento</label>
                  <input className="input" value={fNome} onChange={e => setFNome(e.target.value)}
                    placeholder="Ex: Pavimento 45"
                    onKeyDown={e => e.key === 'Enter' && handleAddFloor()} autoFocus />
                </div>
                <div className="modal-foot">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
                  <button className="btn btn-primary" onClick={handleAddFloor}>Adicionar</button>
                </div>
              </>
            )}

            {/* Adicionar / Editar atividade */}
            {(modal === 'activity' || modal === 'edit') && (
              <>
                <h3>{modal === 'edit' ? 'Editar Serviço' : 'Novo Serviço'}</h3>
                <div className="fg">
                  <label>Nome</label>
                  <input className="input" value={fNome} onChange={e => setFNome(e.target.value)} autoFocus />
                </div>
                <div className="form-row">
                  <div className="fg">
                    <label>Tipo / Ícone</label>
                    <select className="input" value={fIcon} onChange={e => setFIcon(e.target.value)}>
                      {Object.entries(ICONS).map(([k, v]) => <option key={k} value={k}>{v} {k}</option>)}
                    </select>
                  </div>
                  <div className="fg">
                    <label>Status</label>
                    <select className="input" value={fStatus} onChange={e => setFStatus(e.target.value)}>
                      {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                  <div className="fg">
                    <label>Data Início</label>
                    <input type="date" className="input" value={fStart} onChange={e => setFStart(e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Data Fim</label>
                    <input type="date" className="input" value={fEnd} onChange={e => setFEnd(e.target.value)} />
                  </div>
                </div>
                <div className="fg">
                  <label>Progresso: {fProgress}%</label>
                  <input type="range" min={0} max={100} value={fProgress}
                    onChange={e => setFProgress(e.target.value)}
                    style={{ width: '100%', accentColor: 'var(--accent)' }} />
                </div>
                <div className="modal-foot">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
                  <button className="btn btn-primary" onClick={modal === 'edit' ? handleEdit : handleAddActivity}>
                    {modal === 'edit' ? 'Salvar' : 'Adicionar'}
                  </button>
                </div>
              </>
            )}

            {/* Confirmar exclusão */}
            {modal === 'delete' && (
              <>
                <h3>Confirmar exclusão</h3>
                <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                  {target?.type === 'floor'
                    ? 'Excluir este pavimento e todos os seus serviços?'
                    : 'Excluir este serviço?'}
                </p>
                <div className="modal-foot">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
                  <button className="btn" style={{ background: '#c0392b', color: '#fff' }} onClick={handleDelete}>Excluir</button>
                </div>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  )
}