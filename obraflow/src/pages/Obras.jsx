import { useState, useEffect, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './Obras.module.css'

const OBRA_VAZIA = { nome: '', orcamento: '', inicio: '', fim: '', prazo_meses: '', pavimentos: '' }

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

// Máscara de dinheiro baseada em centavos: os dígitos digitados são sempre
// interpretados como centavos (padrão "calculadora"), evitando o bug de
// multiplicação ao reprocessar o texto já formatado.
function fmtInput(valor) {
  if (valor === '' || valor === null || valor === undefined) return ''
  const digits = valor.toString().replace(/\D/g, '')
  if (!digits) return ''
  const num = Number(digits) / 100
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function parseValor(valor) {
  if (!valor) return 0
  const digits = valor.toString().replace(/\D/g, '')
  if (!digits) return 0
  return Number(digits) / 100
}

function corObra(nome) {
  const cores = ['#c0392b','#2980b9','#27ae60','#8e44ad','#e67e22','#16a085']
  let hash = 0
  for (let i = 0; i < nome.length; i++) hash += nome.charCodeAt(i)
  return cores[hash % cores.length]
}

function fmtMes(mes) {
  if (!mes) return '—'
  const [ano, m] = mes.split('-')
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${nomes[parseInt(m)-1]}/${ano}`
}

function calcPrazo(inicio, fim) {
  if (!inicio || !fim) return ''
  const [anoI, mI] = inicio.split('-').map(Number)
  const [anoF, mF] = fim.split('-').map(Number)
  const meses = (anoF - anoI) * 12 + (mF - mI)
  return meses > 0 ? String(meses) : ''
}

const TIPOS_PAV = {
  subsolo: 'Subsolo',
  terreo: 'Térreo',
  tipo: 'Tipo',
  cobertura: 'Cobertura',
  casa_maquinas: 'Casa de Máquinas',
  outro: 'Outro',
}

export function Obras({ onNav }) {
  const { obras, setObras, setObraAtiva } = useApp()
  const [modalAberto, setModalAberto] = useState(false)
  const [obraEditando, setObraEditando] = useState(null)
  const [form, setForm] = useState(OBRA_VAZIA)
  const [logos, setLogos] = useState({})
  const [medicoes, setMedicoes] = useState({})
  const [uploadando, setUploadando] = useState(false)
  const fileRef = useRef(null)

  const [menuAbertoId, setMenuAbertoId] = useState(null)
  const menuRef = useRef(null)

  const [eaps, setEaps] = useState([])
  const [pavimentosList, setPavimentosList] = useState([])
  const [novaEap, setNovaEap] = useState('')
  const [novoPavimento, setNovoPavimento] = useState('')
  const [valorNovaEap, setValorNovaEap] = useState('')
  const [tipoNovoPavimento, setTipoNovoPavimento] = useState('tipo')

  useEffect(() => { carregarObras() }, [])

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuAbertoId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  async function carregarObras() {
    const { data } = await supabase.from('obras').select('*')
    setObras(data || [])
    if (data?.length) {
      const logosCarregadas = {}
      for (const obra of data) {
        const { data: urlData } = supabase.storage.from('obras').getPublicUrl(`logos/${obra.id}.png`)
        const res = await fetch(urlData.publicUrl + '?t=' + Date.now(), { method: 'HEAD' }).catch(() => null)
        if (res?.ok) logosCarregadas[obra.id] = urlData.publicUrl + '?t=' + Date.now()
      }
      setLogos(logosCarregadas)
      const { data: meds } = await supabase.from('medicoes').select('obra_id').in('obra_id', data.map(o => o.id))
      const contagem = {}
      meds?.forEach(m => { contagem[m.obra_id] = (contagem[m.obra_id] || 0) + 1 })
      setMedicoes(contagem)
    }
  }

  async function uploadLogo(file) {
    if (!obraEditando) return
    setUploadando(true)
    try {
      const { error } = await supabase.storage
        .from('obras')
        .upload(`logos/${obraEditando.id}.png`, file, { upsert: true, contentType: file.type || 'image/png' })
      if (error) { alert('Erro ao enviar logo: ' + error.message); return }
      const { data } = supabase.storage.from('obras').getPublicUrl(`logos/${obraEditando.id}.png`)
      const novaUrl = data.publicUrl + '?t=' + Date.now()
      setLogos(prev => ({ ...prev, [obraEditando.id]: novaUrl }))
    } catch (e) {
      alert('Erro inesperado: ' + e.message)
    } finally {
      setUploadando(false)
    }
  }

  function setFormField(field, value) {
    setForm(prev => {
      const next = { ...prev, [field]: value }
      if (field === 'inicio' || field === 'fim') {
        next.prazo_meses = calcPrazo(
          field === 'inicio' ? value : next.inicio,
          field === 'fim'    ? value : next.fim
        )
      }
      return next
    })
  }

  function handleOrcamentoChange(e) {
    const valorFormatado = fmtInput(e.target.value)
    setForm(prev => ({ ...prev, orcamento: valorFormatado }))
  }

  function abrirModalNova() {
    setObraEditando(null)
    setForm(OBRA_VAZIA)
    setEaps([])
    setPavimentosList([])
    setNovaEap('')
    setNovoPavimento('')
    setValorNovaEap('')
    setTipoNovoPavimento('tipo')
    setModalAberto(true)
  }

  async function abrirModalEditar(obra, e) {
    if (e) e.stopPropagation()
    setObraEditando(obra)
    setForm({
      nome:        obra.nome        || '',
      orcamento:   fmt(obra.orcamento),
      inicio:      obra.inicio      || '',
      fim:         obra.fim         || '',
      prazo_meses: obra.prazo_meses || '',
      pavimentos:  obra.pavimentos  || '',
    })
    setNovaEap('')
    setNovoPavimento('')
    setValorNovaEap('')
    setTipoNovoPavimento('tipo')

    const { data: eapsData } = await supabase
      .from('obra_eaps')
      .select('*')
      .eq('obra_id', obra.id)
      .order('ordem')
    const { data: pavsData } = await supabase
      .from('obra_pavimentos')
      .select('*')
      .eq('obra_id', obra.id)
      .order('ordem')
    setEaps(eapsData || [])
    setPavimentosList(pavsData || [])

    setModalAberto(true)
  }

  async function salvar() {
    if (!form.nome) return
    const payload = {
      nome:        form.nome,
      orcamento:   parseValor(form.orcamento),
      inicio:      form.inicio,
      fim:         form.fim,
      prazo_meses: form.prazo_meses ? Number(form.prazo_meses) : null,
      pavimentos:  form.pavimentos  ? Number(form.pavimentos)  : null,
    }
    if (obraEditando) {
      const { data, error } = await supabase.from('obras').update(payload).eq('id', obraEditando.id).select()
      if (error) { alert('Erro: ' + error.message); return }
      if (data) setObras(obras.map(o => o.id === obraEditando.id ? data[0] : o))
    } else {
      const { data, error } = await supabase.from('obras').insert([payload]).select()
      if (error) { alert('Erro: ' + error.message); return }
      if (data) setObras([...obras, data[0]])
    }
    setModalAberto(false)
  }

  async function excluirObra(obra) {
    setMenuAbertoId(null)

    const { count: countEaps } = await supabase
      .from('obra_eaps')
      .select('*', { count: 'exact', head: true })
      .eq('obra_id', obra.id)

    const { count: countPavs } = await supabase
      .from('obra_pavimentos')
      .select('*', { count: 'exact', head: true })
      .eq('obra_id', obra.id)

    if (countEaps > 0 || countPavs > 0) {
      alert('Não é possível excluir esta obra pois ela possui EAPs ou Pavimentos cadastrados. Remova-os primeiro na edição.')
      return
    }

    if (!window.confirm(`Tem certeza que deseja excluir a obra "${obra.nome}"? Esta ação não pode ser desfeita.`)) {
      return
    }

    const { error } = await supabase.from('obras').delete().eq('id', obra.id)
    if (error) {
      alert('Erro ao excluir obra: ' + error.message)
      return
    }

    setObras(obras.filter(o => o.id !== obra.id))
  }

  async function adicionarEap() {
    if (!novaEap.trim() || !obraEditando) return
    const ordem = eaps.length + 1
    const valorNumerico = parseValor(valorNovaEap)
    const { data, error } = await supabase
      .from('obra_eaps')
      .insert([{ 
        obra_id: obraEditando.id, 
        nome: novaEap.trim(), 
        ordem,
        valor: valorNumerico
      }])
      .select()
    if (error) { alert('Erro: ' + error.message); return }
    setEaps(prev => [...prev, data[0]])
    setNovaEap('')
    setValorNovaEap('')
  }

  async function removerEap(id) {
    await supabase.from('obra_eaps').delete().eq('id', id)
    setEaps(prev => prev.filter(e => e.id !== id))
  }

  async function atualizarValorEap(id, valorFormatado) {
    const valorNumerico = parseValor(valorFormatado)
    const { error } = await supabase
      .from('obra_eaps')
      .update({ valor: valorNumerico })
      .eq('id', id)
    
    if (error) {
      alert('Erro ao atualizar valor: ' + error.message)
      return
    }
    
    setEaps(prev => prev.map(e => e.id === id ? { ...e, valor: valorNumerico } : e))
  }

  function handleValorEapChange(e, id = null) {
    const valorFormatado = fmtInput(e.target.value)
    if (id) {
      atualizarValorEap(id, valorFormatado)
    } else {
      setValorNovaEap(valorFormatado)
    }
  }

  function getValorEapFormatado(valor) {
    if (!valor && valor !== 0) return ''
    return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  }

  async function adicionarPavimento() {
    if (!novoPavimento.trim() || !obraEditando) return
    const ordem = pavimentosList.length + 1
    const { data, error } = await supabase
      .from('obra_pavimentos')
      .insert([{ obra_id: obraEditando.id, nome: novoPavimento.trim(), ordem, tipo: tipoNovoPavimento }])
      .select()
    if (error) { alert('Erro: ' + error.message); return }
    setPavimentosList(prev => [...prev, data[0]])
    setNovoPavimento('')
  }

  async function atualizarTipoPavimento(id, novoTipo) {
    const { error } = await supabase.from('obra_pavimentos').update({ tipo: novoTipo }).eq('id', id)
    if (error) { alert('Erro ao atualizar tipo: ' + error.message); return }
    setPavimentosList(prev => prev.map(p => p.id === id ? { ...p, tipo: novoTipo } : p))
  }

  async function removerPavimento(id) {
    await supabase.from('obra_pavimentos').delete().eq('id', id)
    setPavimentosList(prev => prev.filter(p => p.id !== id))
  }

  const logoAtual = obraEditando ? logos[obraEditando.id] : null

  return (
    <div>
      <div className={styles.pageHead}>
        <div>
          <div className={`pg-title ${styles.titulo}`}>OBRAS</div>
          <div className="pg-sub">
            {obras.length === 0 ? 'Nenhuma obra cadastrada'
              : `${obras.length} obra${obras.length > 1 ? 's' : ''} cadastrada${obras.length > 1 ? 's' : ''}`}
          </div>
        </div>
        <button className="btn btn-primary" onClick={abrirModalNova}>+ Nova Obra</button>
      </div>

      {obras.length === 0 ? (
        <div className="empty-state">
          <div className="empty-ico">🏗</div>
          <div>Nenhuma obra cadastrada</div>
          <div className={styles.emptyHint}>Clique em "+ Nova Obra" para começar</div>
        </div>
      ) : (
        <div className={styles.grid}>
          {obras.map(obra => {
            const cor = corObra(obra.nome)
            return (
              <div key={obra.id} className={styles.card}
                style={{ position: 'relative' }}
                onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
              >
                <div 
                  style={{ 
                    position: 'absolute', 
                    top: '12px', 
                    right: '12px', 
                    zIndex: 10 
                  }}
                  ref={menuAbertoId === obra.id ? menuRef : null}
                >
                  <button 
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuAbertoId(menuAbertoId === obra.id ? null : obra.id)
                    }}
                    style={{ 
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: menuAbertoId === obra.id ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.9)',
                      border: '1px solid rgba(0,0,0,0.08)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      color: '#555',
                      padding: 0,
                      lineHeight: 1,
                      transition: 'all 0.2s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
                    }}
                    onMouseEnter={e => {
                      if (menuAbertoId !== obra.id) {
                        e.currentTarget.style.background = 'rgba(0,0,0,0.05)'
                      }
                    }}
                    onMouseLeave={e => {
                      if (menuAbertoId !== obra.id) {
                        e.currentTarget.style.background = 'rgba(255,255,255,0.9)'
                      }
                    }}
                    title="Mais opções"
                  >
                    ⋮
                  </button>
                  
                  {menuAbertoId === obra.id && (
                    <div 
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 'calc(100% + 6px)',
                        background: '#fff',
                        border: '1px solid #e0e0e0',
                        borderRadius: '10px',
                        boxShadow: '0 6px 20px rgba(0,0,0,0.12)',
                        zIndex: 1000,
                        minWidth: '80px',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        
                      }}
                    >
                      <button 
                        onClick={(e) => { e.stopPropagation(); abrirModalEditar(obra, e); setMenuAbertoId(null) }}
                        style={{ display: 'flex', alignItems: 'center',justifyContent: 'center', gap: '10px', width: '100%', padding: '11px 14px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', fontSize: '0.9rem', color: '#333' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      >
                      Editar
                      </button>
                      <div style={{ height: '1px', background: '#eee' }} />
                      <button 
                        onClick={(e) => { e.stopPropagation(); excluirObra(obra) }}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', width: '100%', padding: '11px 14px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', fontSize: '0.9rem', color: '#e74c3c' }}
                        onMouseEnter={e => e.currentTarget.style.background = '#ffebeb'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}
                      >
                      Excluir
                      </button>
                    </div>
                  )}
                </div>

                <div className={styles.cardTopo} style={{ borderBottom: `3px solid ${cor}` }}>
                  <div className={styles.logoWrap} style={{ border: `2px solid ${cor}`, boxShadow: `0 4px 16px ${cor}44` }}>
                    {logos[obra.id] ? (
                      <img src={logos[obra.id]} alt="logo" className={styles.logoImg} />
                    ) : (
                      <div className={styles.logoFallback} style={{ color: cor }}>
                        {obra.nome.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className={styles.cardInfo}>
                    <h3 className={styles.cardNome}>{obra.nome.toUpperCase()}</h3>
                    <div className={styles.badges}>
                      <span className={styles.badgeStatus} style={{ background: `${cor}22`, color: cor }}>
                        ● EM ANDAMENTO
                      </span>
                      <span className={styles.badgeMedicoes}>
                        📋 {medicoes[obra.id] || 0} medição{(medicoes[obra.id] || 0) !== 1 ? 'ões' : ''}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.cardCorpo}>
                  {obra.orcamento > 0 && (
                    <div className={styles.orcamentoBox}>
                      <div className={styles.orcamentoLabel}>Orçamento Base</div>
                      <div className={styles.orcamentoValor} style={{ color: cor }}>{fmt(obra.orcamento)}</div>
                    </div>
                  )}

                  <div className={styles.infoGrid}>
                    {[
                      { label: 'Início',     valor: fmtMes(obra.inicio) },
                      { label: 'Fim',        valor: fmtMes(obra.fim) },
                      { label: 'Prazo',      valor: obra.prazo_meses ? `${obra.prazo_meses} meses` : '—' },
                      { label: 'Pavimentos', valor: obra.pavimentos   ? `${obra.pavimentos} pav.`  : '—' },
                    ].map(({ label, valor }) => (
                      <div key={label}>
                        <div className={styles.infoLabel}>{label}</div>
                        <div className={styles.infoValor}>{valor}</div>
                      </div>
                    ))}
                  </div>

                  <button className={`btn btn-primary ${styles.btnAbrir}`}
                    onClick={() => { setObraAtiva(obra); onNav('detalhe') }}>
                    Abrir obra →
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {modalAberto && (
        <div className="modal-bg" onClick={() => setModalAberto(false)}>
          <div className={`modal ${styles.modal}`} onClick={e => e.stopPropagation()}>
            <h3 className={styles.modalTitulo}>{obraEditando ? 'Editar Obra' : 'Nova Obra'}</h3>

            {obraEditando && (
              <div className={styles.logoEditorWrap}>
                <div className={styles.logoEditorPreview}>
                  {uploadando ? (
                    <span className={styles.uploadando}>...</span>
                  ) : logoAtual ? (
                    <img src={logoAtual} alt="logo" className={styles.logoImg} />
                  ) : (
                    <span className={styles.logoPlaceholder}>🏗</span>
                  )}
                </div>
                <div>
                  <div className={styles.logoEditorLabel}>Logo da Obra</div>
                  <button className="btn btn-ghost btn-sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploadando}>
                    {uploadando ? 'Enviando...' : logoAtual ? '✏️ Trocar logo' : '📷 Adicionar logo'}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" className={styles.inputFile}
                    onChange={e => { if (e.target.files[0]) uploadLogo(e.target.files[0]) }} />
                </div>
              </div>
            )}

            <div className="fg">
              <label>Nome da Obra *</label>
              <input value={form.nome} onChange={e => setFormField('nome', e.target.value)} placeholder="Ex: Residencial Alfa" />
            </div>
            <div className="fg">
              <label>Orçamento Base (R$)</label>
              <input 
                type="text" 
                value={form.orcamento} 
                onChange={handleOrcamentoChange} 
                placeholder="R$ 0,00" 
              />
            </div>
            <div className="form-row">
              <div className="fg" style={{ margin: 0 }}>
                <label>Data de Início</label>
                <input type="month" value={form.inicio} onChange={e => setFormField('inicio', e.target.value)} />
              </div>
              <div className="fg" style={{ margin: 0 }}>
                <label>Data de Fim</label>
                <input type="month" value={form.fim} onChange={e => setFormField('fim', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="fg" style={{ margin: 0 }}>
                <label>Prazo (meses)</label>
                <input type="number" value={form.prazo_meses} readOnly
                  className={styles.inputReadOnly}
                  placeholder="Calculado automaticamente" />
              </div>
              <div className="fg" style={{ margin: 0 }}>
                <label>Nº de Pavimentos</label>
                <input type="number" value={form.pavimentos} onChange={e => setFormField('pavimentos', e.target.value)} placeholder="Ex: 4" />
              </div>
            </div>

            {obraEditando && (
              <div className={styles.eapPavRow}>
                <div className={styles.listaBox}>
                  <div className={styles.listaBoxTitulo}>EAPs</div>
                  <div className={styles.listaScroll}>
                    {eaps.length === 0 && (
                      <div className={styles.listaVazia}>Nenhuma EAP cadastrada</div>
                    )}
                    {eaps.map(e => (
                      <div key={e.id} className={styles.listaItem}>
                        <span className={styles.listaItemNome}>{e.nome}</span>
                        <input
                          type="text"
                          value={getValorEapFormatado(e.valor)}
                          onChange={(ev) => handleValorEapChange(ev, e.id)}
                          placeholder="R$ 0,00"
                          className={styles.listaInputValor}
                        />
                        <button className={styles.btnRemover} onClick={() => removerEap(e.id)}>×</button>
                      </div>
                    ))}
                  </div>
                  <div className={styles.listaAdd}>
                    <input
                      value={novaEap}
                      onChange={ev => setNovaEap(ev.target.value)}
                      onKeyDown={ev => ev.key === 'Enter' && adicionarEap()}
                      placeholder="Nova EAP..."
                      className={styles.listaInput}
                    />
                    <input
                      type="text"
                      value={valorNovaEap}
                      onChange={(ev) => handleValorEapChange(ev)}
                      onKeyDown={ev => ev.key === 'Enter' && adicionarEap()}
                      placeholder="R$ 0,00"
                      className={styles.listaInputValor}
                    />
                    <button className={`btn btn-primary btn-sm ${styles.btnAdd}`} onClick={adicionarEap}>+</button>
                  </div>
                </div>

                <div className={styles.listaBox}>
                  <div className={styles.listaBoxTitulo}>Pavimentos</div>
                  <div className={styles.listaScroll}>
                    {pavimentosList.length === 0 && (
                      <div className={styles.listaVazia}>Nenhum pavimento cadastrado</div>
                    )}
                    {pavimentosList.map(p => (
                      <div key={p.id} className={styles.listaItem}>
                        <span className={styles.listaItemNome}>{p.nome}</span>
                        <select
                          value={p.tipo || 'tipo'}
                          onChange={(ev) => atualizarTipoPavimento(p.id, ev.target.value)}
                          style={{ fontSize: '11px', padding: '2px 4px' }}
                        >
                          {Object.entries(TIPOS_PAV).map(([key, label]) => (
                            <option key={key} value={key}>{label}</option>
                          ))}
                        </select>
                        <button className={styles.btnRemover} onClick={() => removerPavimento(p.id)}>×</button>
                      </div>
                    ))}
                  </div>
                  <div className={styles.listaAdd}>
                    <input
                      value={novoPavimento}
                      onChange={ev => setNovoPavimento(ev.target.value)}
                      onKeyDown={ev => ev.key === 'Enter' && adicionarPavimento()}
                      placeholder="Novo pavimento..."
                      className={styles.listaInput}
                    />
                    <select
                      value={tipoNovoPavimento}
                      onChange={ev => setTipoNovoPavimento(ev.target.value)}
                      style={{ fontSize: '11px', padding: '2px 4px' }}
                    >
                      {Object.entries(TIPOS_PAV).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                    <button className={`btn btn-primary btn-sm ${styles.btnAdd}`} onClick={adicionarPavimento}>+</button>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-foot">
              <button className="btn btn-ghost" onClick={() => setModalAberto(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={salvar}>{obraEditando ? 'Salvar Alterações' : 'Criar Obra'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}