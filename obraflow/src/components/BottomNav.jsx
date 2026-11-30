import { useApp } from '../context/AppContext'

const ITENS = [
  { id: 'obras',       label: 'Obras',     icon: '🏗' },
  { id: 'detalhe',     label: 'EAP',       icon: '📋' },
  { id: 'medicao',     label: 'Medir',     icon: '📐', destaque: true },
  { id: 'historico',   label: 'Histórico', icon: '📅' },
  { id: 'comparativo', label: 'Comparar',  icon: '📊' },
]

export function BottomNav({ currentNav, onNav }) {
  return (
    <nav className="bottom-nav">
      {ITENS.map(item => (
        <button
          key={item.id}
          type="button"
          onClick={() => onNav(item.id)}
          className={`bnav-item ${currentNav === item.id ? 'active' : ''} ${item.destaque ? 'destaque' : ''}`}
          aria-label={item.label}
        >
          <span className="bnav-icon">{item.icon}</span>
          <span className="bnav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  )
}