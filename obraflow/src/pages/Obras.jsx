import { useState, useEffect, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import styles from './Obras.module.css'

const OBRA_VAZIA = { nome: '', orcamento: '', inicio: '', fim: '', prazo_meses: '', pavimentos: '' }

function fmt(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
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

export function Obras({ onNav }) {
  const { obras, setObras, setObraAtiva } = useApp()
  const [modalAberto, setModalAberto] = useState(false)
  const [obraEditando, setObraEditando] = useState(null)
  const [form, setForm] = useState(OBRA_VAZIA)
  const [logos, setLogos] = useState({})
  const [medicoes, setMedicoes] = useState({})
  const [uploadando, setUploadando] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => { carregarObras() }, [])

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

  function abrirModalNova() {
    setObraEditando(null)
    setForm(OBRA_VAZIA)
    setModalAberto(true)
  }

  function abrirModalEditar(obra, e) {
    e.stopPropagation()
    setObraEditando(obra)
    setForm({
      nome:        obra.nome        || '',
      orcamento:   obra.orcamento   || '',
      inicio:      obra.inicio      || '',
      fim:         obra.fim         || '',
      prazo_meses: obra.prazo_meses || '',
      pavimentos:  obra.pavimentos  || '',
    })
    setModalAberto(true)
  }

  async function salvar() {
    if (!form.nome) return
    const payload = {
      nome:        form.nome,
      orcamento:   form.orcamento,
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
                onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
              >
                {/* Topo */}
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

                  <button className={`btn btn-ghost btn-sm ${styles.btnEditar}`}
                    onClick={e => abrirModalEditar(obra, e)}>
                    ✏️ Editar
                  </button>
                </div>

                {/* Corpo */}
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

      {/* Modal */}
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
              <input type="number" value={form.orcamento} onChange={e => setFormField('orcamento', e.target.value)} placeholder="0,00" />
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