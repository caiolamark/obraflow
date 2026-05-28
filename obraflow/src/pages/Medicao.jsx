import { useState, useEffect } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './Medicao.module.css'

const CATEGORIAS = ['Diretos Civil', 'Diretos Instalações', 'Indiretos']

function fmt(v) {
  return 'R$ ' + Number(v||0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2})
}
function fmtMes(m) {
  if (!m) return ''
  const [y, mo] = m.split('-')
  return ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'][+mo-1]+'/'+y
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

  useEffect(() => {
    if (obraAtiva?.id) carregarPacotes()
  }, [obraAtiva])

  async function carregarPacotes() {
    const { data } = await supabase
      .from('pacotes').select('*, pavimentos(*)').eq('obra_id', obraAtiva.id)
    setPacotes(data || [])
  }

  async function irStep3() {
    if (!selecionados.length) return alert('Selecione ao menos um pacote')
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
      .forEach(p => p.pavimentos.forEach(pv => { init[p.id+'_'+pv.nome] = '' }))
    setPercentuais(init)
    setStep(3)
  }

  function setPct(key, val, max) {
    const v = Math.min(Math.max(parseFloat(val) || 0, 0), max)
    setPercentuais(p => ({ ...p, [key]: val === '' ? '' : v }))
  }

  function calcResultado() {
    const pacsSel = pacotes.filter(p => selecionados.includes(p.id))
    let totalMes = 0
    const catMap = {}
    const detalhes = []
    pacsSel.forEach(pac => {
      let valPac = 0
      pac.pavimentos.forEach(pv => {
        const k = pac.id + '_' + pv.nome
        const ant = Math.min(acumAnt[k] || 0, 100)
        const max = 100 - ant
        const pct = Math.min(Math.max(parseFloat(percentuais[k]) || 0, 0), max)
        const val = pv.valor * (pct / 100)
        valPac += val
        if (pct > 0) detalhes.push({
          pacote_id: pac.id, pacote_nome: pac.nome,
          pacote_categoria: pac.categoria,
          pavimento_nome: pv.nome, pct, val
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
      }))
      const { error: errDet } = await supabase.from('medicao_detalhes').insert(rows)
      if (errDet) { alert('Erro detalhes: ' + errDet.message); setSalvando(false); return }
    }
    setSalvando(false)
    onNav('historico')
  }

  const resultado = step === 4 ? calcResultado() : null
  const steps = ['Obra & Mês', 'Pacotes', 'Percentuais', 'Resultado']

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

      {/* Banner da obra ativa */}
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

      {/* Step indicator */}
      <div className="step-indicator">
        {steps.map((s, i) => (
          <div key={i} className={`step${step === i+1 ? ' active' : step > i+1 ? ' done' : ''}`}>
            {i+1} · {s}
          </div>
        ))}
      </div>

      {/* STEP 1 */}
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

      {/* STEP 2 */}
      {step === 2 && (
        <div>
          <div className="card">
            <div className={styles.step2Hint}>Selecione os pacotes que serão medidos neste mês:</div>
            <div className="pac-select-grid">
              {CATEGORIAS.map(cat => {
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
                            onClick={() => setSelecionados(sel ? selecionados.filter(id => id !== p.id) : [...selecionados, p.id])}>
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

      {/* STEP 3 */}
      {step === 3 && (
        <div>
          <div id="med-pcts-form">
            {CATEGORIAS.map(cat => {
              const lista = pacotes.filter(p => selecionados.includes(p.id) && p.categoria === cat)
              if (!lista.length) return null
              return (
                <div key={cat}>
                  <div className="sec-label">{cat}</div>
                  {lista.map(pac => {
                    const total = (pac.pavimentos||[]).reduce((s,v) => s+(v.valor||0), 0)
                    return (
                      <div key={pac.id} className="med-pacote">
                        <div className="med-pacote-head">
                          <h4>{pac.nome}</h4>
                          <span className={styles.pacoteTotal}>{fmt(total)}</span>
                        </div>
                        <div>
                          {(pac.pavimentos||[]).map(pv => {
                            const k = pac.id + '_' + pv.nome
                            const ant = Math.min(acumAnt[k] || 0, 100)
                            const max = +(100 - ant).toFixed(2)
                            const pct = parseFloat(percentuais[k]) || 0
                            const val = pv.valor * (pct / 100)
                            return (
                              <div key={pv.nome} className="med-pav-row">
                                <div className="med-pav-name">{pv.nome}</div>
                                <div className="med-pav-orc">{fmt(pv.valor)}</div>
                                <div className="med-pav-pct">
                                  <input
                                    type="number" min="0" max={max} step="0.1" placeholder="0"
                                    value={percentuais[k] ?? ''}
                                    onChange={e => setPct(k, e.target.value, max)}
                                  />
                                  <span>%</span>
                                </div>
                                <div className="med-pav-acum">{ant > 0 ? `ant: ${ant.toFixed(1)}%` : ''}</div>
                                <div className={styles.pavVal}>
                                  {pct > 0 ? fmt(val) : '—'}
                                </div>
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
            <button className="btn btn-primary" onClick={() => setStep(4)}>Calcular →</button>
          </div>
        </div>
      )}

      {/* STEP 4 */}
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
                <div className="res-stat gr">
                  <div className="rv">{pctMes.toFixed(2)}%</div>
                  <div className="rl">Acumulado após medição</div>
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
            </div>

            <div className="card">
              <div className={styles.detalheLabel}>Detalhe por pacote / pavimento</div>
              <table>
                <thead>
                  <tr>
                    <th>Pacote</th><th>Pavimento</th><th>% Medido</th><th>Valor (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {detalhes.map((d, i) => (
                    <tr key={i}>
                      <td>{d.pacote_nome}</td>
                      <td>{d.pavimento_nome}</td>
                      <td><span className="badge b-warn">{d.pct.toFixed(1)}%</span></td>
                      <td>{fmt(d.val)}</td>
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