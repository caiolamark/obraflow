import { useState, useEffect, useMemo, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './DetalheObra.module.css'

const CATEGORIAS = ['Diretos Civil', 'Diretos Instalações', 'Indiretos']

function labelSubdivisao(categoria, tipo) {
  if (tipo === 'itens') {
    if (categoria === 'Indiretos') return 'Itens'
    return 'Itens / Equipamentos'
  }
  return 'Pavimentos'
}

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

const PACOTE_VAZIO = {
  nome: '',
  categoria: 'Diretos Civil',
  tipo_subdivisao: 'pavimentos',
  eap_id: '',
  composicao: [{ pavimento_id: '', val_material: '', val_mao_obra: '', val_servico: '' }]
}

export function DetalheObra({ onNav }) {
  const { obraAtiva } = useApp()
  const [pacotes, setPacotes] = useState([])
  const [expandido, setExpandido] = useState(null)
  const [modalAberto, setModalAberto] = useState(false)
  const [modoEdicao, setModoEdicao] = useState(false)
  const [pacoteEditandoId, setPacoteEditandoId] = useState(null)
  const [novoPacote, setNovoPacote] = useState(PACOTE_VAZIO)

  const [pavimentosCadastro, setPavimentosCadastro] = useState([])
  const [eapsCadastro, setEapsCadastro] = useState([])

  const nomeEditadoRef = useRef(false)

  useEffect(() => {
    if (obraAtiva) {
      carregarPacotes()
      carregarPavimentos()
      carregarEAPs()
    }
  }, [obraAtiva])

  async function carregarPacotes() {
    try {
      const { data: pacs, error } = await supabase
        .from('pacotes')
        .select('*')
        .eq('obra_id', obraAtiva.id)

      if (error) {
        console.error('Erro ao carregar pacotes:', error)
        setPacotes([])
        return
      }

      const pacotesComItens = await Promise.all(
        (pacs || []).map(async (pacote) => {
          const { data: itens } = await supabase
            .from('pavimentos')
            .select('*')
            .eq('pacote_id', pacote.id)
          
          return { ...pacote, pavimentos: itens || [] }
        })
      )

      setPacotes(pacotesComItens)
    } catch (err) {
      console.error('Erro inesperado ao carregar pacotes:', err)
      setPacotes([])
    }
  }

  async function carregarPavimentos() {
    const { data, error } = await supabase
      .from('obra_pavimentos')
      .select('*')
      .eq('obra_id', obraAtiva.id)
      .order('nome', { ascending: true })

    if (error) {
      console.error('Erro ao carregar pavimentos:', error.message)
      setPavimentosCadastro([])
      return
    }
    setPavimentosCadastro(data || [])
  }

  async function carregarEAPs() {
    const { data, error } = await supabase
      .from('obra_eaps')
      .select('*')
      .eq('obra_id', obraAtiva.id)
      .order('ordem', { ascending: true })

    if (error) {
      console.error('Erro ao carregar EAPs:', error.message)
      setEapsCadastro([])
      return
    }
    setEapsCadastro(data || [])
  }

  useEffect(() => {
    if (!modalAberto) return
    const eap = eapsCadastro.find(e => e.id === novoPacote.eap_id)

    if (eap && !nomeEditadoRef.current) {
      setNovoPacote(prev => ({ ...prev, nome: eap.nome }))
    }
  }, [novoPacote.eap_id, modalAberto])

  function calcItemTotal(item) {
    return (parseFloat(item.val_material) || 0)
      + (parseFloat(item.val_mao_obra) || 0)
      + (parseFloat(item.val_servico) || 0)
  }

  const composicaoFiltrada = novoPacote.composicao.filter(c => c.pavimento_id)
  const valorTotalPacote = composicaoFiltrada.reduce((s, c) => s + calcItemTotal(c), 0)

  const mudarCampo = (campo, valor) => {
    setNovoPacote({ ...novoPacote, [campo]: valor })
  }

  function abrirModalNovo() {
    setModoEdicao(false)
    setPacoteEditandoId(null)
    setNovoPacote(PACOTE_VAZIO)
    nomeEditadoRef.current = false
    setModalAberto(true)
  }

  function abrirModalEdicao(pacote, e) {
    e.stopPropagation()
    setModoEdicao(true)
    setPacoteEditandoId(pacote.id)

    const itensComposicao = (pacote.pavimentos || []).map(p => ({
      id: p.id,
      pavimento_id: p.pavimento_id || '',
      val_material: p.val_material ?? '',
      val_mao_obra: p.val_mao_obra ?? '',
      val_servico: p.val_servico ?? ''
    }))

    setNovoPacote({
      nome: pacote.nome,
      categoria: pacote.categoria,
      tipo_subdivisao: pacote.tipo_subdivisao || 'pavimentos',
      eap_id: pacote.eap_id || '',
      composicao: itensComposicao.length > 0
        ? itensComposicao
        : [{ pavimento_id: '', val_material: '', val_mao_obra: '', val_servico: '' }]
    })
    nomeEditadoRef.current = true
    setModalAberto(true)
  }

  async function salvarPacote() {
    let nomeFinal = novoPacote.nome
    if (!nomeFinal) {
      const eap = eapsCadastro.find(e => e.id === novoPacote.eap_id)
      nomeFinal = eap?.nome || 'Pacote sem nome'
    }

    if (!novoPacote.eap_id) return alert('Selecione a EAP')

    const composicaoValida = novoPacote.composicao.filter(c => c.pavimento_id)
    if (composicaoValida.length === 0) return alert('Adicione pelo menos um pavimento na composição')

    const itemInvalido = composicaoValida.find(c => calcItemTotal(c) === 0)
    if (itemInvalido) {
      const pav = pavimentosCadastro.find(p => p.id === itemInvalido.pavimento_id)
      return alert(`"${pav?.nome || 'Item'}" precisa ter valores preenchidos.`)
    }

    try {
      if (modoEdicao && pacoteEditandoId) {
        const { error: errPac } = await supabase
          .from('pacotes')
          .update({
            nome: nomeFinal,
            categoria: novoPacote.categoria,
            tipo_subdivisao: novoPacote.tipo_subdivisao,
            eap_id: novoPacote.eap_id || null,
            valor_total: valorTotalPacote
          })
          .eq('id', pacoteEditandoId)
        if (errPac) { alert('Erro ao atualizar pacote: ' + errPac.message); return }

        await supabase.from('pavimentos').delete().eq('pacote_id', pacoteEditandoId)

        const itensToInsert = composicaoValida.map(c => {
          const pavimento = pavimentosCadastro.find(p => p.id === c.pavimento_id)
          return {
            pacote_id: pacoteEditandoId,
            pavimento_id: c.pavimento_id,
            nome: pavimento?.nome || 'Pavimento',
            valor: calcItemTotal(c),
            val_material: parseFloat(c.val_material) || 0,
            val_mao_obra: parseFloat(c.val_mao_obra) || 0,
            val_servico: parseFloat(c.val_servico) || 0
          }
        })
        
        const { error: errItens } = await supabase.from('pavimentos').insert(itensToInsert)
        if (errItens) { alert('Erro ao salvar composição: ' + errItens.message); return }

      } else {
        const { data: pacData, error: errPac } = await supabase
          .from('pacotes')
          .insert([{
            obra_id: obraAtiva.id,
            nome: nomeFinal,
            categoria: novoPacote.categoria,
            tipo_subdivisao: novoPacote.tipo_subdivisao,
            eap_id: novoPacote.eap_id || null,
            valor_total: valorTotalPacote
          }])
          .select()
        if (errPac) { alert('Erro ao salvar pacote: ' + errPac.message); return }

        if (pacData?.[0]) {
          const itensToInsert = composicaoValida.map(c => {
            const pavimento = pavimentosCadastro.find(p => p.id === c.pavimento_id)
            return {
              pacote_id: pacData[0].id,
              pavimento_id: c.pavimento_id,
              nome: pavimento?.nome || 'Pavimento',
              valor: calcItemTotal(c),
              val_material: parseFloat(c.val_material) || 0,
              val_mao_obra: parseFloat(c.val_mao_obra) || 0,
              val_servico: parseFloat(c.val_servico) || 0
            }
          })
          
          const { error: errItens } = await supabase.from('pavimentos').insert(itensToInsert)
          if (errItens) { alert('Erro ao salvar composição: ' + errItens.message); return }
        }
      }

      fecharModal()
      await carregarPacotes()
    } catch (err) {
      alert('Erro ao salvar: ' + err.message)
    }
  }

  function fecharModal() {
    setModalAberto(false)
    setModoEdicao(false)
    setPacoteEditandoId(null)
    setNovoPacote(PACOTE_VAZIO)
    nomeEditadoRef.current = false
  }

  function addLinha() {
    setNovoPacote({
      ...novoPacote,
      composicao: [...novoPacote.composicao, { pavimento_id: '', val_material: '', val_mao_obra: '', val_servico: '' }]
    })
  }

  function removeLinha(i) {
    if (novoPacote.composicao.length === 1) return
    setNovoPacote({
      ...novoPacote,
      composicao: novoPacote.composicao.filter((_, idx) => idx !== i)
    })
  }

  function updateItem(i, field, val) {
    const composicao = [...novoPacote.composicao]
    composicao[i] = { ...composicao[i], [field]: val }
    setNovoPacote({ ...novoPacote, composicao })
  }

  const pavimentosUsados = useMemo(() => {
    return novoPacote.composicao
      .map(c => c.pavimento_id)
      .filter(Boolean)
  }, [novoPacote.composicao])

  async function removerPacote(id) {
    if (!confirm('Tem certeza? Isso apagará todos os itens vinculados.')) return
    await supabase.from('pavimentos').delete().eq('pacote_id', id)
    await supabase.from('pacotes').delete().eq('id', id)
    setPacotes(pacotes.filter(p => p.id !== id))
  }

  if (!obraAtiva) return <div className="pg-head"><div className="pg-title">Nenhuma obra selecionada</div></div>

  const labelAtual = labelSubdivisao(novoPacote.categoria, novoPacote.tipo_subdivisao)

  return (
    <div>
      <div className="pg-head">
        <div>
          <div className={styles.breadcrumb}>
            <span className={styles.breadcrumbLink} onClick={() => onNav('obras')}>Obras</span>
            {' › '}{obraAtiva.nome.toUpperCase()}
          </div>
          <div className={`pg-title ${styles.titulo}`}>{obraAtiva.nome.toUpperCase()}</div>
          <div className={styles.orcamento}>Orçamento base: {fmt(obraAtiva.orcamento)}</div>
        </div>
        <div className={styles.headerAcoes}>
          <button className="btn" onClick={abrirModalNovo}>+ Pacote</button>
          <button className="btn btn-primary" onClick={() => onNav('medicao')}>Iniciar Medição →</button>
        </div>
      </div>

      {CATEGORIAS.map(cat => {
        const lista = pacotes.filter(p => p.categoria === cat)
        if (lista.length === 0) return null
        return (
          <div key={cat} className={styles.categoriaBloco}>
            <div className={styles.categoriaLabel}>{cat}</div>
            {lista.map(p => {
              const aberto = expandido === p.id
              const itens = p.pavimentos || []
              const totalPac = itens.reduce((s, v) => s + ((v.val_material || 0) + (v.val_mao_obra || 0) + (v.val_servico || 0)), 0)
              const labelPav = labelSubdivisao(p.categoria, p.tipo_subdivisao || 'pavimentos')

              return (
                <div key={p.id} className={`card ${styles.pacoteCard}`}>
                  <div className={styles.pacoteHeader} onClick={() => setExpandido(aberto ? null : p.id)}>
                    <div>
                      <div className={styles.pacoteNome}>{p.nome}</div>
                      <div className={styles.pacoteInfo}>
                        {fmt(totalPac || p.valor_total)} total — {itens.length} {labelPav.toLowerCase()}
                      </div>
                    </div>
                    <div className={styles.pacoteAcoes}>
                      <button className="btn" style={{ fontSize: '11px', padding: '4px 10px' }}
                        onClick={e => abrirModalEdicao(p, e)}>editar</button>
                      <button className="btn btn-danger" style={{ fontSize: '11px', padding: '4px 10px' }}
                        onClick={e => { e.stopPropagation(); removerPacote(p.id) }}>remover</button>
                      <span className={styles.pacoteChevron}>{aberto ? '∨' : '›'}</span>
                    </div>
                  </div>

                  {aberto && itens.length > 0 && (
                    <div className={styles.pacoteDetalhe}>
                      <table className={styles.tabela}>
                        <thead>
                          <tr className={styles.tabelaHead}>
                            <th className={styles.th}>Pavimento</th>
                            <th className={styles.th}>Material</th>
                            <th className={styles.th}>Mão de Obra</th>
                            <th className={styles.th}>Serviço</th>
                            <th className={styles.th}>Total</th>
                            <th className={styles.th}>% do Pacote</th>
                          </tr>
                        </thead>
                        <tbody>
                          {itens.map(item => {
                            const pavNome = item.nome || item.pavimento_id || '—'
                            const totalItem = (item.val_material || 0) + (item.val_mao_obra || 0) + (item.val_servico || 0)
                            return (
                              <tr key={item.id} className={styles.tabelaRow}>
                                <td className={styles.td}>{pavNome}</td>
                                <td className={styles.td}>{fmt(item.val_material)}</td>
                                <td className={styles.td}>{fmt(item.val_mao_obra)}</td>
                                <td className={styles.td}>{fmt(item.val_servico)}</td>
                                <td className={styles.td}><strong>{fmt(totalItem)}</strong></td>
                                <td className={styles.td}>{totalPac ? ((totalItem / totalPac) * 100).toFixed(1) + '%' : '—'}</td>
                              </tr>
                            )
                          })}
                          <tr className={`${styles.tabelaRow} ${styles.tabelaTotal}`}>
                            <td className={styles.td}>TOTAL</td>
                            <td className={styles.td}></td>
                            <td className={styles.td}></td>
                            <td className={styles.td}></td>
                            <td className={styles.td}>{fmt(totalPac)}</td>
                            <td className={styles.td}>100%</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}

      {pacotes.length === 0 && (
        <div className="empty-state">
          <div className="empty-ico">📦</div>
          <div>Nenhum pacote cadastrado</div>
        </div>
      )}

      {modalAberto && (
        <div className="modal-bg" onClick={fecharModal}>
          <div className={`modal ${styles.modalOverride}`} onClick={e => e.stopPropagation()}>

            <div className={styles.modalHeader}>
              <div className={styles.modalTitulo}>{modoEdicao ? 'Editar Pacote' : 'Novo Pacote'}</div>
              <button className={styles.modalFechar} onClick={fecharModal} title="Fechar">×</button>
            </div>

            <div className={styles.modalBody}>

              <div className={styles.rowDupla}>
                <div className={styles.campo}>
                  <label className={styles.campoLabel}>Categoria</label>
                  <select
                    className={styles.campoSelect}
                    value={novoPacote.categoria}
                    onChange={e => mudarCampo('categoria', e.target.value)}
                  >
                    {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className={styles.campo}>
                  <label className={styles.campoLabel}>Tipo de subdivisão</label>
                  <div className={styles.toggleGroup}>
                    <button
                      className={`${styles.toggleBtn} ${novoPacote.tipo_subdivisao === 'pavimentos' ? styles.toggleAtivo : ''}`}
                      onClick={() => mudarCampo('tipo_subdivisao', 'pavimentos')}
                    >
                      Pavimentos
                    </button>
                    <button
                      className={`${styles.toggleBtn} ${novoPacote.tipo_subdivisao === 'itens' ? styles.toggleAtivo : ''}`}
                      onClick={() => mudarCampo('tipo_subdivisao', 'itens')}
                    >
                      {novoPacote.categoria === 'Indiretos' ? 'Itens' : 'Itens / Equip.'}
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.campo}>
                <label className={styles.campoLabel}>
                  EAP <span className={styles.req}>*</span>
                </label>
                <select
                  className={styles.campoSelect}
                  value={novoPacote.eap_id}
                  onChange={e => setNovoPacote({ ...novoPacote, eap_id: e.target.value })}
                >
                  <option value="">Selecione a EAP...</option>
                  {eapsCadastro.map(eap => (
                    <option key={eap.id} value={eap.id}>{eap.nome}</option>
                  ))}
                </select>
                {eapsCadastro.length === 0 && (
                  <span className={styles.selectHint}>⚠️ Nenhuma EAP cadastrada</span>
                )}
              </div>

              <div className={styles.campo}>
                <label className={styles.campoLabel}>
                  Nome do Pacote
                  <span className={styles.nomeHint}>
                    {nomeEditadoRef.current ? '✏️ Editado manualmente' : '✨ Gerado automaticamente pela EAP'}
                  </span>
                </label>
                <input
                  className={styles.campoInput}
                  value={novoPacote.nome}
                  onChange={e => {
                    setNovoPacote({ ...novoPacote, nome: e.target.value })
                    nomeEditadoRef.current = true
                  }}
                  placeholder="Será gerado automaticamente ao selecionar a EAP..."
                />
              </div>

              <div className={styles.campo}>
                <label className={styles.campoLabel}>
                  Composição — {labelAtual}
                </label>

                {novoPacote.composicao.map((item, i) => {
                  const total = calcItemTotal(item)
                  const pavimentosDisponiveis = pavimentosCadastro.filter(
                    p => !pavimentosUsados.includes(p.id) || p.id === item.pavimento_id
                  )

                  return (
                    <div key={i} className={styles.pavCard}>
                      <div className={styles.pavCardHeader}>
                        <select
                          className={styles.pavimentoSelect}
                          value={item.pavimento_id}
                          onChange={e => updateItem(i, 'pavimento_id', e.target.value)}
                        >
                          <option value="">Selecione o pavimento...</option>
                          {pavimentosDisponiveis.map(pav => (
                            <option key={pav.id} value={pav.id}>{pav.nome}</option>
                          ))}
                        </select>
                        {novoPacote.composicao.length > 1 && (
                          <button
                            className={styles.pavRemover}
                            onClick={() => removeLinha(i)}
                            title="Remover"
                          >×</button>
                        )}
                      </div>
                      <div className={styles.pavValores}>
                        <div className={styles.pavValorItem}>
                          <span className={styles.pavValorLabel}>Material</span>
                          <input type="number" step="0.01" placeholder="R$ 0,00"
                            value={item.val_material}
                            onChange={e => updateItem(i, 'val_material', e.target.value)} />
                        </div>
                        <div className={styles.pavValorItem}>
                          <span className={styles.pavValorLabel}>Mão de Obra</span>
                          <input type="number" step="0.01" placeholder="R$ 0,00"
                            value={item.val_mao_obra}
                            onChange={e => updateItem(i, 'val_mao_obra', e.target.value)} />
                        </div>
                        <div className={styles.pavValorItem}>
                          <span className={styles.pavValorLabel}>Serviço</span>
                          <input type="number" step="0.01" placeholder="R$ 0,00"
                            value={item.val_servico}
                            onChange={e => updateItem(i, 'val_servico', e.target.value)} />
                        </div>
                      </div>
                      <div className={styles.pavCardFooter}>
                        <span>Total: <strong>{fmt(total)}</strong></span>
                        {total === 0 && item.pavimento_id && (
                          <span className={styles.warn}>⚠️ Preencha os valores</span>
                        )}
                      </div>
                    </div>
                  )
                })}

                <button className={styles.btnAddLinha} onClick={addLinha}>
                  + Adicionar {labelAtual.replace(/\/.*$/, '').replace(/s\s*$/, '').trim()}
                </button>
              </div>

            </div>

            <div className={styles.modalFooter}>
              <button className="btn btn-ghost" onClick={fecharModal}>Cancelar</button>
              <button className="btn btn-primary" onClick={salvarPacote}>
                {modoEdicao ? 'Salvar Alterações' : 'Salvar Pacote'}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  )
}