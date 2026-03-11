import React, { useState, useEffect } from 'react';
import { Utilizador, Fornecedor, Fatura, NotaCredito, LicencaStatus } from '../../types';
import FaturasTab from './tabs/FaturasTab';
import FornecedoresTab from './tabs/FornecedoresTab';
import NotasCreditoTab from './tabs/NotasCreditoTab';
import RelatoriosTab from './tabs/RelatoriosTab';
import ConfiguracoesTab from './tabs/ConfiguracoesTab';
import CertificadosTab from './tabs/CertificadosTab';
import FuncionariosTab from './tabs/FuncionariosTab';
import PagamentosTab from './tabs/PagamentosTab';
import BancoHorasTab from './tabs/BancoHorasTab';
import DashboardFinanceiroTab from './tabs/DashboardFinanceiroTab';

interface DashboardProps {
  utilizador: Utilizador;
  onLogout: () => void;
}

type TabType = 'dashboard' | 'faturas' | 'fornecedores' | 'notas-credito' | 'relatorios' | 'certificados' | 'funcionarios' | 'configuracoes' | 'pagamentos' | 'banco-horas';

const API_BASE = 'http://localhost:3001/api';

export default function Dashboard({ utilizador, onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [dbStatus, setDbStatus] = useState<'connected' | 'disconnected'>('disconnected');
  const [faturasAVencer, setFaturasAVencer] = useState<Fatura[]>([]);
  const [backupStatus, setBackupStatus] = useState<any>(null);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [licencaStatus, setLicencaStatus] = useState<LicencaStatus | null>(null);
  const [modulosPermitidos, setModulosPermitidos] = useState<string[]>([]);

  // Verificar status da base de dados, backup e licenca
  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  // Verificar faturas a vencer
  useEffect(() => {
    checkFaturas();
  }, []);

  // Ajustar tab ativa quando a licenca muda
  useEffect(() => {
    if (licencaStatus && !utilizador.is_admin) {
      // Se a tab atual nao e permitida, mudar para faturas
      if (!isTabPermitida(activeTab)) {
        setActiveTab('dashboard');
      }
    }
  }, [licencaStatus, activeTab]);
  
  // Definir separador inicial baseado na licenca (apenas na primeira vez)
  const [tabInicialDefinida, setTabInicialDefinida] = useState(false);
  
  useEffect(() => {
    if (!licencaStatus || tabInicialDefinida) return;

    // Admin abre sempre dashboard
    if (utilizador.is_admin) {
      setActiveTab('dashboard');
      setTabInicialDefinida(true);
      return;
    }

    // Licencas intermedio e PRO comecam no dashboard
    if (licencaStatus.tipo === 'intermedio' || licencaStatus.tipo === 'pro') {
      setActiveTab('dashboard');
    } else {
      // Teste e basico comecam em faturas
      setActiveTab('faturas');
    }
    setTabInicialDefinida(true);
  }, [licencaStatus, tabInicialDefinida, utilizador.is_admin]);

  const checkStatus = async () => {
    try {
      const response = await fetch(`${API_BASE}/health`);
      const data = await response.json();
      setDbStatus(data.database === 'connected' ? 'connected' : 'disconnected');
      setBackupStatus(data.backup);
      
      // Atualizar status da licenca
      if (data.licenca) {
        setLicencaStatus(data.licenca);
        setModulosPermitidos(data.licenca.modulos || []);
      }
      
      // Verificar se backup e necessario
      if (data.backup && data.backup.backupPendente) {
        setShowBackupModal(true);
      }
    } catch {
      setDbStatus('disconnected');
    }
  };

  const checkFaturas = async () => {
    try {
      const response = await fetch(`${API_BASE}/faturas?estado=pendentes`);
      const data = await response.json();
      
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      
      const aVencer = data.filter((f: Fatura) => {
        if (!f.data_vencimento) return false;
        const vencimento = new Date(f.data_vencimento);
        const diff = Math.ceil((vencimento.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
        return diff <= 5 && diff >= 0;
      });
      
      setFaturasAVencer(aVencer);
    } catch (err) {
      console.error('Erro ao verificar faturas:', err);
    }
  };

  const realizarBackup = async () => {
    try {
      const response = await fetch(`${API_BASE}/backup/realizar`, {
        method: 'POST',
      });
      const data = await response.json();
      
      if (data.sucesso) {
        alert('✅ Backup realizado com sucesso!\nFicheiro: ' + data.ficheiro);
        setShowBackupModal(false);
        checkStatus();
      } else {
        alert('❌ Erro ao realizar backup: ' + data.erro);
      }
    } catch (err) {
      alert('❌ Erro ao realizar backup');
    }
  };

  // Verificar se modulo e permitido pela licenca
  const moduloPermitido = (modulo: string): boolean => {
    if (utilizador.is_admin) return true;
    if (!licencaStatus || !licencaStatus.valida) return false;
    return modulosPermitidos.includes(modulo);
  };

  // Verificar se tem acesso ao dashboard financeiro
  const temAcessoDashboard = (): boolean => {
    if (utilizador.is_admin) return true;
    if (!licencaStatus || !licencaStatus.valida) return false;
    // Licencas teste e basico NAO tem acesso ao dashboard
    if (licencaStatus.tipo === 'teste' || licencaStatus.tipo === 'basico') return false;
    return true;
  };

  // Verificar se uma tab especifica e permitida
  const isTabPermitida = (tab: TabType): boolean => {
    // Admin ve tudo
    if (utilizador.is_admin) return true;

    switch (tab) {
      case 'dashboard':
        return temAcessoDashboard();
      case 'faturas':
        return moduloPermitido('faturas');
      case 'pagamentos':
        return moduloPermitido('pagamentos');
      case 'fornecedores':
        return moduloPermitido('fornecedores');
      case 'notas-credito':
        return moduloPermitido('notas-credito');
      case 'relatorios':
        return moduloPermitido('relatorios');
      case 'banco-horas':
        return moduloPermitido('banco-horas');
      case 'funcionarios':
      case 'certificados':
      case 'configuracoes':
        // Apenas admin
        return false;
      default:
        return false;
    }
  };

  // Renderizar tab
  const renderTab = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardFinanceiroTab />;
      case 'faturas':
        return <FaturasTab utilizador={utilizador} licencaStatus={licencaStatus} />;
      case 'fornecedores':
        return <FornecedoresTab />;
      case 'notas-credito':
        return <NotasCreditoTab utilizador={utilizador} />;
      case 'relatorios':
        return <RelatoriosTab />;
      case 'certificados':
        return <CertificadosTab />;
      case 'funcionarios':
        return <FuncionariosTab utilizador={utilizador} />;
      case 'configuracoes':
        return <ConfiguracoesTab utilizador={utilizador} />;
      case 'pagamentos':
        return <PagamentosTab utilizador={utilizador} />;
      case 'banco-horas':
        return <BancoHorasTab />;
      default:
        return <FaturasTab utilizador={utilizador} licencaStatus={licencaStatus} />;
    }
  };

  // Calcular dias desde o ultimo backup
  const diasDesdeBackup = () => {
    if (!backupStatus?.ultimoBackup) return null;
    const ultimo = new Date(backupStatus.ultimoBackup);
    const agora = new Date();
    return Math.floor((agora.getTime() - ultimo.getTime()) / (1000 * 60 * 60 * 24));
  };

  // Obter cor e texto do indicador de licenca
  const getLicencaIndicator = () => {
    if (!licencaStatus || !licencaStatus.temLicenca) {
      return { cor: '#e74c3c', texto: '🔴 Sem Licenca', bg: '#f8d7da' };
    }
    if (!licencaStatus.valida) {
      return { cor: '#e74c3c', texto: '🔴 Licenca Expirada', bg: '#f8d7da' };
    }
    if (licencaStatus.estado === 'prestes_expirar') {
      return { cor: '#f39c12', texto: `🟠 Expira em ${licencaStatus.diasRestantes}d`, bg: '#fff3cd' };
    }
    return { cor: '#27ae60', texto: `🟢 ${licencaStatus.nome}`, bg: '#d4edda' };
  };

  const dias = diasDesdeBackup();
  const backupAtrasado = dias === null || dias >= 3;
  const licencaIndicator = getLicencaIndicator();

  return (
    <div style={styles.container}>
      {/* Header */}
      <header style={styles.header}>
        {/* ==================== LOGO E TEXTO ==================== */}
        <div style={styles.logoSection}>
          <img src="/assets/logo.png" alt="GESTAHORA" style={styles.logoImg} />
          <div style={styles.logoText}>
            <p style={styles.subtitle}>GESTÃO DE BANCO DE HORAS E FATURAS</p>
            <p style={styles.builtBy}>Developed By Maike Lopes</p>
          </div>
        </div>
        {/* ==================== FIM LOGO ==================== */}

        <div style={styles.userSection}>
          <div style={styles.dbStatus}>
            <span style={dbStatus === 'connected' ? styles.statusOk : styles.statusError}>
              {dbStatus === 'connected' ? '🟢' : '🔴'} PostgreSQL
            </span>
          </div>
          
          {/* Indicador de Licenca */}
          <div 
            style={{
              ...styles.licencaIndicator,
              backgroundColor: licencaIndicator.bg,
              color: licencaIndicator.cor,
            }}
            title="Estado da Licenca"
          >
            {licencaIndicator.texto}
          </div>
          
          {/* Indicador de Backup */}
          <div 
            style={backupAtrasado ? styles.backupAlert : styles.backupOk}
            onClick={realizarBackup}
            title="Clique para fazer backup agora"
          >
            {backupAtrasado ? '⚠️ Backup Pendente' : '💾 Backup OK'}
          </div>
          
          <div style={styles.userInfo}>
            <span>👤 {utilizador.nome}</span>
            {utilizador.is_admin && <span style={styles.adminBadge}>👑 ADMIN</span>}
          </div>
          
          <button onClick={onLogout} style={styles.logoutButton}>
            🚪 Sair
          </button>
        </div>
      </header>

      {/* Modal de Backup */}
      {showBackupModal && (
        <div style={styles.backupModalOverlay}>
          <div style={styles.backupModal}>
            <div style={styles.backupModalIcon}>⚠️</div>
            <h2 style={styles.backupModalTitle}>Backup Pendente</h2>
            <p style={styles.backupModalText}>
              O ultimo backup foi realizado ha <strong>{dias} dias</strong>.
            </p>
            <p style={styles.backupModalText}>
              E <strong>OBRIGATORIO</strong> efetuar uma copia de seguranca regularmente 
              para proteger os seus dados.
            </p>
            <div style={styles.backupModalButtons}>
              <button onClick={realizarBackup} style={styles.buttonBackupNow}>
                💾 Fazer Backup Agora
              </button>
              <button 
                onClick={() => setShowBackupModal(false)} 
                style={styles.buttonBackupLater}
              >
                Mais Tarde
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alerta de Faturas a Vencer */}
      {faturasAVencer.length > 0 && (
        <div style={styles.alertBanner}>
          <span style={styles.alertIcon}>⚠️</span>
          <span>
            <strong>{faturasAVencer.length} fatura(s)</strong> a vencer nos proximos 5 dias
          </span>
          <button 
            onClick={() => setActiveTab('faturas')} 
            style={styles.alertButton}
          >
            Ver Faturas
          </button>
        </div>
      )}

      {/* Navigation - APENAS MOSTRA ABAS PERMITIDAS PELA LICENCA */}
      <nav style={styles.nav}>
        {/* Dashboard - apenas Intermedio e PRO */}
        {temAcessoDashboard() && (
          <button
            onClick={() => setActiveTab('dashboard')}
            style={activeTab === 'dashboard' ? styles.navButtonActive : styles.navButton}
          >
            📊 Dashboard
          </button>
        )}
        
        {/* Faturas - todas as licencas */}
        {moduloPermitido('faturas') && (
          <button
            onClick={() => setActiveTab('faturas')}
            style={activeTab === 'faturas' ? styles.navButtonActive : styles.navButton}
          >
            📝 Faturas
          </button>
        )}
        
        {/* Pagamentos - todas as licencas */}
        {moduloPermitido('pagamentos') && (
          <button
            onClick={() => setActiveTab('pagamentos')}
            style={activeTab === 'pagamentos' ? styles.navButtonActive : styles.navButton}
          >
            💳 Pagamentos
          </button>
        )}
        
        {/* Fornecedores - Intermedio e PRO */}
        {moduloPermitido('fornecedores') && (
          <button
            onClick={() => setActiveTab('fornecedores')}
            style={activeTab === 'fornecedores' ? styles.navButtonActive : styles.navButton}
          >
            🏢 Fornecedores
          </button>
        )}
        
        {/* Notas de Credito - Basico, Intermedio e PRO */}
        {moduloPermitido('notas-credito') && (
          <button
            onClick={() => setActiveTab('notas-credito')}
            style={activeTab === 'notas-credito' ? styles.navButtonActive : styles.navButton}
          >
            📝 Notas Credito
          </button>
        )}
        
        {/* Relatorios - PRO apenas */}
        {moduloPermitido('relatorios') && (
          <button
            onClick={() => setActiveTab('relatorios')}
            style={activeTab === 'relatorios' ? styles.navButtonActive : styles.navButton}
          >
            📈 Relatorios
          </button>
        )}
        
        {/* Banco de Horas - PRO apenas */}
        {moduloPermitido('banco-horas') && (
          <button
            onClick={() => setActiveTab('banco-horas')}
            style={activeTab === 'banco-horas' ? styles.navButtonActive : styles.navButton}
          >
            ⏱️ Banco Horas
          </button>
        )}
        
        {/* Funcionarios, Certificados e Configuracoes - APENAS ADMIN */}
        {utilizador.is_admin && (
          <>
            <button
              onClick={() => setActiveTab('funcionarios')}
              style={activeTab === 'funcionarios' ? styles.navButtonActive : styles.navButton}
            >
              👥 Funcionarios
            </button>
            <button
              onClick={() => setActiveTab('certificados')}
              style={activeTab === 'certificados' ? styles.navButtonActive : styles.navButton}
            >
              🔐 Certificados
            </button>
            <button
              onClick={() => setActiveTab('configuracoes')}
              style={activeTab === 'configuracoes' ? styles.navButtonActive : styles.navButton}
            >
              ⚙️ Configuracoes
            </button>
          </>
        )}
      </nav>

      {/* Main Content */}
      <main style={styles.main}>
        {renderTab()}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    background: '#1f2937'
  },
  header: {
    background: '#eef2ff',
    padding: '0 30px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
    height: '105px',
  },
  // ==================== ESTILOS DO LOGO E TEXTO ====================
  logoSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
    height: '100%',
  },
  logoImg: {
    width: '160px',
    height: 'auto',
    display: 'block',
  },
  logoText: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
  },
  subtitle: {
    color: '#4A5568',
    fontSize: '15px',
    fontWeight: 600,
    margin: '0 0 4px 0',
    letterSpacing: '0.5px',
  },
  builtBy: {
    color: '#C9A227',
    fontSize: '15px',
    margin: '0',
    fontStyle: 'italic',
    fontWeight: 500,
  },
  // ==================== FIM ESTILOS LOGO ====================
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '15px',
  },
  dbStatus: {
    fontSize: '13px',
  },
  statusOk: {
    color: '#27ae60',
    fontWeight: 600,
  },
  statusError: {
    color: '#e74c3c',
    fontWeight: 600,
  },
  licencaIndicator: {
    padding: '6px 12px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'help',
  },
  backupAlert: {
    background: '#fff3cd',
    color: '#856404',
    padding: '6px 12px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  backupOk: {
    background: '#d4edda',
    color: '#155724',
    padding: '6px 12px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  userInfo: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    fontSize: '14px',
  },
  adminBadge: {
    fontSize: '11px',
    color: '#C9A227',
    fontWeight: 600,
  },
  logoutButton: {
    background: '#e74c3c',
    color: 'white',
    border: 'none',
    padding: '8px 16px',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: 600,
  },
  alertBanner: {
    background: '#fff3cd',
    color: '#856404',
    padding: '6px 30px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    borderBottom: '1px solid #ffeaa7',
  },
  alertIcon: {
    fontSize: '18px',
  },
  alertButton: {
    background: '#856404',
    color: 'white',
    border: 'none',
    padding: '4px 10px',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '12px',
    marginLeft: 'auto',
  },
  nav: {
    display: 'flex',
    gap: '5px',
    padding: '5px 30px 0 30px',
    background: 'rgba(255,255,255,0.1)',
    flexWrap: 'wrap',
    marginTop: '0',
  },
  navButton: {
    background: 'rgba(255,255,255,0.2)',
    color: 'white',
    border: 'none',
    padding: '10px 20px',
    borderRadius: '8px 8px 0 0',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
    transition: 'all 0.3s',
  },
  navButtonActive: {
    background: 'white',
    color: '#4A5568',
    border: 'none',
    padding: '10px 20px',
    borderRadius: '8px 8px 0 0',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 600,
  },
  main: {
    padding: '15px 30px',
    maxWidth: '1400px',
    margin: '0 auto',
  },
  backupModalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  backupModal: {
    background: 'white',
    padding: '40px',
    borderRadius: '16px',
    textAlign: 'center',
    maxWidth: '400px',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  backupModalIcon: {
    fontSize: '48px',
    marginBottom: '15px',
  },
  backupModalTitle: {
    color: '#333',
    marginBottom: '15px',
  },
  backupModalText: {
    color: '#666',
    marginBottom: '10px',
    lineHeight: 1.5,
  },
  backupModalButtons: {
    display: 'flex',
    gap: '15px',
    justifyContent: 'center',
    marginTop: '25px',
  },
  buttonBackupNow: {
    background: '#27ae60',
    color: 'white',
    border: 'none',
    padding: '12px 24px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 600,
  },
  buttonBackupLater: {
    background: '#95a5a6',
    color: 'white',
    border: 'none',
    padding: '12px 24px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
  },
};
