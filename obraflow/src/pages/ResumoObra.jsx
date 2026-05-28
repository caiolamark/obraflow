import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import styles from './ResumoObra.module.css'

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function BannerObra({ obraAtiva, onTrocar }) {
  if (!obraAtiva) return null
  return (
    <div className={styles.banner}>
      <div className={styles.bannerDot} />
      <div>
        <div className={styles.bannerLabel}>OBRA SELECIONADA</div>
        <div className={styles.bannerNome}>{obraAtiva.nome}</div>
      </div>
      {obraAtiva.orcamento > 0 && (
        <div className={styles.bannerOrcamento}>
          <div className={styles.bannerLabel}>ORÇAMENTO</div>
          <div className={styles.bannerValor}>{fmt(obraAtiva.orcamento)}</div>
        </div>
      )}
      <button className={`btn btn-ghost btn-sm ${styles.bannerBtn}`} onClick={onTrocar}>
        Trocar obra
      </button>
    </div>
  )
}

export function ResumoObra({ onNav }) {
  const { obraAtiva } = useApp()
  const [dados, setDados] = useState([])
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!obraAtiva) return
    async function carregar() {
      setCarregando(true)

      const { data: pacotes } = await supabase
        .from('pacotes')
        .select('id, nome, categoria, valor_total')
        .eq('obra_id', obraAtiva.id)

      const { data: medidos } = await supabase
        .from('medicao_detalhes')
        .select('pac_id, val')
        .in('pac_id', pacotes.map(p => p.id))

      const totalPorPacote = {}
      medidos?.forEach(m => {
        totalPorPacote[m.pac_id] = (totalPorPacote[m.pac_id] || 0) + Number(m.val)
      })

      const resultado = pacotes.map(p => {
        const medido = totalPorPacote[p.id] || 0
        const falta = p.valor_total - medido
        const pctFalta = p.valor_total > 0 ? (falta / p.valor_total) * 100 : 0
        return { ...p, medido, falta, pctFalta }
      })

      setDados(resultado)
      setCarregando(false)
    }
    carregar()
  }, [obraAtiva])

  const totalOrcado   = dados.reduce((s, d) => s + Number(d.valor_total), 0)
  const totalMedido   = dados.reduce((s, d) => s + d.medido, 0)
  const totalFalta    = dados.reduce((s, d) => s + d.falta, 0)
  const pctFaltaGeral = totalOrcado > 0 ? (totalFalta / totalOrcado) * 100 : 0

  if (!obraAtiva) return (
    <div className={styles.emptyWrap}>
      <div className={styles.emptyIco}>🏗️</div>
      <div className={styles.emptyTitulo}>Nenhuma obra selecionada</div>
      <div className={styles.emptyDesc}>
        Vá até a aba Obras, abra a obra desejada e volte aqui para ver o resumo.
      </div>
      <button className="btn btn-primary" onClick={() => onNav('obras')}>→ Ir para Obras</button>
    </div>
  )

  const statCards = [
    { label: 'Total Orçado', valor: fmt(totalOrcado),               classe: styles.statCorOrcado  },
    { label: 'Total Medido', valor: fmt(totalMedido),               classe: styles.statCorMedido  },
    { label: 'Falta Medir',  valor: fmt(totalFalta),                classe: styles.statCorFalta   },
    { label: '% Falta',      valor: pctFaltaGeral.toFixed(1) + '%', classe: styles.statCorPct     },
  ]

  return (
    <div>
      <div className={`pg-title ${styles.titulo}`}>Resumo de Obra</div>

      <BannerObra obraAtiva={obraAtiva} onTrocar={() => onNav('obras')} />

      {carregando && (
        <div className={styles.carregando}>Carregando...</div>
      )}

      {!carregando && (
        <>
          {/* Cards de totais */}
          <div className={styles.statsRow}>
            {statCards.map(c => (
              <div key={c.label} className={styles.statCard}>
                <div className={styles.statLabel}>{c.label.toUpperCase()}</div>
                <div className={`${styles.statValor} ${c.classe}`}>{c.valor}</div>
              </div>
            ))}
          </div>

          {/* Tabela por pacote */}
          <div className={styles.tabelaWrap}>
            <table className={styles.tabela}>
              <thead>
                <tr className={styles.tabelaHeadRow}>
                  {['Pacote', 'Categoria', 'Orçado', 'Medido', 'Falta Medir', '% Falta do Pacote'].map(h => (
                    <th key={h} className={styles.th}>{h.toUpperCase()}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dados.map((d, i) => (
                  <tr key={d.id} className={`${styles.tr} ${i % 2 !== 0 ? styles.trAlternado : ''}`}>
                    <td className={styles.tdNome}>{d.nome}</td>
                    <td className={styles.tdMuted}>{d.categoria}</td>
                    <td className={styles.tdNormal}>{fmt(d.valor_total)}</td>
                    <td className={styles.tdMedido}>{fmt(d.medido)}</td>
                    <td className={styles.tdFalta}>{fmt(d.falta)}</td>
                    <td className={styles.tdPct}>
                      <div className={styles.barraWrap}>
                        <div className={styles.barraTrack}>
                          <div
                            className={styles.barraFill}
                            style={{ width: Math.min(d.pctFalta, 100) + '%' }}
                          />
                        </div>
                        <span className={styles.barraPct}>{d.pctFalta.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {dados.length === 0 && (
              <div className="empty-state">
                <div className="empty-ico">📋</div>
                <div>Nenhum pacote cadastrado</div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}