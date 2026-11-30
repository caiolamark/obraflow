import { useState } from 'react'
import { supabase } from '../lib/supabase'
import logoImg from '../assets/logo.png'

export function RedefinirSenha({ onConcluido }) {
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [loading, setLoading] = useState(false)

  async function salvarNovaSenha() {
    setErro(''); setSucesso('')
    if (!senha || !confirmarSenha) { setErro('Preencha os dois campos.'); return }
    if (senha.length < 6) { setErro('A senha deve ter pelo menos 6 caracteres.'); return }
    if (senha !== confirmarSenha) { setErro('As senhas não coincidem.'); return }

    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: senha })
    setLoading(false)

    if (error) {
      setErro('Não foi possível redefinir a senha. Tente novamente.')
    } else {
      setSucesso('Senha redefinida com sucesso!')
      setTimeout(() => {
        onConcluido?.()
      }, 1500)
    }
  }

  return (
    <div id="login-screen">
      <div className="login-box">
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          marginBottom: '20px'
        }}>
          <img
            src={logoImg}
            alt="ObraFlow"
            style={{ width: '180px', height: 'auto', display: 'block' }}
          />
        </div>

        <h3 style={{ textAlign: 'center', marginBottom: '16px' }}>
          Redefinir senha
        </h3>

        <div className="fg">
          <label>Nova senha</label>
          <input
            type="password"
            value={senha}
            onChange={e => setSenha(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <div className="fg">
          <label>Confirmar nova senha</label>
          <input
            type="password"
            value={confirmarSenha}
            onChange={e => setConfirmarSenha(e.target.value)}
            placeholder="••••••••"
            onKeyDown={e => e.key === 'Enter' && salvarNovaSenha()}
          />
        </div>

        {erro && <div className="login-err">{erro}</div>}
        {sucesso && <div className="login-err" style={{ color: 'var(--accent2)' }}>{sucesso}</div>}

        <button
          className="btn btn-primary"
          style={{ width: '100%', justifyContent: 'center' }}
          onClick={salvarNovaSenha}
          disabled={loading}
        >
          {loading ? 'Aguarde...' : 'Salvar nova senha'}
        </button>
      </div>
    </div>
  )
}