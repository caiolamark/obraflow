import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'

function fmtData(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('pt-BR')
}

const PAGE_SIZE = 10

export default function IndicadoresProdutividade({ onNav }) {
  const [indicadores, setIndicadores] = useState([])
  const [atividades, setAtividades] = useState([])
  const [historico, setHistorico] = useState([])
  const [selecionadoId, setSelecionadoId] = useState(null)
  const [usadosCount, setUsadosCount] = useState(0)

  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroUnidade, setFiltroUnidade] = useState('')
  const [pagina, setPagina] = useState(1)

  // form "adicionar novo indicador"
  const [fCodigo, setFCodigo] = useState('')
  const [fAtividadeNome, setFAtividadeNome] = useState('')
  const [fUnidade, setFUnidade] = useState('')
  const [fProdutividade, setFProdutividade] = useState('')
  const [fEquipe, setFEquipe] = useState('')
  const [fFonte, setFFonte] = useState('')

  useEffect(() => { carregarTudo() }, [])
  useEffect(() => { if (selecionadoId) carregarHistorico(selecionadoId) }, [selecionadoId])

  async function carregarTudo() {
    const { data: ativs } = await supabase.from('atividades').select('*').order('nome')
    const { data: inds, error } = await supabase
      .from('indicadores_produtividade')
      .select('*, atividades(nome, unidade_medida, tipo_atividade)')
      .order('codigo')
    if (error) { console.error(error.message); alert('Erro ao carregar indicadores: ' + error.message); return }

    setAtividades(ativs || [])
    setIndicadores(inds || [])
    if (inds?.length && !selecionadoId) setSelecionadoId(inds[0].id)

    const { count } = await supabase
      .from('quantitativos')
      .select('indicador_id', { count: 'exact', head: true })
    setUsadosCount(count || 0)
  }

  async function carregarHistorico(id) {
    const { data } = await supabase
      .from('historico_indicador')
      .select('*')
      .eq('indicador_id', id)
      .order('data_referencia', { ascending: false })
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
    carregarTudo()
  }

  const cardStyle = { padding: '16px', display: 'flex', alignItems: 'center', gap: 12 }

  return (
    <div>
      <div className="pg-head">
        <div>
          <div className="pg-title">Indicadores de Produtividade</div>
          <p style={{ fontSize: 12, color: 'var(--muted)' }}>Banco de indicadores para planejamento e análise de produtividade</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost">↑ Importar Indicadores</button>
          <button className="btn btn-primary" onClick={() => document.getElementById('form-novo-indicador')?.scrollIntoView({ behavior: 'smooth' })}>+ Adicionar Indicador</button>
        </div>
      </div>

      {/* Tabs (só "Indicadores de Produtividade" está implementada aqui) */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border, #eee)', marginBottom: 20 }}>
        {['Dashboard', 'Cronograma', 'Indicadores de Produtividade', 'Curva de Aprendizagem', 'Planejamento Semanal'].map(tab => (
          <button key={tab}
            onClick={() => tab !== 'Indicadores de Produtividade' && onNav?.(tab)}
            style={{
              padding: '10px 16px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 13,
              fontWeight: tab === 'Indicadores de Produtividade' ? 700 : 400,
              borderBottom: tab === 'Indicadores de Produtividade' ? '2px solid var(--accent)' : '2px solid transparent',
              color: tab === 'Indicadores de Produtividade' ? 'inherit' : 'var(--muted)',
            }}>
            {tab}
          </button>
        ))}
      </div>

      {/* KPIs */}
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
        {/* Banco de indicadores */}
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

        {/* Detalhes do indicador */}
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

      {/* Adicionar novo indicador */}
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