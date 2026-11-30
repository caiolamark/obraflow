import { useState, useEffect, useMemo, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './DetalheObra.module.css'

const TIPOS_PAV = {
  subsolo: 'Subsolo',
  terreo: 'Térreo',
  tipo: 'Tipo',
  cobertura: 'Cobertura',
  casa_maquinas: 'Casa de Máquinas',
  outro: 'Outro',
}

const CATEGORIAS_NIVEL1 = ['Diretos Civil', 'Diretos Instalações', 'Indiretos']

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function fmtMes(mes) {
  if (!mes) return '—'
  const [ano, m] = mes.split('-')
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${nomes[parseInt(m) - 1]}/${ano}`
}

// Máscara de dinheiro baseada em centavos (padrão "calculadora"): os dígitos
// digitados são sempre interpretados como centavos, evitando o bug de
// multiplicação ao reprocessar o texto já formatado.
function parseValor(valor) {
  if (!valor) return 0
  const digits = valor.toString().replace(/\D/g, '')
  if (!digits) return 0
  return Number(digits) / 100
}

function fmtInput(valor) {
  if (valor === '' || valor === null || valor === undefined) return ''
  const digits = valor.toString().replace(/\D/g, '')
  if (!digits) return ''
  const num = Number(digits) / 100
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

const STATUS_LABEL = {
  em_andamento: { label: 'Em andamento', cor: '#39b54a' },
  concluida:    { label: 'Concluída',    cor: '#2980b9' },
  pausada:      { label: 'Pausada',      cor: '#e67e22' },
  planejada:    { label: 'Planejada',    cor: '#8e44ad' },
}

// ── Linha da árvore EAP ──
function EapRow({ item, nome, numero, depth, valor, percent, isRoot, hasChildren, expanded, onToggle, onAddChild, onEdit, onDelete, onComposicao, onDesmarcar }) {
  const medivel = item?.medivel
  return (
    <tr style={{ borderBottom: '1px solid var(--border, #eee)', background: depth === 0 ? 'var(--surface2, #faf8f5)' : 'transparent' }}>
      <td style={{ padding: '10px 8px', paddingLeft: 8 + depth * 22, whiteSpace: 'nowrap' }}>
        {hasChildren ? (
          <button onClick={onToggle} style={{ background: 'none', border: 'none', cursor: 'pointer', marginRight: 6, fontSize: '11px', width: 14 }}>
            {expanded ? '▾' : '▸'}
          </button>
        ) : <span style={{ display: 'inline-block', width: 20 }} />}
        {/* Categorias de nível 1 (depth 0) sempre exibem ícone de pasta, mesmo sem subitens ainda */}
        <span style={{ marginRight: 6 }}>{hasChildren || isRoot || depth === 0 ? '📁' : '📄'}</span>
        <span style={{ fontSize: '12px', color: 'var(--muted, #888)' }}>{numero}</span>
      </td>
      <td style={{ padding: '10px 8px', fontWeight: depth <= 1 ? 700 : 400, fontSize: depth === 0 ? '14px' : '13px' }}>
        {nome}
        {medivel && (
          <span style={{ marginLeft: 8, fontSize: '10px', background: '#eafaf0', color: '#39b54a', padding: '2px 6px', borderRadius: '10px' }}>
            📊 medível
          </span>
        )}
      </td>
      <td style={{ padding: '10px 8px' }}>{fmt(valor)}</td>
      <td style={{ padding: '10px 8px' }}>{percent}</td>
      <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
        {!isRoot && (
          <button title={medivel ? 'Editar composição de medição' : 'Marcar como medível'} onClick={onComposicao}
            style={{ border: 'none', background: 'none', cursor: 'pointer', marginRight: 8 }}>
            {medivel ? '📊' : '☆'}
          </button>
        )}
        <button title="Adicionar subitem" onClick={onAddChild}
          style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--accent, #39b54a)', fontWeight: 700, marginRight: 8 }}>+</button>
        {!isRoot && (
          <>
            <button title="Editar" onClick={onEdit}
              style={{ border: 'none', background: 'none', cursor: 'pointer', marginRight: 8 }}>✎</button>
            {medivel && (
              <button title="Desmarcar medível" onClick={onDesmarcar}
                style={{ border: 'none', background: 'none', cursor: 'pointer', marginRight: 8 }}>🚫</button>
            )}
            <button title="Excluir" onClick={onDelete}
              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#e74c3c' }}>×</button>
          </>
        )}
      </td>
    </tr>
  )
}

export function DetalheObra({ onNav }) {
  const { obraAtiva } = useApp()

  // ── EAP hierárquica ──
  const [eapItems, setEapItems] = useState([])
  const [expandedIds, setExpandedIds] = useState(new Set())
  const [modalItemAberto, setModalItemAberto] = useState(false)
  const [formItem, setFormItem] = useState({ parentId: null, editingId: null, nome: '', valor: '' })

  // ── Composição de medição por item ──
  const [modalComposicaoAberto, setModalComposicaoAberto] = useState(false)
  const [itemComposicao, setItemComposicao] = useState(null)
  const [composicaoLinhas, setComposicaoLinhas] = useState([])

  // ── Pavimentos ──
  const [pavimentosCadastro, setPavimentosCadastro] = useState([])

  useEffect(() => {
    if (obraAtiva) {
      carregarEapItems()
      carregarPavimentos()
    }
  }, [obraAtiva])

  // ── EAP hierárquica: dados ──
  async function carregarEapItems() {
    const { data, error } = await supabase.from('eap_items').select('*').eq('obra_id', obraAtiva.id).order('ordem')
    if (error) { console.error(error.message); alert('Erro ao carregar EAP: ' + error.message); setEapItems([]); return }
    setEapItems(data || [])
  }

  const childrenMap = useMemo(() => {
    const map = {}
    eapItems.forEach(it => {
      const key = it.parent_id || 'root'
      if (!map[key]) map[key] = []
      map[key].push(it)
    })
    Object.values(map).forEach(arr => arr.sort((a, b) => (a.ordem || 0) - (b.ordem || 0)))
    return map
  }, [eapItems])

  const itemsById = useMemo(() => {
    const map = {}
    eapItems.forEach(it => { map[it.id] = it })
    return map
  }, [eapItems])

  // Categorias de nível 1 já cadastradas nesta obra (usado para não deixar duplicar
  // "Diretos Civil", "Diretos Instalações" ou "Indiretos")
  const categoriasUsadas = useMemo(() => {
    return (childrenMap['root'] || [])
      .filter(it => it.id !== formItem.editingId)
      .map(it => it.nome)
  }, [childrenMap, formItem.editingId])

  function computeValue(id) {
    const kids = childrenMap[id] || []
    if (kids.length === 0) {
      return itemsById[id] ? Number(itemsById[id].valor_orcado) || 0 : 0
    }
    return kids.reduce((s, k) => s + computeValue(k.id), 0)
  }

  const rootValue = useMemo(() => {
    return (childrenMap['root'] || []).reduce((s, k) => s + computeValue(k.id), 0)
  }, [childrenMap])

  function toggleExpand(id) {
    setExpandedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function abrirModalItem(parentId) {
    setFormItem({ parentId, editingId: null, nome: '', valor: '' })
    setModalItemAberto(true)
  }

  function abrirModalEdicaoItem(item) {
    setFormItem({ parentId: item.parent_id, editingId: item.id, nome: item.nome, valor: fmtInput(String(Math.round((item.valor_orcado || 0) * 100))) })
    setModalItemAberto(true)
  }

  async function salvarItem() {
    if (!formItem.nome.trim()) {
      alert('Informe o nome do item antes de salvar.')
      return
    }
    if (formItem.parentId === null) {
      const jaExiste = (childrenMap['root'] || []).some(
        it => it.nome === formItem.nome && it.id !== formItem.editingId
      )
      if (jaExiste) {
        alert('Essa categoria já foi cadastrada nesta obra.')
        return
      }
    }
    if (formItem.editingId) {
      const { error } = await supabase.from('eap_items')
        .update({ nome: formItem.nome.trim(), valor_orcado: parseValor(formItem.valor) })
        .eq('id', formItem.editingId)
      if (error) { alert('Erro ao salvar: ' + error.message); return }
    } else {
      const ordem = (childrenMap[formItem.parentId || 'root'] || []).length
      const { error } = await supabase.from('eap_items').insert([{
        obra_id: obraAtiva.id,
        parent_id: formItem.parentId,
        nome: formItem.nome.trim(),
        valor_orcado: parseValor(formItem.valor),
        ordem,
      }])
      if (error) { alert('Erro ao criar item: ' + error.message); return }
      if (formItem.parentId) setExpandedIds(prev => new Set(prev).add(formItem.parentId))
    }
    setModalItemAberto(false)
    carregarEapItems()
  }

  async function removerItem(id) {
    if (!confirm('Excluir este item e todos os seus subitens? Isso também remove a composição de medição vinculada.')) return
    const { error } = await supabase.from('eap_items').delete().eq('id', id)
    if (error) { alert('Erro ao excluir: ' + error.message); return }
    carregarEapItems()
  }

  // ── Composição de medição ──
  function calcLinhaTotal(l) {
    return (parseFloat(l.val_material) || 0) + (parseFloat(l.val_mao_obra) || 0) + (parseFloat(l.val_servico) || 0)
  }

  async function abrirModalComposicao(item) {
    setItemComposicao(item)
    const { data, error } = await supabase.from('eap_composicao').select('*').eq('eap_item_id', item.id)
    if (error) { alert('Erro ao carregar composição: ' + error.message); return }
    if (data && data.length) {
      setComposicaoLinhas(data.map(c => ({
        pavimento_id: c.pavimento_id || '',
        val_material: c.val_material || '',
        val_mao_obra: c.val_mao_obra || '',
        val_servico: c.val_servico || '',
      })))
    } else {
      setComposicaoLinhas([{ pavimento_id: '', val_material: '', val_mao_obra: '', val_servico: '' }])
    }
    setModalComposicaoAberto(true)
  }

  function fecharModalComposicao() {
    setModalComposicaoAberto(false)
    setItemComposicao(null)
    setComposicaoLinhas([])
  }

  function addLinhaComposicao() {
    setComposicaoLinhas(prev => [...prev, { pavimento_id: '', val_material: '', val_mao_obra: '', val_servico: '' }])
  }

  function removeLinhaComposicao(i) {
    if (composicaoLinhas.length === 1) return
    setComposicaoLinhas(prev => prev.filter((_, idx) => idx !== i))
  }

  function updateLinhaComposicao(i, campo, valor) {
    setComposicaoLinhas(prev => {
      const next = [...prev]
      next[i] = { ...next[i], [campo]: valor }
      return next
    })
  }

  const pavimentosUsadosComposicao = useMemo(() => {
    return composicaoLinhas.map(l => l.pavimento_id).filter(Boolean)
  }, [composicaoLinhas])

  async function salvarComposicao() {
    const validas = composicaoLinhas.filter(l => l.pavimento_id)
    if (validas.length === 0) return alert('Adicione ao menos um pavimento na composição')

    const invalida = validas.find(l => calcLinhaTotal(l) === 0)
    if (invalida) return alert('Preencha os valores de todos os pavimentos adicionados.')

    const { error: errDel } = await supabase.from('eap_composicao').delete().eq('eap_item_id', itemComposicao.id)
    if (errDel) { alert('Erro: ' + errDel.message); return }

    const rows = validas.map(l => {
      const pav = pavimentosCadastro.find(p => p.id === l.pavimento_id)
      return {
        eap_item_id: itemComposicao.id,
        pavimento_id: l.pavimento_id,
        nome: pav?.nome || 'Pavimento',
        valor: calcLinhaTotal(l),
        val_material: parseFloat(l.val_material) || 0,
        val_mao_obra: parseFloat(l.val_mao_obra) || 0,
        val_servico: parseFloat(l.val_servico) || 0,
      }
    })

    const { error: errComp } = await supabase.from('eap_composicao').insert(rows)
    if (errComp) { alert('Erro ao salvar composição: ' + errComp.message); return }

    const totalItem = rows.reduce((s, r) => s + r.valor, 0)
    const { error: errItem } = await supabase.from('eap_items')
      .update({ medivel: true, valor_orcado: totalItem })
      .eq('id', itemComposicao.id)
    if (errItem) { alert('Erro ao atualizar item: ' + errItem.message); return }

    fecharModalComposicao()
    carregarEapItems()
  }

  async function desmarcarMedivel(item) {
    if (!confirm('Isso vai remover a composição de medição deste item. Continuar?')) return
    await supabase.from('eap_composicao').delete().eq('eap_item_id', item.id)
    const { error } = await supabase.from('eap_items').update({ medivel: false }).eq('id', item.id)
    if (error) { alert('Erro: ' + error.message); return }
    carregarEapItems()
  }

  // Categorias de nível 1 (parent_id null) numeradas 1, 2, 3...
  // Subitens numerados como 1.1, 1.2... a partir do prefixo do pai.
  function renderTree(parentKey, depth, prefix) {
    const kids = childrenMap[parentKey] || []
    let rows = []
    kids.forEach((item, idx) => {
      const numero = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`
      const valor = computeValue(item.id)
      const percent = rootValue ? ((valor / rootValue) * 100).toFixed(1) + '%' : '—'
      const hasChildren = (childrenMap[item.id] || []).length > 0
      const isExpanded = expandedIds.has(item.id)
      rows.push(
        <EapRow key={item.id} item={item} nome={item.nome} numero={numero} depth={depth} valor={valor} percent={percent}
          hasChildren={hasChildren} expanded={isExpanded}
          onToggle={() => toggleExpand(item.id)}
          onAddChild={() => abrirModalItem(item.id)}
          onEdit={() => abrirModalEdicaoItem(item)}
          onDelete={() => removerItem(item.id)}
          onComposicao={() => abrirModalComposicao(item)}
          onDesmarcar={() => desmarcarMedivel(item)}
        />
      )
      if (hasChildren && isExpanded) rows = rows.concat(renderTree(item.id, depth + 1, numero))
    })
    return rows
  }

  // ── Pavimentos ──
  async function carregarPavimentos() {
    const { data } = await supabase.from('obra_pavimentos').select('*').eq('obra_id', obraAtiva.id).order('nome')
    setPavimentosCadastro(data || [])
  }

  const contagemTipos = useMemo(() => {
    const acc = {}
    pavimentosCadastro.forEach(p => { const t = p.tipo || 'tipo'; acc[t] = (acc[t] || 0) + 1 })
    return acc
  }, [pavimentosCadastro])

  if (!obraAtiva) return <div className="pg-head"><div className="pg-title">Nenhuma obra selecionada</div></div>

  const status = STATUS_LABEL[obraAtiva.status || 'em_andamento']

  // Estilo compartilhado dos 4 cards de topo. marginTop: 0 sobrescreve a regra
  // global `.card+.card{margin-top:14px}`, que só deveria valer para cards
  // empilhados verticalmente, e que aqui empurrava os cards 2,3,4 para baixo
  // dentro do grid, desalinhando-os em relação ao 1º card.
  const cardTopoStyle = { padding: '16px', height: '100%', boxSizing: 'border-box', marginTop: 0 }

  return (
    <div>
      <div className="pg-head">
        <div>
          <div className={`pg-title ${styles.titulo}`}>{obraAtiva.nome.toUpperCase()}</div>
          <div className={styles.orcamento}>
            <span style={{ color: status.cor, fontWeight: 700 }}>● {status.label.toUpperCase()}</span>
          </div>
        </div>
        <div className={styles.headerAcoes}>
          <button className="btn btn-primary" onClick={() => onNav('medicao')}>Iniciar Medição →</button>
        </div>
      </div>

      {/* Cards de topo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px', alignItems: 'stretch' }}>
        <div className="card" style={cardTopoStyle}>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>ORÇAMENTO BASE</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{fmt(rootValue)}</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Valor total do orçamento</div>
        </div>
        <div className="card" style={cardTopoStyle}>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>PRAZO TOTAL</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{obraAtiva.prazo_meses ? `${obraAtiva.prazo_meses} meses` : '—'}</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{fmtMes(obraAtiva.inicio)} a {fmtMes(obraAtiva.fim)}</div>
        </div>
        <div className="card" style={cardTopoStyle}>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>PAVIMENTOS</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{pavimentosCadastro.length} pav.</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Estrutura + Acabamentos</div>
        </div>
        <div className="card" style={cardTopoStyle}>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>STATUS GERAL</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: status.cor }}>{status.label}</div>
          <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Iniciado em {fmtMes(obraAtiva.inicio)}</div>
        </div>
      </div>

      {pavimentosCadastro.length === 0 && (
        <div style={{ background: '#fff8e6', border: '1px solid #f0d98c', color: '#8a6d00', padding: '10px 14px', borderRadius: '8px', fontSize: '12px', marginBottom: '20px' }}>
          ⚠️ Esta obra ainda não tem pavimentos cadastrados. Cadastre em <strong>Obras → Editar → Pavimentos</strong> antes de criar composições de medição.
        </div>
      )}

      {/* Conteúdo principal: EAP + Resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px', alignItems: 'start' }}>
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '4px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>ESTRUTURA ORÇAMENTÁRIA (EAP)</div>
            <button className="btn btn-ghost btn-sm" onClick={() => abrirModalItem(null)} style={{ whiteSpace: 'nowrap' }}>
              + Nova categoria
            </button>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--muted)', marginBottom: '12px' }}>
            Clique em ☆ para marcar um item como medível e definir sua composição por pavimento
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ textAlign: 'left', fontSize: '11px', color: 'var(--muted)', borderBottom: '1px solid var(--border, #eee)' }}>
                <th style={{ padding: '8px' }}>ITEM</th>
                <th style={{ padding: '8px' }}>DESCRIÇÃO</th>
                <th style={{ padding: '8px' }}>VALOR ORÇADO</th>
                <th style={{ padding: '8px' }}>% DO TOTAL</th>
                <th style={{ padding: '8px' }}></th>
              </tr>
            </thead>
            <tbody>
              {renderTree('root', 0, '')}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>RESUMO DA OBRA</div>
            {[
              ['Orçamento base', fmt(rootValue)],
              ['Valor contratado', fmt(obraAtiva.orcamento)],
              ['Valor medido', fmt(0)],
              ['Saldo a medir', fmt(obraAtiva.orcamento)],
            ].map(([label, valor]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '6px 0', borderBottom: '1px solid var(--border, #f0f0f0)' }}>
                <span style={{ color: 'var(--muted)' }}>{label}</span><span style={{ fontWeight: 600 }}>{valor}</span>
              </div>
            ))}
            <div style={{ height: '12px' }} />
            {[
              ['Início da obra', fmtMes(obraAtiva.inicio)],
              ['Previsão de término', fmtMes(obraAtiva.fim)],
              ['Prazo total', obraAtiva.prazo_meses ? `${obraAtiva.prazo_meses} meses` : '—'],
              ['Pavimentos', `${pavimentosCadastro.length} pavimentos`],
            ].map(([label, valor]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '6px 0' }}>
                <span style={{ color: 'var(--muted)' }}>{label}</span><span style={{ fontWeight: 600 }}>{valor}</span>
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '12px' }}>PAVIMENTOS</div>
            {Object.entries(TIPOS_PAV).map(([key, label]) => (
              contagemTipos[key] ? (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '6px 0', borderBottom: '1px solid var(--border, #f0f0f0)' }}>
                  <span style={{ color: 'var(--muted)' }}>{label}</span><span style={{ fontWeight: 600 }}>{contagemTipos[key]} pav.</span>
                </div>
              ) : null
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '8px 0 0', fontWeight: 700 }}>
              <span>Total</span><span>{pavimentosCadastro.length} pavimentos</span>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de item EAP */}
      {modalItemAberto && (
        <div className="modal-bg" onClick={() => setModalItemAberto(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '380px' }}>
            <h3 style={{ marginBottom: '12px' }}>{formItem.editingId ? 'Editar item' : (formItem.parentId === null ? 'Nova categoria' : 'Novo item')}</h3>
            <div className="fg">
              <label>Nome *</label>
              {formItem.parentId === null ? (
                <select
                  value={formItem.nome}
                  onChange={e => setFormItem({ ...formItem, nome: e.target.value })}
                >
                  <option value="">Selecione a categoria...</option>
                  {CATEGORIAS_NIVEL1
                    .filter(cat => !categoriasUsadas.includes(cat) || cat === formItem.nome)
                    .map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  {formItem.nome && !CATEGORIAS_NIVEL1.includes(formItem.nome) && (
                    <option value={formItem.nome}>{formItem.nome} (atual)</option>
                  )}
                </select>
              ) : (
                <input
                  value={formItem.nome}
                  onChange={e => setFormItem({ ...formItem, nome: e.target.value })}
                  placeholder="Ex: Alvenaria"
                />
              )}
            </div>
            <div className="fg">
              <label>Valor (usado apenas se este item não tiver subitens nem composição de medição)</label>
              <input value={formItem.valor} onChange={e => setFormItem({ ...formItem, valor: fmtInput(e.target.value) })} placeholder="R$ 0,00" />
            </div>
            <div className="modal-foot">
              <button className="btn btn-ghost" onClick={() => setModalItemAberto(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={salvarItem}>Salvar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de composição de medição */}
      {modalComposicaoAberto && (
        <div className="modal-bg" onClick={fecharModalComposicao}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px', width: '92%' }}>
            <h3 style={{ marginBottom: '4px' }}>Composição de medição</h3>
            <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
              Item: <strong>{itemComposicao?.nome}</strong>
            </div>

            {pavimentosCadastro.length === 0 && (
              <div style={{ background: '#fff8e6', border: '1px solid #f0d98c', color: '#8a6d00', padding: '10px', borderRadius: '8px', fontSize: '12px', marginBottom: '12px' }}>
                Nenhum pavimento cadastrado nesta obra. Cadastre pavimentos primeiro em Obras → Editar.
              </div>
            )}

            {composicaoLinhas.map((linha, i) => {
              const total = calcLinhaTotal(linha)
              const disponiveis = pavimentosCadastro.filter(p => !pavimentosUsadosComposicao.includes(p.id) || p.id === linha.pavimento_id)
              return (
                <div key={i} style={{ border: '1px solid var(--border, #eee)', borderRadius: '8px', padding: '10px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                    <select
                      value={linha.pavimento_id}
                      onChange={e => updateLinhaComposicao(i, 'pavimento_id', e.target.value)}
                      style={{ flex: 1 }}
                    >
                      <option value="">Selecione o pavimento...</option>
                      {disponiveis.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </select>
                    {composicaoLinhas.length > 1 && (
                      <button onClick={() => removeLinhaComposicao(i)}
                        style={{ border: 'none', background: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '18px' }}>×</button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--muted)' }}>Material</label>
                      <input type="number" step="0.01" placeholder="R$ 0,00" value={linha.val_material}
                        onChange={e => updateLinhaComposicao(i, 'val_material', e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--muted)' }}>Mão de Obra</label>
                      <input type="number" step="0.01" placeholder="R$ 0,00" value={linha.val_mao_obra}
                        onChange={e => updateLinhaComposicao(i, 'val_mao_obra', e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: 'var(--muted)' }}>Serviço</label>
                      <input type="number" step="0.01" placeholder="R$ 0,00" value={linha.val_servico}
                        onChange={e => updateLinhaComposicao(i, 'val_servico', e.target.value)} />
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', marginTop: '6px' }}>
                    Total: <strong>{fmt(total)}</strong>
                  </div>
                </div>
              )
            })}

            <button className="btn btn-ghost btn-sm" onClick={addLinhaComposicao} style={{ marginBottom: '16px' }}>
              + Adicionar pavimento
            </button>

            <div className="modal-foot">
              <button className="btn btn-ghost" onClick={fecharModalComposicao}>Cancelar</button>
              <button className="btn btn-primary" onClick={salvarComposicao}>Salvar composição</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}