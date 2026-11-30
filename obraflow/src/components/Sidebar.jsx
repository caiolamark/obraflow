import logoImg from '../assets/logo.png'
import { Hammer, CalendarRange, LayoutDashboard, Settings } from 'lucide-react'

const ICON = { size: 20, color: '#39b54a' }

export function Sidebar({ activePage, onNav }) {
  // `paginas` = ids de página (do seu App.jsx) que mantêm o item destacado.
  // AJUSTE esses ids conforme o seu App.jsx. Só 'obras', 'medicao' e 'historico'
  // eu tenho certeza que existem (aparecem nos onNav dos seus arquivos).
  const items = [
    {
      id: 'obras',
      label: 'Obras',
      icon: <Hammer {...ICON} />,
      paginas: ['obras', 'detalhe', 'medicao', 'historico', 'comparativo', 'resumo'],
    },
    {
      id: 'planejamento',
      label: 'Planejamento',
      icon: <CalendarRange {...ICON} />,
      paginas: ['planejamento'],
    },
    {
      id: 'dashboard',
      label: 'Dashboard Geral',
      icon: <LayoutDashboard {...ICON} />,
      paginas: ['dashboard'],
    },
    {
      id: 'configuracoes',
      label: 'Configurações',
      icon: <Settings {...ICON} />,
      paginas: ['configuracoes'],
    },
  ]

  return (
    <div className="sidebar">
      <div
        style={{
          padding: '24px 20px 20px',
          borderBottom: '1px solid #2e2b26',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <img src={logoImg} alt="EvO" style={{ width: '150px', height: 'auto', display: 'block' }} />
      </div>

      <nav className="nav">
        {items.map(item => (
          <div
            key={item.id}
            className={`nav-item ${item.paginas.includes(activePage) ? 'active' : ''}`}
            onClick={() => onNav(item.id)}
          >
            <span className="ico" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {item.icon}
            </span>
            {item.label}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">EvO</div>
    </div>
  )
}