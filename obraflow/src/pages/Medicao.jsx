import { useState, useEffect } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './Medicao.module.css'

const SUBS = ['material', 'mao_obra', 'servico']
const SUBS_LABEL = { material: 'Material', mao_obra: 'Mão de Obra', servico: 'Serviço/Terceirizado' }

function fmt(v) {
  return 'R$ ' + Number(v||0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})
}
function fmtMes(m) {
  if (!m) return ''
  const [y, mo] = m.split('-')
  return ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'][+mo-1]+'/'+y
}

function categoriaDoItem(item, mapaTodos) {
  if (!item.parent_id) return item.nome
  const pai = mapaTodos[item.parent_id]
  if (!pai) return item.nome
  return categoriaDoItem(pai, mapaTodos)
}

function calcSubsPavimento(pav, pct) {
  const totalComp = (pav.val_material||0) + (pav.val_mao_obra||0) + (pav.val_servico||0)
  const valorMedido = (pav.valor || 0) * (pct / 100)
  
  if (totalComp === 0) {
    const v = valorMedido / 3
    return { val_material: v, val_mao_obra: v, val_servico: v }
  }
  
  return {
    val_material: valorMedido * ((pav.val_material||0) / totalComp),
    val_mao_obra: valorMedido * ((pav.val_mao_obra||0) / totalComp),
    val_servico:  valorMedido * ((pav.val_servico||0)  / totalComp),
  }
}

function vibrar(ms = 15) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate(ms) } catch (_) { /* ignora */ }
  }
}

export function Medicao({ onNav }) {
  const { obraAtiva } = useApp()
  const [step, setStep] = useState(1)
  const [mes, setMes] = useState(new Date().toISOString().slice(0,7))
  const [pacotes, setPacotes] = useState([])
  const [selecionados, setSelecionados] = useState([])
  const [percentuais, setPercentuais] = useState({})
  const [acumAnt, setAcumAnt] = useState({})
  const [salvando, setSalvando] = useState(false)
  const [expandido, setExpandido] = useState({})

  useEffect(() => {
    if (obraAtiva?.id) carregarPacotes()
  }, [obraAtiva])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  async function carregarPacotes() {
    const { data: todos } = await supabase.from('eap_items').select('*').eq('obra_id', obraAtiva.id)
    const mapa = {}
    ;(todos || []).forEach(it => { mapa[it.id] = it })

    const { data: mediveis, error } = await supabase
      .from('eap_items')
      .select('*, eap_composicao(*)')
      .eq('obra_id', obraAtiva.id)
      .eq('medivel', true)

    if (error) { console.error(error.message); setPacotes([]); return }

    const transformados = (mediveis || []).map(item => {
      const composicao = item.eap_composicao || []
      const totalComp = composicao.reduce((s, c) => s + (c.valor || 0), 0)
      return {
        id: item.id,
        nome: item.nome,
        categoria: categoriaDoItem(item, mapa),
        valor_total: totalComp || item.valor_orcado || 0,
        pavimentos: composicao.map(c => ({
          id: c.id,
          pavimento_id: c.pavimento_id,
          nome: c.nome,
          valor: c.valor,
          val_material: c.val_material,
          val_mao_obra: c.val_mao_obra,
          val_servico: c.val_servico,
        })),
      }
    })

    setPacotes(transformados)
  }

  const categoriasPresentes = [...new Set(pacotes.map(p => p.categoria))]

  async function irStep3() {
    if (!selecionados.length) return alert('Selecione ao menos um item')
    
    const { data: medsAnt } = await supabase
      .from('medicao_detalhes')
      .select('pac_id, pav_nome, pct')
      .in('pac_id', selecionados)
    
    const acum = {}
    ;(medsAnt || []).forEach(d => {
      const k = d.pac_id + '_' + d.pav_nome
      acum[k] = (acum[k] || 0) + d.pct
    })
    setAcumAnt(acum)
    
    const init = {}
    pacotes.filter(p => selecionados.includes(p.id))
      .forEach(p => p.pavimentos?.forEach(pv => {
        init[p.id+'_'+pv.nome] = ''
      }))
    setPercentuais(init)
    setStep(3)
  }

  function setPct(key, val, max) {
    const normalized = typeof val === 'string' ? val.replace(',', '.') : val
    const v = normalized === '' ? '' : Math.min(Math.max(parseFloat(normalized) || 0, 0), max)
    setPercentuais(p => ({ ...p, [key]: v === '' ? '' : v }))
  }

  function toggleExpand(key) {
    setExpandido(e => ({ ...e, [key]: !e[key] }))
  }

  function calcResultado() {
    const pacsSel = pacotes.filter(p => selecionados.includes(p.id))
    let totalMes = 0
    const catMap = {}
    const detalhes = []

    pacsSel.forEach(pac => {
      let valPac = 0
      
      pac.pavimentos?.forEach(pv => {
        const kBase = pac.id + '_' + pv.nome
        const ant = Math.min(acumAnt[kBase] || 0, 100)
        const max = +(100 - ant).toFixed(2)
        const pct = Math.min(parseFloat(percentuais[kBase]) || 0, max)
        
        if (pct <= 0) return

        const valPavMedido = (pv.valor || 0) * (pct / 100)
        const subs = calcSubsPavimento(pv, pct)

        valPac += valPavMedido
        
        detalhes.push({
          pacote_id: pac.id,
          pacote_nome: pac.nome,
          pacote_categoria: pac.categoria,
          pavimento_nome: pv.nome,
          pavimento_valor_total: pv.valor || 0,
          pct,
          val: valPavMedido,
          val_material: subs.val_material,
          val_mao_obra: subs.val_mao_obra,
          val_servico: subs.val_servico,
        })
      })
      
      totalMes += valPac
      if (!catMap[pac.categoria]) catMap[pac.categoria] = { val: 0, orc: 0 }
      catMap[pac.categoria].val += valPac
      catMap[pac.categoria].orc += (pac.valor_total || 0)
    })

    const pctMes = obraAtiva?.orcamento > 0 ? (totalMes / obraAtiva.orcamento) * 100 : 0
    return { totalMes, pctMes, catMap, detalhes }
  }

  async function salvarMedicao() {
    setSalvando(true)
    vibrar(20)
    const { totalMes, pctMes, detalhes } = calcResultado()

    const { data: med, error: errMed } = await supabase.from('medicoes').insert([{
      obra_id: obraAtiva.id, mes, pct_mes: pctMes, total_mes: totalMes,
    }]).select()

    if (errMed) { alert('Erro: ' + errMed.message); setSalvando(false); return }

    if (med?.[0] && detalhes.length > 0) {
      const rows = detalhes.map(d => ({
        medicao_id: med[0].id,
        pac_id: d.pacote_id,
        pac_nome: d.pacote_nome,
        categoria: d.pacote_categoria,
        pav_nome: d.pavimento_nome,
        pct: d.pct,
        val: d.val,
        val_material: d.val_material,
        val_mao_obra: d.val_mao_obra,
        val_servico: d.val_servico,
      }))
      const { error: errDet } = await supabase.from('medicao_detalhes').insert(rows)
      if (errDet) { alert('Erro detalhes: ' + errDet.message); setSalvando(false); return }
    }
    setSalvando(false)
    vibrar([10, 50, 20])
    onNav('historico')
  }

  const resultado = step === 4 ? calcResultado() : null
  const steps = ['Obra & Mês', 'Itens', 'Percentuais', 'Resultado']

  if (!obraAtiva) return (
    <div className={styles.emptyWrap}>
      <div className={styles.emptyIco}>🏗</div>
      <div className={styles.emptyTitulo}>Nenhuma obra selecionada</div>
      <div className={styles.emptyDesc}>
        Vá até a aba Obras, abra a obra desejada e volte aqui para medir.
      </div>
      <button className="btn btn-primary" onClick={() => onNav('obras')}>→ Ir para Obras</button>
    </div>
  )

  return (
    <div>
      {salvando && (
        <div className={styles.salvandoOverlay}>
          <div className={styles.salvandoBox}>
            <div className={styles.salvandoIco}>⏳</div>
            <div className={styles.salvandoTexto}>Salvando medição...</div>
          </div>
        </div>
      )}

      <div className="pg-head">
        <div className={`pg-title ${styles.titulo}`}>NOVA MEDIÇÃO</div>
      </div>

      <div className={styles.banner}>
        <div className={styles.bannerDot} />
        <div>
          <div className={styles.bannerLabel}>OBRA SELECIONADA</div>
          <div className={styles.bannerNome}>{obraAtiva.nome.toUpperCase()}</div>
        </div>
        {obraAtiva.orcamento > 0 && (
          <div className={styles.bannerOrcamento}>
            <div className={styles.bannerLabel}>ORÇAMENTO</div>
            <div className={styles.bannerValor}>{fmt(obraAtiva.orcamento)}</div>
          </div>
        )}
        <button className={`btn btn-ghost btn-sm ${styles.bannerBtn}`} onClick={() => onNav('obras')}>
          Trocar obra
        </button>
      </div>

      <div className="step-indicator">
        {steps.map((s, i) => (
          <div key={i} className={`step${step === i+1 ? ' active' : step > i+1 ? ' done' : ''}`}>
            {i+1} · {s}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div>
          <div className="card">
            <div className={`fg ${styles.fgNoMargin}`}>
              <label>Mês de Referência</label>
              <input type="month" value={mes} onChange={e => setMes(e.target.value)} />
            </div>
          </div>
          <div className={styles.navDir}>
            <button className="btn btn-primary" onClick={() => setStep(2)}>Próximo →</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="card">
            <div className={styles.step2Hint}>Selecione os itens da EAP que serão medidos neste mês:</div>
            {pacotes.length === 0 && (
              <div className="empty-state">
                <div className="empty-ico">📊</div>
                <div>Nenhum item medível cadastrado</div>
                <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                  Vá em "Dados da Obra" e marque itens da EAP como medíveis (ícone ☆) para que apareçam aqui.
                </div>
              </div>
            )}
            <div className="pac-select-grid">
              {categoriasPresentes.map(cat => {
                const lista = pacotes.filter(p => p.categoria === cat)
                if (!lista.length) return null
                return (
                  <div key={cat} className={styles.catBloco}>
                    <div className="sec-label">{cat}</div>
                    <div className="pac-select-grid">
                      {lista.map(p => {
                        const sel = selecionados.includes(p.id)
                        const total = (p.pavimentos||[]).reduce((s,v) => s+(v.valor||0), 0)
                        return (
                          <div key={p.id}
                            className={`pac-sel-item${sel ? ' selected' : ''}`}
                            onClick={() => { vibrar(10); setSelecionados(sel
                              ? selecionados.filter(id => id !== p.id)
                              : [...selecionados, p.id]) }}>
                            <div className="chk">{sel ? '✓' : ''}</div>
                            <div>
                              <div className="psi-name">{p.nome}</div>
                              <div className="psi-meta">{fmt(total)} — {(p.pavimentos||[]).length} pav.</div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          <div className={styles.navEntre}>
            <button className="btn btn-ghost" onClick={() => setStep(1)}>← Voltar</button>
            <button className="btn btn-primary" onClick={irStep3}>Próximo →</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <div className={styles.medicaoResumo}>
            <div className={styles.resumoItem}>
              <div className={styles.resumoLabel}>Itens selecionados</div>
              <div className={styles.resumoValor}>{selecionados.length}</div>
            </div>
            <div className={styles.resumoItem}>
              <div className={styles.resumoLabel}>Pavimentos para medir</div>
              <div className={styles.resumoValor}>
                {Object.keys(percentuais).length}
              </div>
            </div>
            <div className={styles.resumoItem}>
              <div className={styles.resumoLabel}>Preenchidos</div>
              <div className={styles.resumoValor}>
                {Object.values(percentuais).filter(v => v !== '' && v > 0).length} / {Object.keys(percentuais).length}
              </div>
            </div>
          </div>

          <div id="med-pcts-form">
            {categoriasPresentes.map(cat => {
              const lista = pacotes.filter(p => selecionados.includes(p.id) && p.categoria === cat)
              if (!lista.length) return null
              return (
                <div key={cat} className={styles.categoriaMedicao}>
                  <div className={styles.categoriaMedicaoHeader}>
                    <span className={styles.categoriaMedicaoIcon}>📦</span>
                    <span className={styles.categoriaMedicaoNome}>{cat}</span>
                    <span className={styles.categoriaMedicaoCount}>{lista.length} item(ns)</span>
                  </div>
                  
                  {lista.map(pac => {
                    const totalPacMedido = (pac.pavimentos||[]).reduce((acc, pv) => {
                      const kBase = pac.id + '_' + pv.nome
                      const ant = Math.min(acumAnt[kBase] || 0, 100)
                      const max = +(100 - ant).toFixed(2)
                      const pct = Math.min(parseFloat(percentuais[kBase]) || 0, max)
                      return acc + ((pv.valor || 0) * (pct / 100))
                    }, 0)

                    return (
                      <div key={pac.id} className={styles.pacoteMedicaoCard}>
                        <div className={styles.pacoteMedicaoHeader}>
                          <div className={styles.pacoteMedicaoInfo}>
                            <h4 className={styles.pacoteMedicaoNome}>{pac.nome}</h4>
                            <span className={styles.pacoteMedicaoTotal}>{fmt(pac.valor_total)}</span>
                          </div>
                          {totalPacMedido > 0 && (
                            <div className={styles.pacoteMedicaoProgresso}>
                              <span className={styles.pacoteMedicaoMedido}>{fmt(totalPacMedido)}</span>
                              <span className={styles.pacoteMedicaoPct}>
                                {((totalPacMedido / pac.valor_total) * 100).toFixed(1)}%
                              </span>
                            </div>
                          )}
                        </div>

                        <div className={styles.pavimentosLista}>
                          {(pac.pavimentos||[]).map(pv => {
                            const kBase = pac.id + '_' + pv.nome
                            const ant = Math.min(acumAnt[kBase] || 0, 100)
                            const max = +(100 - ant).toFixed(2)
                            const pct = Math.min(parseFloat(percentuais[kBase]) || 0, max)
                            const valMedido = (pv.valor || 0) * (pct / 100)
                            
                            const subs = calcSubsPavimento(pv, pct)
                            const totalCompPav = (pv.val_material||0) + (pv.val_mao_obra||0) + (pv.val_servico||0)
                            const isExp = !!expandido[kBase]
                            const temValor = pct > 0

                            return (
                              <div key={pv.nome} className={`${styles.pavimentoItem} ${temValor ? styles.pavimentoPreenchido : ''}`}>
                                <div className={styles.pavimentoLinhaPrincipal}>
                                  <div className={styles.pavimentoEsquerda}>
                                    <div className={styles.pavimentoNomeWrapper}>
                                      <span className={styles.pavimentoNome}>{pv.nome}</span>
                                      {totalCompPav > 0 && (
                                        <span className={styles.badgeComposicao} title="Possui composição detalhada">
                                          📊
                                        </span>
                                      )}
                                    </div>
                                    <div className={styles.pavimentoValores}>
                                      <span className={styles.valorOrcado}>{fmt(pv.valor)}</span>
                                      {ant > 0 && (
                                        <span className={styles.valorAcumulado}>
                                          acumulado: {ant.toFixed(1)}%
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className={styles.pavimentoDireita}>
                                    <div className={styles.inputWrapper}>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        pattern="[0-9]*[.,]?[0-9]*"
                                        autoComplete="off"
                                        enterKeyHint="next"
                                        placeholder="0.0"
                                        value={percentuais[kBase] ?? ''}
                                        onChange={e => setPct(kBase, e.target.value, max)}
                                        onFocus={e => e.target.select()}
                                        className={`${styles.inputPercentual} ${temValor ? styles.inputComValor : ''}`}
                                      />
                                      <span className={styles.inputSymbol}>%</span>
                                    </div>
                                    <div className={styles.inputMax}>
                                      máx: {max.toFixed(0)}%
                                    </div>
                                    <div className={styles.valorMedidoDisplay}>
                                      {temValor ? fmt(valMedido) : 'R$ 0,00'}
                                    </div>
                                  </div>

                                  {temValor && (
                                    <button
                                      className={`${styles.btnExpandir} ${isExp ? styles.btnExpandirAtivo : ''}`}
                                      onClick={() => toggleExpand(kBase)}
                                    >
                                      {isExp ? '▲' : '▼'}
                                    </button>
                                  )}
                                </div>

                                {temValor && isExp && (
                                  <div className={styles.subitensContainer}>
                                    <div className={styles.subitensHeader}>
                                      <span>Composição do pavimento</span>
                                      <span className={styles.subitensTotal}>{fmt(valMedido)}</span>
                                    </div>
                                    <div className={styles.subitensGrid}>
                                      {SUBS.map(sub => {
                                        const valorSub = subs['val_' + sub]
                                        const pctDaComp = totalCompPav > 0 
                                          ? ((pv['val_'+sub]||0) / totalCompPav * 100) 
                                          : 33.33
                                        return (
                                          <div key={sub} className={styles.subitemCard}>
                                            <div className={styles.subitemIcon}>
                                              {sub === 'material' ? '🧱' : sub === 'mao_obra' ? '👷' : '🔧'}
                                            </div>
                                            <div className={styles.subitemInfo}>
                                              <div className={styles.subitemNome}>{SUBS_LABEL[sub]}</div>
                                              <div className={styles.subitemPercentual}>
                                                {pctDaComp.toFixed(1)}% da composição
                                              </div>
                                            </div>
                                            <div className={styles.subitemValor}>
                                              {fmt(valorSub)}
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
          <div className={styles.navEntre}>
            <button className="btn btn-ghost" onClick={() => setStep(2)}>← Voltar</button>
            <button className="btn btn-primary btn-lg" onClick={() => setStep(4)}>
              Calcular Resultado →
            </button>
          </div>
        </div>
      )}

      {step === 4 && resultado && (() => {
        const { totalMes, pctMes, catMap, detalhes } = resultado
        return (
          <div>
            <div className="resultado-box">
              <div className="r-title">Resultado — {fmtMes(mes)}</div>
              <div className="res-grid">
                <div className="res-stat hi">
                  <div className="rv">{fmt(totalMes)}</div>
                  <div className="rl">Medido este mês</div>
                </div>
                <div className="res-stat">
                  <div className="rv">{pctMes.toFixed(2)}%</div>
                  <div className="rl">% do orçamento (mês)</div>
                </div>
              </div>

              <table className={styles.resultadoTable}>
                <thead>
                  <tr>
                    {['Categoria','Medido R$','% da categ.'].map(h => (
                      <th key={h} className={styles.resultadoTh}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className={styles.resultadoTbody}>
                  {Object.entries(catMap).map(([c, v]) => (
                    <tr key={c}>
                      <td className={styles.resultadoTd}>{c}</td>
                      <td className={styles.resultadoTd}>{fmt(v.val)}</td>
                      <td className={styles.resultadoTd}>{v.orc ? (v.val/v.orc*100).toFixed(2)+'%' : '—'}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className={styles.totalLabel}>TOTAL</td>
                    <td className={styles.totalValor}>{fmt(totalMes)}</td>
                    <td className={styles.totalValor}>{pctMes.toFixed(2)}%</td>
                  </tr>
                </tbody>
              </table>

              <div className={styles.resumoSubs}>
                <div className={styles.resumoSubsTitle}>Breakdown por tipo</div>
                <div className={styles.resumoSubsGrid}>
                  {SUBS.map(sub => {
                    const totalSub = detalhes.reduce((s, d) => s + (d['val_'+sub] || 0), 0)
                    const pctSub = totalMes > 0 ? (totalSub / totalMes * 100) : 0
                    return (
                      <div key={sub} className={styles.resumoSubItem}>
                        <div className={styles.resumoSubLabel}>{SUBS_LABEL[sub]}</div>
                        <div className={styles.resumoSubValor}>{fmt(totalSub)}</div>
                        <div className={styles.resumoSubPct}>{pctSub.toFixed(1)}% do total</div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="card">
              <div className={styles.detalheLabel}>Detalhe por pavimento</div>
              <table className={styles.detalheTable}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Pavimento</th>
                    <th>% Medido</th>
                    <th>Material</th>
                    <th>Mão de Obra</th>
                    <th>Serviço</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {detalhes.map((d, i) => (
                    <tr key={i}>
                      <td>{d.pacote_nome}</td>
                      <td>{d.pavimento_nome}</td>
                      <td><span className="badge b-warn">{d.pct.toFixed(1)}%</span></td>
                      <td>{fmt(d.val_material)}</td>
                      <td>{fmt(d.val_mao_obra)}</td>
                      <td>{fmt(d.val_servico)}</td>
                      <td><strong>{fmt(d.val)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.navEntre}>
              <button className="btn btn-ghost" onClick={() => setStep(3)}>← Corrigir</button>
              <button className="btn btn-success" onClick={salvarMedicao}>✓ Salvar Medição</button>
            </div>
          </div>
        )
      })()}
    </div>
  )
}