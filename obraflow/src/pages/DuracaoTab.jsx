import { useEffect, useMemo, useState } from 'react'
import styles from './DuracaoTab.module.css'

const STATUS_LABEL = {
  concluido: 'Concluído',
  andamento: 'Em andamento',
  prazo: 'Próx. do prazo',
  atrasado: 'Atrasado',
  planejado: 'Planejado',
}

function fmtData(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('pt-BR')
}

function diffDias(inicio, fim) {
  const d1 = new Date(inicio + 'T00:00:00')
  const d2 = new Date(fim + 'T00:00:00')
  return Math.round((d2 - d1) / 86400000)
}

/**
 * Aba "Nova Duração" — tabela expansível por pavimento.
 * Cada pavimento lista TODAS as EAPs (atividades). Uma EAP já lançada
 * aparece em modo leitura (quantidade/duração/status). Uma EAP ainda não
 * lançada vira uma linha editável: quantidade + indicador + equipe + data,
 * com a duração calculada ao vivo e um botão de salvar por linha.
 */
export default function DuracaoTab({
  pavimentos,
  atividades,
  indicadores,
  equipes,
  floors,
  atividadeInicial,
  onSalvarLinha,
  onIrParaGantt,
  onIrParaIndicadores,
}) {
  const [busca, setBusca] = useState('')
  const [somentePendentes, setSomentePendentes] = useState(false)
  const [expandidos, setExpandidos] = useState(() => new Set(atividades.map(a => a.id)))

  // Ao chegar aqui vindo do "+" de uma EAP específica, garante que o grupo
  // dela esteja expandido e traz ele pra visão.
  useEffect(() => {
    if (!atividadeInicial) return
    setExpandidos(prev => new Set(prev).add(atividadeInicial))
    const el = document.getElementById(`eap-grupo-${atividadeInicial}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [atividadeInicial])

  function toggle(id) {
    setExpandidos(prev => {
      const n = new Set(prev)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  const atividadesFiltradas = useMemo(() => {
    if (!busca.trim()) return atividades
    const q = busca.trim().toLowerCase()
    return atividades.filter(a => a.nome.toLowerCase().includes(q) || (a.codigo || '').toLowerCase().includes(q))
  }, [atividades, busca])

  if (!pavimentos.length) {
    return (
      <div className={styles.vazio}>
        Nenhum pavimento cadastrado ainda. Crie um pavimento na aba <strong>Gráfico de Gantt</strong> para
        começar a lançar durações.
      </div>
    )
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <input
          className={styles.busca}
          placeholder="Buscar EAP por nome ou código..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
        />
        <label className={styles.checkLabel}>
          <input type="checkbox" checked={somentePendentes} onChange={e => setSomentePendentes(e.target.checked)} />
          Só pavimentos pendentes
        </label>
        <div className={styles.toolbarAcoes}>
          <button className={styles.linkBtn} onClick={() => setExpandidos(new Set(atividades.map(a => a.id)))}>
            Expandir tudo
          </button>
          <button className={styles.linkBtn} onClick={() => setExpandidos(new Set())}>
            Recolher tudo
          </button>
        </div>
      </div>

      {atividadesFiltradas.map(atividade => {
        // pra cada pavimento, descobre se essa EAP já foi lançada nele
        // (o casamento é por nome, já que a view do Gantt não traz atividade_id)
        const porPavimento = pavimentos.map(pav => {
          const floor = floors.find(f => f.id === pav.id)
          const lancada = floor?.activities.find(a => a.name === atividade.nome) || null
          return { pavimento: pav, lancada }
        })

        const linhas = porPavimento.filter(l => !somentePendentes || !l.lancada)
        const totalLancadas = porPavimento.filter(l => l.lancada).length
        const totalPendentes = pavimentos.length - totalLancadas
        const aberto = expandidos.has(atividade.id)

        return (
          <div key={atividade.id} id={`eap-grupo-${atividade.id}`} className={`card ${styles.grupo}`}>
            <button className={styles.grupoHead} onClick={() => toggle(atividade.id)}>
              <span className={`${styles.chevron} ${aberto ? styles.chevronAberto : ''}`}>▶</span>
              <span className={styles.icone}>{iconePorNome(atividade.nome)}</span>
              <span className={styles.grupoNome}>{atividade.nome}</span>
              <span className={styles.grupoStats}>
                <span className={`${styles.pill} ${styles.pillLancada}`}>{totalLancadas} lançados</span>
                <span className={`${styles.pill} ${styles.pillPendente}`}>{totalPendentes} pendentes</span>
              </span>
            </button>

            {aberto && (
              <div className={styles.tabelaScroll}>
                <table className={styles.tabela}>
                  <thead>
                    <tr>
                      <th className={styles.colEap}>Pavimento</th>
                      <th>Unidade</th>
                      <th>Quantidade</th>
                      <th>Indicador</th>
                      <th>Nº equipes</th>
                      <th>Equipe</th>
                      <th>Início</th>
                      <th>Duração</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map(({ pavimento, lancada }) => (
                      <LinhaPavimento
                        key={pavimento.id}
                        pavimento={pavimento}
                        atividade={atividade}
                        lancada={lancada}
                        indicadores={indicadores.filter(i => i.atividade_id === atividade.id)}
                        equipes={equipes}
                        onSalvar={payload => onSalvarLinha({ pavimentoId: pavimento.id, atividadeId: atividade.id, ...payload })}
                        onIrParaGantt={onIrParaGantt}
                        onIrParaIndicadores={onIrParaIndicadores}
                      />
                    ))}
                    {!linhas.length && (
                      <tr>
                        <td colSpan={10} className={styles.vazioLinha}>
                          Nenhum pavimento encontrado com esse filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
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

function LinhaPavimento({ pavimento, atividade, lancada, indicadores, equipes, onSalvar, onIrParaGantt, onIrParaIndicadores }) {
  const [quantidade, setQuantidade] = useState('')
  const [indicadorId, setIndicadorId] = useState('')
  const [equipeNome, setEquipeNome] = useState('')
  const [multiplicador, setMultiplicador] = useState(1)
  const [dataInicio, setDataInicio] = useState('')
  const [salvando, setSalvando] = useState(false)

  const indicador = indicadores.find(i => i.id === indicadorId)

  const duracao = useMemo(() => {
    if (!indicador || !quantidade) return null
    const mult = Number(multiplicador) || 1
    const d = Number(quantidade) / (indicador.produtividade_padrao * mult)
    return Number.isFinite(d) ? d : null
  }, [indicador, quantidade, multiplicador])

  const podeSalvar = !!quantidade && Number(quantidade) > 0 && !!indicadorId && !!equipeNome.trim() && !!dataInicio

  async function salvar() {
    setSalvando(true)
    const ok = await onSalvar({
      quantidade,
      indicadorId,
      equipeNome,
      multiplicador,
      dataInicio,
      status: 'planejado',
      progresso: 0,
    })
    setSalvando(false)
    if (ok) {
      setQuantidade('')
      setIndicadorId('')
      setEquipeNome('')
      setMultiplicador(1)
      setDataInicio('')
    }
  }

  // ── EAP já lançada nesse pavimento: linha em modo leitura ──
  if (lancada) {
    const dias = diffDias(lancada.start, lancada.end)
    return (
      <tr className={styles.linhaLancada}>
        <td className={styles.colEap}>{pavimento.nome}</td>
        <td className={styles.mutedCell}>{atividade.unidade_medida?.split('/')[0] || '—'}</td>
        <td>{lancada.quantidade ?? '—'}</td>
        <td className={styles.mutedCell}>{lancada.produtividade ?? '—'}</td>
        <td className={styles.mutedCell}>{lancada.multiplicador ?? '—'}</td>
        <td colSpan={2} className={styles.mutedCell}>
          {fmtData(lancada.start)} → {fmtData(lancada.end)}
        </td>
        <td>{Number.isFinite(dias) ? `${dias} dias` : '—'}</td>
        <td>
          <span className={`${styles.badge} ${styles[`badge_${lancada.status}`] || ''}`}>
            {STATUS_LABEL[lancada.status] || lancada.status}
          </span>
        </td>
        <td>
          {onIrParaGantt && (
            <button className={styles.linkBtn} onClick={() => onIrParaGantt(lancada.id)}>
              Editar
            </button>
          )}
        </td>
      </tr>
    )
  }

  // ── EAP pendente nesse pavimento: linha editável ──
  return (
    <tr>
      <td className={styles.colEap}>{pavimento.nome}</td>
      <td className={styles.mutedCell}>{atividade.unidade_medida?.split('/')[0] || '—'}</td>
      <td>
        <input
          className={styles.inputCell}
          type="number"
          step="0.01"
          value={quantidade}
          onChange={e => setQuantidade(e.target.value)}
          placeholder="0"
        />
      </td>
      <td>
        {indicadores.length ? (
          <select className={styles.selectCell} value={indicadorId} onChange={e => setIndicadorId(e.target.value)}>
            <option value="">Selecione...</option>
            {indicadores.map(i => (
              <option key={i.id} value={i.id}>
                {i.codigo} · {i.produtividade_padrao}
              </option>
            ))}
          </select>
        ) : (
          <button className={styles.semIndicador} onClick={onIrParaIndicadores} title="Cadastrar indicador para essa EAP">
            cadastrar →
          </button>
        )}
      </td>
      <td>
        <input
          className={styles.inputCellNum}
          type="number"
          min="1"
          step="0.5"
          value={multiplicador}
          onChange={e => setMultiplicador(e.target.value)}
        />
      </td>
      <td>
        <input
          className={styles.inputCell}
          list={`equipes-${atividade.id}-${pavimento.id}`}
          value={equipeNome}
          onChange={e => setEquipeNome(e.target.value)}
          placeholder="Equipe"
        />
        <datalist id={`equipes-${atividade.id}-${pavimento.id}`}>
          {equipes.map(eq => (
            <option key={eq.id} value={eq.nome} />
          ))}
        </datalist>
      </td>
      <td>
        <input className={styles.inputCellData} type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} />
      </td>
      <td className={styles.duracaoCell}>{duracao ? `${duracao.toFixed(1)} dias` : '—'}</td>
      <td className={styles.mutedCell}>Planejado</td>
      <td>
        <button className={styles.btnSalvarLinha} disabled={!podeSalvar || salvando} onClick={salvar} title="Adicionar ao cronograma">
          {salvando ? '···' : '✓'}
        </button>
      </td>
    </tr>
  )
}
