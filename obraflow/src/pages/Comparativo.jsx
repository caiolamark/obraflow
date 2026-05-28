import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList } from 'recharts'
import styles from './Comparativo.module.css'

const CATEGORIAS = ['Diretos Civil', 'Diretos Instalações', 'Indiretos']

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
    Promise.all([
      supabase.from('pacotes').select('id, nome, categoria, valor_total').eq('obra_id', obraAtiva.id),
      supabase.from('medicoes').select('*').eq('obra_id', obraAtiva.id).order('mes', { ascending: true }),
    ]).then(([{ data: pacs }, { data: meds }]) => {
      setPacotes(pacs || [])
      setMedicoes(meds || [])
      if (meds?.length) {
        supabase.from('medicao_detalhes').select('*')
          .in('medicao_id', meds.map(m => m.id))
          .then(({ data }) => setDetalhes(data || []))
      } else {
        setDetalhes([])
      }
    })
  }, [obraAtiva])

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

      {CATEGORIAS.map(cat => {
        const lista = pacotes.filter(p => p.categoria === cat && pacotesMedidos.has(p.id))
        if (!lista.length) return null
        return (
          <div key={cat} className={styles.categoriaBloco}>
            <div className={styles.categoriaLabel}>{cat}</div>
            <div className={`card ${styles.tabelaCard}`}>
              <table className={styles.tabela}>
                <thead>
                  <tr className={styles.tabelaHead}>
                    <th className={styles.th}>Pacote</th>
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