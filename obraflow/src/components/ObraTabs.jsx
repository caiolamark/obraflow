import { useApp } from '../context/AppContext'
import { FileText, ClipboardList, CalendarDays, BarChart3, TrendingUp } from 'lucide-react'

// Planejamento e Indicadores saíram daqui: agora ficam no módulo
// "Planejamento", acessado pelo menu lateral.
const ABAS = [
  { id: 'detalhe',      label: 'Dados da Obra',  icon: FileText },
  { id: 'medicao',      label: 'Nova Medição',   icon: ClipboardList },
  { id: 'historico',    label: 'Histórico',      icon: CalendarDays },
  { id: 'comparativo',  label: 'Comparativo',    icon: BarChart3 },
  { id: 'resumo',       label: 'Resumo de Obra', icon: TrendingUp },
]

export function ObraTabs({ page, onNav }) {
  const { obraAtiva } = useApp()
  if (!obraAtiva) return null

  return (
    <div style={{ marginBottom: '24px' }}>
      <div style={{ fontSize: '12px', color: 'var(--muted, #888)', marginBottom: '8px' }}>
        <span style={{ cursor: 'pointer' }} onClick={() => onNav('obras')}>Obras</span>
        {' › '}{obraAtiva.nome.toUpperCase()}
      </div>

      <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--border, #e5e0d8)', flexWrap: 'wrap' }}>
        {ABAS.map(aba => {
          const Icon = aba.icon
          const ativo = page === aba.id
          return (
            <button
              key={aba.id}
              onClick={() => onNav(aba.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '10px 16px',
                background: 'none', border: 'none',
                borderBottom: ativo ? '2px solid var(--accent, #39b54a)' : '2px solid transparent',
                color: ativo ? 'var(--accent, #39b54a)' : 'var(--muted, #888)',
                fontWeight: ativo ? 600 : 400,
                fontSize: '13px',
                cursor: 'pointer',
                transition: 'color .15s, border-color .15s',
              }}
            >
              <Icon size={15} />
              {aba.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}