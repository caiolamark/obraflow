import { useState, useEffect, useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './Planejamento.module.css'
import DuracaoTab from './DuracaoTab'

// ─── Helpers de data ─────────────────────────────────────────────────────
const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const DAYS_SHORT = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

function daysInMonth(year, month) { return new Date(year, month + 1, 0).getDate() }
function getDayOfWeek(year, month, day) { return new Date(year, month, day).getDay() }
function isWeekend(year, month, day) { const d = getDayOfWeek(year, month, day); return d === 0 || d === 6 }
function parseKey(key) { const [y, m, d] = key.split('-').map(Number); return { y, m: m - 1, d } }
function today() { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() } }
function addDias(dateStr, dias) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + Math.ceil(dias))
  return d.toISOString().slice(0, 10)
}
function fmtData(d) { if (!d) return '—'; return new Date(d).toLocaleDateString('pt-BR') }

const STATUS_META = {
  concluido: { label: 'Concluído',      color: 'var(--accent)',  bg: 'rgba(26,92,42,.12)'   },
  andamento: { label: 'Em andamento',   color: 'var(--accent2)', bg: 'rgba(106,191,62,.12)' },
  prazo:     { label: 'Próx. do prazo', color: 'var(--warn)',    bg: 'rgba(176,125,16,.12)' },
  atrasado:  { label: 'Atrasado',       color: '#c0392b',        bg: 'rgba(192,57,43,.12)'  },
  planejado: { label: 'Planejado',      color: 'var(--muted)',   bg: 'rgba(122,116,104,.12)' },
}

function iconePorNome(nome = '') {
  const n = nome.toLowerCase()
  if (n.includes('elétric')) return '⚡'
  if (n.includes('hidráulic')) return '💧'
  if (n.includes('drywall')) return '🧱'
  if (n.includes('piso')) return '🟫'
  if (n.includes('pintura')) return '🎨'
  if (n.includes('alvenaria')) return '🪨'
  if (n.includes('revestimento')) return '🔲'
  if (n.includes('estrutura') || n.includes('forma') || n.includes('armaç')) return '🏗️'
  if (n.includes('imperme')) return '🛡️'
  return '🔧'
}

const COL_W = 34
const ROW_H = 38
const LABEL_W = 300
const SERV_W = 180
const PAGE_SIZE = 10

const TABS = [
  { id: 'gantt',       label: 'Gráfico de Gantt',              icon: '📅' },
  { id: 'indicadores', label: 'Indicadores de Produtividade',   icon: '📊' },
  { id: 'duracao',     label: 'Nova Duração',                  icon: '➕' },
]

// ════════════════════════════════════════════════════════════════════════
// COMPONENTE PRINCIPAL — dono dos dados compartilhados pelas 3 abas
// ════════════════════════════════════════════════════════════════════════
export default function Planejamento({ onNav }) {
  const { obraAtiva } = useApp()
  const [tab, setTab] = useState('gantt')

  // dados compartilhados
  const [pavimentos, setPavimentos] = useState([])
  const [atividades, setAtividades] = useState([])
  const [indicadores, setIndicadores] = useState([]) // todos, com join de atividades
  const [equipes, setEquipes] = useState([])
  const [ganttRows, setGanttRows] = useState([])
  const [loading, setLoading] = useState(false)

  // modais do Gantt (pavimento novo / editar serviço / excluir)
  const [modal, setModal] = useState(null) // null | 'floor' | 'edit' | 'delete'
  const [target, setTarget] = useState(null)
  const [fNomePav, setFNomePav] = useState('')
  const [fQuantidade, setFQuantidade] = useState('')
  const [fMultiplicador, setFMultiplicador] = useState(1)
  const [fDataInicio, setFDataInicio] = useState('')
  const [fStatus, setFStatus] = useState('planejado')
  const [fProgresso, setFProgresso] = useState(0)

  useEffect(() => { if (obraAtiva) carregarTudo() }, [obraAtiva])

  async function carregarTudo() {
    setLoading(true)
    const { data: pavs } = await supabase.from('obra_pavimentos').select('*').eq('obra_id', obraAtiva.id).order('nome')
    const { data: ativs } = await supabase.from('atividades').select('*').order('nome')
    const { data: inds } = await supabase
      .from('indicadores_produtividade')
      .select('*, atividades(nome, unidade_medida, tipo_atividade)')
      .order('codigo')
    const { data: eqs } = await supabase.from('equipes').select('*').eq('obra_id', obraAtiva.id).order('nome')

    setPavimentos(pavs || [])
    setAtividades(ativs || [])
    setIndicadores(inds || [])
    setEquipes(eqs || [])

    const pavIds = (pavs || []).map(p => p.id)
    if (pavIds.length) {
      const { data: gantt, error } = await supabase
        .from('vw_gantt')
        .select('*, cronograma!inner(progresso_pct)')
        .in('pavimento_id', pavIds)
      if (error) { console.error(error.message); setGanttRows([]) }
      else setGanttRows(gantt || [])
    } else {
      setGanttRows([])
    }
    setLoading(false)
  }

  const indicadoresAtivos = useMemo(() => indicadores.filter(i => i.status === 'ATIVO'), [indicadores])

  const floors = useMemo(() => {
    return pavimentos.map(p => ({
      id: p.id,
      name: p.nome,
      activities: ganttRows
        .filter(r => r.pavimento_id === p.id)
        .map(r => ({
          id: r.cronograma_id,
          quantitativo_id: r.quantitativo_id,
          name: r.atividade_nome,
          icon: iconePorNome(r.atividade_nome),
          start: r.start,
          end: r.end,
          status: r.status,
          progress: r.cronograma?.progresso_pct ?? 0,
          quantidade: r.quantidade,
          multiplicador: r.multiplicador_equipes,
          produtividade: r.produtividade_padrao,
        })),
    }))
  }, [pavimentos, ganttRows])

  // ── Pavimento ──
  function openAddFloor() { setFNomePav(''); setModal('floor') }
  async function handleAddFloor() {
    if (!fNomePav.trim()) return
    const { error } = await supabase.from('obra_pavimentos').insert([{ obra_id: obraAtiva.id, nome: fNomePav.trim(), tipo: 'outro' }])
    if (error) { alert('Erro ao criar pavimento: ' + error.message); return }
    setModal(null)
    carregarTudo()
  }

  // ── "+" de um pavimento no Gantt → manda pra aba Duração ──
  function irParaDuracao() {
    setTab('duracao')
  }

  // ── Editar serviço já lançado (modal rápido, continua no Gantt) ──
  function openEdit(act) {
    const row = ganttRows.find(r => r.cronograma_id === act.id)
    setTarget({ act, row })
    setFQuantidade(row.quantidade)
    setFMultiplicador(row.multiplicador_equipes)
    setFDataInicio(row.start)
    setFStatus(row.status)
    setFProgresso(act.progress)
    setModal('edit')
  }

  async function handleEdit() {
    const { row, act } = target
    const produtividade = row.produtividade_padrao
    const quantidade = Number(fQuantidade)
    const multiplicador = Number(fMultiplicador) || 1
    const duracao = quantidade / (produtividade * multiplicador)
    const dataFim = addDias(fDataInicio, duracao)

    await supabase.from('quantitativos').update({ quantidade }).eq('id', row.quantitativo_id)
    await supabase.from('cronograma').update({
      duracao_dias_calc: duracao,
      data_inicio_prevista: fDataInicio,
      data_fim_prevista: dataFim,
      status: fStatus,
      progresso_pct: Number(fProgresso),
    }).eq('id', act.id)

    setModal(null)
    carregarTudo()
  }

  // ── Excluir ──
  function openDelete(type, payload) { setTarget({ type, ...payload }); setModal('delete') }
  async function handleDelete() {
    if (target.type === 'floor') {
      await supabase.from('obra_pavimentos').delete().eq('id', target.pavimentoId)
    } else {
      await supabase.from('quantitativos').delete().eq('id', target.quantitativoId)
    }
    setModal(null)
    carregarTudo()
  }

  // ── Resolve (ou cria) a equipe pelo nome digitado na aba de Duração ──
  async function resolverEquipeId(nome, composicaoSugerida) {
    if (!nome.trim()) return null
    const existente = equipes.find(e => e.nome.toLowerCase() === nome.trim().toLowerCase())
    if (existente) return existente.id
    const { data, error } = await supabase.from('equipes')
      .insert([{ obra_id: obraAtiva.id, nome: nome.trim(), composicao: composicaoSugerida || '', qtd_profissionais: 1 }])
      .select().single()
    if (error) { alert('Erro ao criar equipe: ' + error.message); return null }
    return data.id
  }

  // ── Salva UMA linha da tabela de Duração (Pavimento × EAP) ──
  async function salvarDuracao({ pavimentoId, atividadeId, quantidade, indicadorId, equipeNome, multiplicador, dataInicio, status, progresso }) {
    const indicador = indicadores.find(i => i.id === indicadorId)
    const atividade = atividades.find(a => a.id === atividadeId)
    const equipeId = await resolverEquipeId(equipeNome, indicador?.composicao_equipe)
    if (!equipeId) return false

    const mult = Number(multiplicador) || 1
    const duracao = Number(quantidade) / (indicador.produtividade_padrao * mult)
    const dataFim = addDias(dataInicio, duracao)

    const { data: quant, error: e1 } = await supabase.from('quantitativos').insert([{
      pavimento_id: pavimentoId,
      atividade_id: atividadeId,
      indicador_id: indicadorId,
      quantidade: Number(quantidade),
      unidade: (atividade?.unidade_medida || '').split('/')[0],
    }]).select().single()
    if (e1) { alert('Erro ao salvar quantitativo: ' + e1.message); return false }

    const { data: aloc, error: e2 } = await supabase.from('alocacoes').insert([{
      quantitativo_id: quant.id,
      equipe_id: equipeId,
      data_inicio: dataInicio,
      multiplicador_equipes: mult,
    }]).select().single()
    if (e2) { alert('Erro ao salvar alocação: ' + e2.message); return false }

    const { error: e3 } = await supabase.from('cronograma').insert([{
      alocacao_id: aloc.id,
      duracao_dias_calc: duracao,
      data_inicio_prevista: dataInicio,
      data_fim_prevista: dataFim,
      status,
      progresso_pct: Number(progresso) || 0,
    }])
    if (e3) { alert('Erro ao salvar cronograma: ' + e3.message); return false }

    // fica na aba Duração (não troca de aba) pra continuar lançando outras linhas
    await carregarTudo()
    return true
  }

  // Estado vazio: agora o Planejamento tem entrada própria no menu lateral,
  // então dá pra chegar aqui sem ter escolhido uma obra.
  if (!obraAtiva) return (
    <div style={{ textAlign: 'center', padding: '60px 20px' }}>
      <div style={{ fontSize: 40 }}>📅</div>
      <div style={{ fontWeight: 700, margin: '8px 0 4px' }}>Nenhuma obra selecionada</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
        Selecione uma obra para ver o planejamento.
      </div>
      <button className="btn btn-primary" onClick={() => onNav?.('obras')}>→ Ir para Obras</button>
    </div>
  )

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div className={styles.breadcrumb}>
          <span>Planejamento</span>
          <span className={styles.sep}>›</span>
          <span>{obraAtiva.nome}</span>
        </div>
        <div className={styles.headRow}>
          <div>
            <h1 className={styles.titulo}>Planejamento</h1>
            <p className={styles.sub}>Cronograma, indicadores e composição de durações da obra</p>
          </div>
          <div className={styles.headAcoes}>
            {tab === 'gantt' && <>
              <button className="btn btn-ghost btn-sm">↓ Exportar</button>
              <button className="btn btn-primary" onClick={openAddFloor}>+ Novo Pavimento</button>
            </>}
            {tab === 'indicadores' && <>
              <button className="btn btn-ghost btn-sm">↑ Importar Indicadores</button>
              <button className="btn btn-primary" onClick={() => document.getElementById('form-novo-indicador')?.scrollIntoView({ behavior: 'smooth' })}>+ Adicionar Indicador</button>
            </>}
          </div>
        </div>
      </div>

      {/* ── Abas ── */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border, #eee)', margin: '4px 0 20px' }}>
        {TABS.map(tb => (
          <button key={tb.id} onClick={() => setTab(tb.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '10px 16px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 13,
              fontWeight: tab === tb.id ? 700 : 400,
              borderBottom: tab === tb.id ? '2px solid var(--accent)' : '2px solid transparent',
              color: tab === tb.id ? 'inherit' : 'var(--muted)',
            }}>
            <span>{tb.icon}</span>{tb.label}
          </button>
        ))}
      </div>

      {loading && <div style={{ padding: 12, fontSize: 12, color: 'var(--muted)' }}>Carregando dados da obra…</div>}

      {tab === 'gantt' && (
        <GanttTab
          floors={floors}
          onAddActivity={irParaDuracao}
          onEdit={openEdit}
          onDeleteFloor={pavimentoId => openDelete('floor', { pavimentoId })}
          onDeleteActivity={quantitativoId => openDelete('activity', { quantitativoId })}
        />
      )}

      {tab === 'indicadores' && (
        <IndicadoresTab
          indicadores={indicadores}
          atividades={atividades}
          onRecarregar={carregarTudo}
        />
      )}

      {tab === 'duracao' && (
        <DuracaoTab
          pavimentos={pavimentos}
          atividades={atividades}
          indicadores={indicadoresAtivos}
          equipes={equipes}
          floors={floors}
          onSalvarLinha={salvarDuracao}
          onIrParaGantt={() => setTab('gantt')}
          onIrParaIndicadores={() => setTab('indicadores')}
        />
      )}

      {/* ── Modais do Gantt (pavimento novo / editar / excluir) ── */}
      {modal && (
        <div className="modal-bg" onClick={() => setModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>

            {modal === 'floor' && (
              <>
                <h3>Novo Pavimento</h3>
                <div className="fg">
                  <label>Nome do Pavimento</label>
                  <input className="input" value={fNomePav} onChange={e => setFNomePav(e.target.value)}
                    placeholder="Ex: Pavimento 45" onKeyDown={e => e.key === 'Enter' && handleAddFloor()} autoFocus />
                </div>
                <div className="modal-foot">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
                  <button className="btn btn-primary" onClick={handleAddFloor}>Adicionar</button>
                </div>
              </>
            )}

            {modal === 'edit' && (
              <>
                <h3>Editar Serviço</h3>
                <div className="form-row">
                  <div className="fg">
                    <label>Quantidade</label>
                    <input className="input" type="number" step="0.01" value={fQuantidade} onChange={e => setFQuantidade(e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Nº equipes em paralelo</label>
                    <input className="input" type="number" min="1" step="0.5" value={fMultiplicador} onChange={e => setFMultiplicador(e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Data Início</label>
                    <input className="input" type="date" value={fDataInicio} onChange={e => setFDataInicio(e.target.value)} />
                  </div>
                  <div className="fg">
                    <label>Status</label>
                    <select className="input" value={fStatus} onChange={e => setFStatus(e.target.value)}>
                      {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                </div>
                <div className="fg">
                  <label>Progresso: {fProgresso}%</label>
                  <input type="range" min={0} max={100} value={fProgresso} onChange={e => setFProgresso(e.target.value)} style={{ width: '100%', accentColor: 'var(--accent)' }} />
                </div>
                <div className="modal-foot">
                  <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancelar</button>
                  <button className="btn btn-primary" onClick={handleEdit}>Salvar</button>
                </div>
              </>
            )}

            {modal === 'delete' && (
              <>
                <h3>Confirmar exclusão</h3>
                <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 8 }}>
                  {target?.type === 'floor' ? 'Excluir este pavimento e todos os seus serviços?' : 'Excluir este serviço?'}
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

// ════════════════════════════════════════════════════════════════════════
// ABA 1 — GRÁFICO DE GANTT
// ════════════════════════════════════════════════════════════════════════
function GanttTab({ floors, onAddActivity, onEdit, onDeleteFloor, onDeleteActivity }) {
  const t = today()
  const [viewMonth, setViewMonth] = useState(t.m)
  const [viewYear, setViewYear] = useState(t.y)
  const [collapsed, setCollapsed] = useState(new Set())

  const days = daysInMonth(viewYear, viewMonth)
  const isCurrentMonth = t.m === viewMonth && t.y === viewYear

  const all = floors.flatMap(f => f.activities)
  const total = all.length
  const progGeral = total ? Math.round(all.reduce((s, a) => s + a.progress, 0) / total) : 0
  const kpis = [
    { val: `${progGeral}%`, label: 'Concluído', icon: '✅', cls: styles.kpiGreen },
    { val: all.filter(a => a.status === 'andamento').length, label: 'Em andamento', icon: '▶', cls: styles.kpiAccent2 },
    { val: all.filter(a => a.status === 'prazo').length, label: 'Próximos do prazo', icon: '⏰', cls: styles.kpiWarn },
    { val: all.filter(a => a.status === 'atrasado').length, label: 'Atrasados', icon: '●', cls: styles.kpiRed },
    { val: total, label: 'Total de serviços', icon: '▦', cls: styles.kpiMuted },
  ]

  function prevMonth() { if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1) } else setViewMonth(m => m - 1) }
  function nextMonth() { if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1) } else setViewMonth(m => m + 1) }
  function toggleFloor(id) { setCollapsed(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n }) }

  function getBar(act) {
    const start = parseKey(act.start), end = parseKey(act.end)
    const startDate = new Date(start.y, start.m, start.d), endDate = new Date(end.y, end.m, end.d)
    const mStart = new Date(viewYear, viewMonth, 1), mEnd = new Date(viewYear, viewMonth, days)
    if (endDate < mStart || startDate > mEnd) return null
    const visStart = startDate < mStart ? 1 : start.d
    const visEnd = endDate > mEnd ? days : end.d
    return { col: visStart, span: visEnd - visStart + 1, meta: STATUS_META[act.status] || STATUS_META.planejado }
  }

  return (
    <>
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

      <div className={styles.ganttWrap}>
        <div style={{ minWidth: LABEL_W + SERV_W + days * COL_W }}>
          <div className={styles.calHeader} style={{ paddingLeft: LABEL_W + SERV_W }}>
            {Array.from({ length: days }, (_, i) => i + 1).map(d => {
              const dow = getDayOfWeek(viewYear, viewMonth, d)
              const wknd = isWeekend(viewYear, viewMonth, d)
              const isToday = isCurrentMonth && d === t.d
              return (
                <div key={d} className={`${styles.dayCol} ${wknd ? styles.dayWknd : ''} ${isToday ? styles.dayToday : ''}`} style={{ width: COL_W, minWidth: COL_W }}>
                  <span className={styles.dayDow}>{DAYS_SHORT[dow]}</span>
                  <span className={styles.dayNum}>{String(d).padStart(2, '0')}</span>
                </div>
              )
            })}
          </div>

          <div className={styles.colHeaders}>
            <div className={styles.colPav} style={{ width: LABEL_W, minWidth: LABEL_W }}>Pavimento</div>
            <div className={styles.colServ} style={{ width: SERV_W, minWidth: SERV_W }}>Serviço</div>
            <div style={{ flex: 1 }} />
          </div>

          {floors.map(floor => (
            <div key={floor.id}>
              <div className={styles.floorRow} style={{ height: ROW_H }}>
                <div className={styles.floorLabel} style={{ width: LABEL_W, minWidth: LABEL_W }}>
                  <button className={styles.chevronBtn} onClick={() => toggleFloor(floor.id)}
                    style={{ transform: collapsed.has(floor.id) ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</button>
                  <span className={styles.floorName}>{floor.name}</span>
                  <span className={styles.floorCount}>({floor.activities.length})</span>
                  <div className={styles.floorAcoes}>
                    <button className={styles.btnAdd} onClick={() => onAddActivity(floor.id)} title="Adicionar serviço (aba Duração)">+</button>
                    <button className={styles.btnDel} onClick={() => onDeleteFloor(floor.id)} title="Excluir pavimento">✕</button>
                  </div>
                </div>
                <div className={styles.servCell} style={{ width: SERV_W, minWidth: SERV_W }} />
                <div className={styles.gridTrack} style={{ flex: 1 }}>
                  {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                    <div key={d} className={`${styles.cell} ${isWeekend(viewYear, viewMonth, d) ? styles.cellWknd : ''}`} style={{ width: COL_W, minWidth: COL_W, height: ROW_H }} />
                  ))}
                </div>
              </div>

              {!collapsed.has(floor.id) && floor.activities.map(act => {
                const bar = getBar(act)
                const meta = STATUS_META[act.status] || STATUS_META.planejado
                return (
                  <div key={act.id} className={styles.actRow} style={{ height: ROW_H }}>
                    <div className={styles.actPavCol} style={{ width: LABEL_W, minWidth: LABEL_W }} />
                    <div className={styles.actLabel} style={{ width: SERV_W, minWidth: SERV_W }}>
                      <span className={styles.actIcon}>{act.icon}</span>
                      <span className={styles.actName}>{act.name}</span>
                      <div className={styles.actAcoes}>
                        <button className={styles.btnEdit} onClick={() => onEdit(act)} title="Editar">✏</button>
                        <button className={styles.btnDel2} onClick={() => onDeleteActivity(act.quantitativo_id)} title="Excluir">✕</button>
                      </div>
                    </div>
                    <div className={styles.gridTrack} style={{ flex: 1, position: 'relative' }}>
                      {Array.from({ length: days }, (_, i) => i + 1).map(d => (
                        <div key={d} className={`${styles.cell} ${isWeekend(viewYear, viewMonth, d) ? styles.cellWknd : ''}`} style={{ width: COL_W, minWidth: COL_W, height: ROW_H }} />
                      ))}
                      {isCurrentMonth && <div className={styles.todayLine} style={{ left: (t.d - 1) * COL_W + COL_W / 2 }} />}
                      {bar && (
                        <div className={`${styles.bar} ${act.status === 'planejado' ? styles.barPlanejado : ''}`}
                          style={{ left: (bar.col - 1) * COL_W + 3, width: bar.span * COL_W - 6, background: act.status === 'planejado' ? undefined : meta.color }}
                          onClick={() => onEdit(act)}>
                          {act.status !== 'planejado' && act.progress > 0 && <div className={styles.barProgress} style={{ width: `${act.progress}%` }} />}
                          <span className={styles.barLabel}>{act.progress}%</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          <div className={styles.legenda}>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <div key={k} className={styles.legendaItem}>
                <div className={`${styles.legendaDot} ${k === 'planejado' ? styles.legendaDotPlan : ''}`} style={{ background: k === 'planejado' ? undefined : v.color }} />
                <span>{v.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

// ════════════════════════════════════════════════════════════════════════
// ABA 2 — INDICADORES DE PRODUTIVIDADE
// ════════════════════════════════════════════════════════════════════════
function IndicadoresTab({ indicadores, atividades, onRecarregar }) {
  const [historico, setHistorico] = useState([])
  const [selecionadoId, setSelecionadoId] = useState(indicadores[0]?.id ?? null)
  const [usadosCount, setUsadosCount] = useState(0)

  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroUnidade, setFiltroUnidade] = useState('')
  const [pagina, setPagina] = useState(1)

  const [fCodigo, setFCodigo] = useState('')
  const [fAtividadeNome, setFAtividadeNome] = useState('')
  const [fUnidade, setFUnidade] = useState('')
  const [fProdutividade, setFProdutividade] = useState('')
  const [fEquipe, setFEquipe] = useState('')
  const [fFonte, setFFonte] = useState('')

  useEffect(() => {
    if (!selecionadoId && indicadores.length) setSelecionadoId(indicadores[0].id)
  }, [indicadores, selecionadoId])

  useEffect(() => { if (selecionadoId) carregarHistorico(selecionadoId) }, [selecionadoId])

  useEffect(() => {
    supabase.from('quantitativos').select('indicador_id', { count: 'exact', head: true })
      .then(({ count }) => setUsadosCount(count || 0))
  }, [indicadores])

  async function carregarHistorico(id) {
    const { data } = await supabase.from('historico_indicador').select('*').eq('indicador_id', id).order('data_referencia', { ascending: false })
    setHistorico(data || [])
  }

  const selecionado = indicadores.find(i => i.id === selecionadoId)
  const tiposUnicos = useMemo(() => [...new Set(atividades.map(a => a.tipo_atividade).filter(Boolean))], [atividades])
  const unidadesUnicas = useMemo(() => [...new Set(atividades.map(a => a.unidade_medida).filter(Boolean))], [atividades])

  const filtrados = useMemo(() => {
    return indicadores.filter(i => {
      const nome = i.atividades?.nome || ''
      if (busca && !nome.toLowerCase().includes(busca.toLowerCase()) && !i.codigo.includes(busca)) return false
      if (filtroTipo && i.atividades?.tipo_atividade !== filtroTipo) return false
      if (filtroUnidade && i.atividades?.unidade_medida !== filtroUnidade) return false
      return true
    })
  }, [indicadores, busca, filtroTipo, filtroUnidade])

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE))
  const paginaAtual = filtrados.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE)

  const ultimaAtualizacao = useMemo(() => {
    if (!indicadores.length) return null
    return indicadores.reduce((max, i) => (i.updated_at > max ? i.updated_at : max), indicadores[0].updated_at)
  }, [indicadores])

  async function resolverAtividadeId() {
    const existente = atividades.find(a => a.nome.toLowerCase() === fAtividadeNome.trim().toLowerCase())
    if (existente) return existente.id
    const { data, error } = await supabase.from('atividades').insert([{
      codigo: fCodigo.trim(),
      nome: fAtividadeNome.trim(),
      unidade_medida: `${fUnidade.trim()}/dia`,
      tipo_atividade: null,
    }]).select().single()
    if (error) { alert('Erro ao criar atividade: ' + error.message); return null }
    return data.id
  }

  async function handleSalvarIndicador() {
    if (!fCodigo.trim() || !fAtividadeNome.trim() || !fUnidade.trim() || !fProdutividade || !fEquipe.trim() || !fFonte.trim()) {
      alert('Preencha todos os campos antes de salvar.')
      return
    }
    const atividadeId = await resolverAtividadeId()
    if (!atividadeId) return

    const { error } = await supabase.from('indicadores_produtividade').insert([{
      atividade_id: atividadeId,
      codigo: fCodigo.trim(),
      produtividade_padrao: Number(fProdutividade),
      composicao_equipe: fEquipe.trim(),
      fonte: fFonte.trim(),
      data_referencia: new Date().toISOString().slice(0, 10),
      status: 'ATIVO',
    }])
    if (error) { alert('Erro ao salvar indicador: ' + error.message); return }

    setFCodigo(''); setFAtividadeNome(''); setFUnidade(''); setFProdutividade(''); setFEquipe(''); setFFonte('')
    onRecarregar()
  }

  const cardStyle = { padding: '16px', display: 'flex', alignItems: 'center', gap: 12 }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, marginBottom: 20 }}>
        <div className="card" style={cardStyle}>
          <span style={{ fontSize: 22 }}>🧮</span>
          <div><div style={{ fontSize: 20, fontWeight: 700 }}>{indicadores.length}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>Indicadores cadastrados</div></div>
        </div>
        <div className="card" style={cardStyle}>
          <span style={{ fontSize: 22 }}>🗂️</span>
          <div><div style={{ fontSize: 20, fontWeight: 700 }}>{atividades.length}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>Tipos de atividades</div></div>
        </div>
        <div className="card" style={cardStyle}>
          <span style={{ fontSize: 22 }}>🕒</span>
          <div><div style={{ fontSize: 20, fontWeight: 700 }}>{fmtData(ultimaAtualizacao)}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>Base atualizada</div></div>
        </div>
        <div className="card" style={cardStyle}>
          <span style={{ fontSize: 22 }}>🏗️</span>
          <div><div style={{ fontSize: 20, fontWeight: 700 }}>{usadosCount}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>Indicadores em uso</div></div>
        </div>
        <div className="card" style={cardStyle}>
          <span style={{ fontSize: 22 }}>📏</span>
          <div><div style={{ fontSize: 20, fontWeight: 700 }}>{unidadesUnicas.length}</div><div style={{ fontSize: 11, color: 'var(--muted)' }}>Tipos diferentes</div></div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, alignItems: 'start' }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Banco de Indicadores</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input className="input" placeholder="Buscar por código ou atividade..." value={busca} onChange={e => { setBusca(e.target.value); setPagina(1) }} style={{ flex: 1 }} />
            <select className="input" value={filtroTipo} onChange={e => { setFiltroTipo(e.target.value); setPagina(1) }}>
              <option value="">Todos os tipos</option>
              {tiposUnicos.map(tp => <option key={tp} value={tp}>{tp}</option>)}
            </select>
            <select className="input" value={filtroUnidade} onChange={e => { setFiltroUnidade(e.target.value); setPagina(1) }}>
              <option value="">Todas as unidades</option>
              {unidadesUnicas.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', fontSize: 11, color: 'var(--muted)', borderBottom: '1px solid var(--border, #eee)' }}>
                <th style={{ padding: 8 }}>CÓDIGO</th>
                <th style={{ padding: 8 }}>ATIVIDADE</th>
                <th style={{ padding: 8 }}>UNIDADE</th>
                <th style={{ padding: 8 }}>PRODUTIVIDADE</th>
                <th style={{ padding: 8 }}>COMPOSIÇÃO</th>
                <th style={{ padding: 8 }}>FONTE</th>
                <th style={{ padding: 8 }}></th>
              </tr>
            </thead>
            <tbody>
              {paginaAtual.map(i => (
                <tr key={i.id} onClick={() => setSelecionadoId(i.id)}
                  style={{ cursor: 'pointer', background: i.id === selecionadoId ? 'var(--surface2, #eafaf0)' : 'transparent', borderBottom: '1px solid var(--border, #f4f4f4)' }}>
                  <td style={{ padding: 8 }}>{i.codigo}</td>
                  <td style={{ padding: 8 }}>{i.atividades?.nome}</td>
                  <td style={{ padding: 8 }}>{i.atividades?.unidade_medida}</td>
                  <td style={{ padding: 8 }}>{Number(i.produtividade_padrao).toFixed(2)}</td>
                  <td style={{ padding: 8 }}>{i.composicao_equipe}</td>
                  <td style={{ padding: 8 }}>{i.fonte}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>👁</td>
                </tr>
              ))}
              {!paginaAtual.length && (
                <tr><td colSpan={7} style={{ padding: 16, textAlign: 'center', color: 'var(--muted)' }}>Nenhum indicador cadastrado ainda.</td></tr>
              )}
            </tbody>
          </table>

          {filtrados.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>
              <span>Mostrando {paginaAtual.length} de {filtrados.length} indicadores</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn btn-ghost btn-sm" disabled={pagina === 1} onClick={() => setPagina(p => p - 1)}>‹</button>
                <span style={{ padding: '4px 8px' }}>{pagina} / {totalPaginas}</span>
                <button className="btn btn-ghost btn-sm" disabled={pagina === totalPaginas} onClick={() => setPagina(p => p + 1)}>›</button>
              </div>
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Detalhes do Indicador</div>
          {!selecionado ? (
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Selecione um indicador na lista.</div>
          ) : (
            <>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>
                {selecionado.codigo} - {selecionado.atividades?.nome}
                <span style={{ marginLeft: 8, fontSize: 10, background: '#eafaf0', color: '#39b54a', padding: '2px 8px', borderRadius: 10 }}>{selecionado.status}</span>
              </div>
              {[
                ['Unidade de medida', selecionado.atividades?.unidade_medida],
                ['Produtividade padrão', selecionado.produtividade_padrao],
                ['Composição de equipe', selecionado.composicao_equipe],
                ['Tipo de atividade', selecionado.atividades?.tipo_atividade || '—'],
                ['Fonte', selecionado.fonte],
                ['Data de referência', fmtData(selecionado.data_referencia)],
              ].map(([label, valor]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 0', borderBottom: '1px solid var(--border, #f4f4f4)' }}>
                  <span style={{ color: 'var(--muted)' }}>{label}</span><span style={{ fontWeight: 600 }}>{valor}</span>
                </div>
              ))}
              {selecionado.descricao && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Descrição</div>
                  <div style={{ fontSize: 12 }}>{selecionado.descricao}</div>
                </div>
              )}

              <div style={{ marginTop: 16, fontSize: 12, fontWeight: 700 }}>Histórico de versões</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 6 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--muted)' }}>
                    <th style={{ padding: 4 }}>DATA</th>
                    <th style={{ padding: 4 }}>PRODUT.</th>
                    <th style={{ padding: 4 }}>FONTE</th>
                    <th style={{ padding: 4 }}>RESP.</th>
                  </tr>
                </thead>
                <tbody>
                  {historico.map(h => (
                    <tr key={h.id}>
                      <td style={{ padding: 4 }}>{fmtData(h.data_referencia)}</td>
                      <td style={{ padding: 4 }}>{h.produtividade}</td>
                      <td style={{ padding: 4 }}>{h.fonte}</td>
                      <td style={{ padding: 4 }}>{h.responsavel || '—'}</td>
                    </tr>
                  ))}
                  {!historico.length && (
                    <tr><td colSpan={4} style={{ padding: 6, color: 'var(--muted)' }}>Sem alterações registradas ainda.</td></tr>
                  )}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>

      <div id="form-novo-indicador" className="card" style={{ padding: 16, marginTop: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Adicionar novo indicador</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12, alignItems: 'end' }}>
          <div className="fg">
            <label>Código *</label>
            <input className="input" value={fCodigo} onChange={e => setFCodigo(e.target.value)} placeholder="Ex.: 0103" />
          </div>
          <div className="fg">
            <label>Atividade *</label>
            <input className="input" list="atividades-list" value={fAtividadeNome} onChange={e => setFAtividadeNome(e.target.value)} placeholder="Selecione ou digite..." />
            <datalist id="atividades-list">
              {atividades.map(a => <option key={a.id} value={a.nome} />)}
            </datalist>
          </div>
          <div className="fg">
            <label>Unidade *</label>
            <input className="input" value={fUnidade} onChange={e => setFUnidade(e.target.value)} placeholder="Ex.: m²" />
          </div>
          <div className="fg">
            <label>Produtividade *</label>
            <input className="input" type="number" step="0.01" value={fProdutividade} onChange={e => setFProdutividade(e.target.value)} placeholder="Ex.: 80,00" />
          </div>
          <div className="fg">
            <label>Equipe *</label>
            <input className="input" value={fEquipe} onChange={e => setFEquipe(e.target.value)} placeholder="Ex.: 2 P + 1 T" />
          </div>
          <div className="fg">
            <label>Fonte *</label>
            <input className="input" value={fFonte} onChange={e => setFFonte(e.target.value)} placeholder="Ex.: SINAPI 05/2026" />
          </div>
        </div>
        <div style={{ marginTop: 12, textAlign: 'right' }}>
          <button className="btn btn-primary" onClick={handleSalvarIndicador}>Salvar Indicador</button>
        </div>
      </div>
    </div>
  )
}