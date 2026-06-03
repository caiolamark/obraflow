import logoImg from '../assets/logo.png'
import {
  Hammer,
  ClipboardList,
  CalendarDays,
  BarChart3,
  TrendingUp,
  GanttChartSquare
} from 'lucide-react'

export function Sidebar({ activePage, onNav }) {
  const items = [
    {
      id: 'obras',
      icon: <Hammer size={20} color="#39b54a" />,
      label: 'Obras'
    },
    {
      id: 'medicao',
      icon: <ClipboardList size={20} color="#39b54a" />,
      label: 'Nova Medição'
    },
    {
      id: 'historico',
      icon: <CalendarDays size={20} color="#39b54a" />,
      label: 'Histórico'
    },
    {
      id: 'comparativo',
      icon: <BarChart3 size={20} color="#39b54a" />,
      label: 'Comparativo'
    },
    {
      id: 'planejamento',
      icon: <GanttChartSquare size={20} color="#39b54a" />,
      label: 'Planejamento'
    },
    {
      id: 'resumo',
      icon: <TrendingUp size={20} color="#39b54a" />,
      label: 'Resumo de Obra'
    }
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
          gap: '4px'
        }}
      >
        <img
          src={logoImg}
          alt="EvO"
          style={{
            width: '150px',
            height: 'auto',
            display: 'block'
          }}
        />
      </div>

      <nav className="nav">
        {items.map(item => (
          <div
            key={item.id}
            className={`nav-item ${
              activePage === item.id ? 'active' : ''
            }`}
            onClick={() => onNav(item.id)}
          >
            <span
              className="ico"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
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