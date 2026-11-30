import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts'
import styles from './Comparativo.module.css'

// Encontra o nome do item de topo (1º nível abaixo da raiz) para usar como "categoria"
function categoriaDoItem(item, mapaTodos) {
  if (!item.parent_id) return item.nome
  const pai = mapaTodos[item.parent_id]
  if (!pai) return item.nome
  return categoriaDoItem(pai, mapaTodos)
}

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function fmtMes(mes) {
  if (!mes) return ''
  const [ano, m] = mes.split('-')
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${nomes[parseInt(m)-1]}/${ano}`
}

function BannerObra({ obraAtiva, onTrocar }) {
  if (!obraAtiva) return null
  return (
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
      <button className="btn btn-ghost btn-sm" onClick={onTrocar} style={{ marginLeft: '8px' }}>
        Trocar obra
      </button>
    </div>
  )
}

export function Comparativo({ onNav }) {
  const { obraAtiva } = useApp()
  const [pacotes, setPacotes] = useState([])
  const [medicoes, setMedicoes] = useState([])
  const [detalhes, setDetalhes] = useState([])

  useEffect(() => {
    if (!obraAtiva?.id) return
    carregar()
  }, [obraAtiva])

  async function carregar() {
    const { data: todos } = await supabase.from('eap_items').select('*').eq('obra_id', obraAtiva.id)
    const mapa = {}
    ;(todos || []).forEach(it => { mapa[it.id] = it })

    const { data: mediveis } = await supabase
      .from('eap_items')
      .select('*, eap_composicao(*)')
      .eq('obra_id', obraAtiva.id)
      .eq('medivel', true)

    const transformados = (mediveis || []).map(item => {
      const composicao = item.eap_composicao || []
      const totalComp = composicao.reduce((s, c) => s + (c.valor || 0), 0)
      return {
        id: item.id,
        nome: item.nome,
        categoria: categoriaDoItem(item, mapa),
        valor_total: totalComp || item.valor_orcado || 0,
      }
    })
    setPacotes(transformados)

    const { data: meds } = await supabase
      .from('medicoes').select('*').eq('obra_id', obraAtiva.id).order('mes', { ascending: true })
    setMedicoes(meds || [])

    if (meds?.length) {
      const { data: dets } = await supabase.from('medicao_detalhes').select('*')
        .in('medicao_id', meds.map(m => m.id))
      setDetalhes(dets || [])
    } else {
      setDetalhes([])
    }
  }

  function pctPacoteMes(pacote, medicaoId) {
    const dets = detalhes.filter(d => d.pac_id === pacote.id && d.medicao_id === medicaoId && d.pct > 0)
    if (!dets.length) return null
    const somaVal = dets.reduce((s, d) => s + (d.val || 0), 0)
    const valorTotal = pacote.valor_total || 0
    if (valorTotal === 0) return null
    return (somaVal / valorTotal * 100).toFixed(1)
  }

  const pacotesMedidos = new Set(detalhes.filter(d => d.pct > 0).map(d => d.pac_id))

  const medicoesComAcum = medicoes.map((m, i) => ({
    ...m,
    pct_acum: medicoes.slice(0, i + 1).reduce((s, x) => s + (x.pct_mes || 0), 0)
  }))

  const chartData = medicoesComAcum.map(m => ({
    mes: fmtMes(m.mes),
    mes_pct: parseFloat((m.pct_mes || 0).toFixed(2)),
    acum_pct: parseFloat((m.pct_acum || 0).toFixed(2)),
  }))

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null
    return (
      <div className={styles.tooltip}>
        <div className={styles.tooltipLabel}>{label}</div>
        {payload.map((p, i) => (
          <div key={i} className={styles.tooltipItem} style={{ color: p.fill }}>
            {p.name}: {p.value}%
          </div>
        ))}
      </div>
    )
  }

  if (!obraAtiva) return (
    <div className={styles.emptyWrap}>
      <div className={styles.emptyIco}>📊</div>
      <div className={styles.emptyTitulo}>Nenhuma obra selecionada</div>
      <div className={styles.emptyDesc}>
        Vá até a aba Obras, abra a obra desejada e volte aqui para comparar.
      </div>
      <button className="btn btn-primary" onClick={() => onNav('obras')}>→ Ir para Obras</button>
    </div>
  )

  const categoriasPresentes = [...new Set(pacotes.map(p => p.categoria))]

  return (
    <div>
      <div className={`pg-title ${styles.titulo}`}>Comparativo</div>

      <BannerObra obraAtiva={obraAtiva} onTrocar={() => onNav('obras')} />

      {chartData.length > 0 && (
        <div className={`card ${styles.chartCard}`}>
          <div className={styles.chartSubtitulo}>Avanço Geral da Obra — Mês a Mês</div>
          <div className={styles.chartLegenda}>
            <div className={styles.legendaItem}>
              <div className={styles.legendaDot} style={{ background: '#f5a623' }} /> % do mês
            </div>
            <div className={styles.legendaItem}>
              <div className={styles.legendaDot} style={{ background: '#e8714a' }} /> % acumulado
            </div>
          </div>
          <div className={styles.chartWrap}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 16, right: 16, left: -16, bottom: 8 }} barCategoryGap="30%">
                <XAxis dataKey="mes" tick={{ fontSize: 12, fill: 'var(--muted, #888)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted, #888)' }} tickFormatter={v => `${v}%`} domain={[0, 'auto']} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="mes_pct" name="% do mês" fill="#f5a623" radius={[4, 4, 0, 0]} maxBarSize={52}>
                  <LabelList dataKey="mes_pct" position="top" formatter={v => `${v}%`} style={{ fontSize: 11, fill: '#f5a623' }} />
                </Bar>
                <Bar dataKey="acum_pct" name="% acumulado" fill="#e8714a" radius={[4, 4, 0, 0]} maxBarSize={52}>
                  <LabelList dataKey="acum_pct" position="top" formatter={v => `${v}%`} style={{ fontSize: 11, fill: '#e8714a' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {categoriasPresentes.map(cat => {
        const lista = pacotes.filter(p => p.categoria === cat && pacotesMedidos.has(p.id))
        if (!lista.length) return null
        return (
          <div key={cat} className={styles.categoriaBloco}>
            <div className={styles.categoriaLabel}>{cat}</div>
            <div className={`card ${styles.tabelaCard}`}>
              <table className={styles.tabela}>
                <thead>
                  <tr className={styles.tabelaHead}>
                    <th className={styles.th}>Item</th>
                    {medicoes.map(m => (
                      <th key={m.id} className={styles.th}>{fmtMes(m.mes).toUpperCase()}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lista.map(p => (
                    <tr key={p.id} className={styles.tabelaRow}>
                      <td className={styles.td}>{p.nome}</td>
                      {medicoes.map(m => {
                        const pct = pctPacoteMes(p, m.id)
                        return (
                          <td key={m.id} className={styles.td} style={{ opacity: pct === null ? 0.3 : 1 }}>
                            {pct !== null ? `${pct}%` : '—'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      {pacotesMedidos.size === 0 && (
        <div className="empty-state">
          <div className="empty-ico">📊</div>
          <div>Nenhum dado para comparar</div>
        </div>
      )}
    </div>
  )
}