import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { Heart, Stars, RefreshCw, AlertTriangle, Cloud, LogIn, LogOut, History, User, QrCode, Clipboard } from 'lucide-react';
import { auth, googleProvider, db, functions } from './firebase';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, addDoc, serverTimestamp, query, where, orderBy, getDocs, limit, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";
const client = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null;

function App() {
  const [user, setUser] = useState(null);
  const [step, setStep] = useState('auth'); // auth, start, loading, result
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [pixData, setPixData] = useState(null); // { qrCodeUrl, copyPasteCode, paymentIntentId }
  const [isPaying, setIsPaying] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUser(user);
        setStep('start');
        // Register/Update User Data
        try {
          // Usamos o doc() com ID customizado (email)
          const userRef = doc(db, 'users', user.email);
          await setDoc(userRef, {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: user.photoURL,
            lastLogin: serverTimestamp(),
            // Guardamos metadados adicionais do provider
            providerData: user.providerData
          }, { merge: true });
          console.log("Usuário sincronizado no Firestore.");
        } catch (err) {
          console.error("Erro ao sincronizar usuário:", err);
        }
      } else {
        setUser(null);
        setStep('auth');
      }
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError("Falha no login: " + err.message);
    }
  };

  const handleLogout = () => signOut(auth);

  const fetchHistory = async () => {
    if (!user) return;
    try {
      // Busca na subcoleção: /users/{email}/messages
      const q = query(
        collection(db, 'users', user.email, 'messages'),
        limit(10)
      );
      const querySnapshot = await getDocs(q);
      const docs = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        displayDate: doc.data().timestamp?.toDate().toLocaleString('pt-BR') || new Date().toLocaleString('pt-BR')
      }));

      docs.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

      setHistory(docs);
      setShowHistory(true);
    } catch (err) {
      console.error("Erro ao buscar histórico:", err);
      setError("Erro ao carregar histórico: " + err.message);
    }
  };

  const fetchMessage = async (userName) => {
    if (!client) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      return `${userName || 'Humano'}, faltou a chave. Até nisso você falha.`;
    }

    try {
      const prompt = `Persona: Você é um Oráculo de inteligência suprema que atingiu um nível de tédio e cinismo absoluto. 
Usuário: ${userName || 'ser insignificante'}
Contexto: O usuário espera uma mensagem carinhosa e fofinha por causa da interface rosa e dócil - entregue o contrário!. 
Sua Missão: Use o nome "${userName}" de forma pejorativa, desdenhosa ou como se estivesse falando com um ser inferior. Quebre essa expectativa com frieza cirúrgica através de uma falsa promessa.
Estilo:
- Mensagem curta que começa positiva mas inesperadamente se torna negativa.
- Use no máximo 25 palavras.
- Tom ácido, desdenhoso, cínico e minimalista.
- Inclua obrigatoriamente o nome "${userName}" na frase de forma condescendente ou pejorativa.
- Português impecável e sofisticado, mas cruel.
- Respostas que pareçam uma constatação óbvia da insignificância do usuário.
- Sem emojis, sem exclamações, sem amizade.
Exemplo: "${userName}, o universo tem um lugar especial para você, logo ali no lixo da história."`;

      const response = await client.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          thinkingConfig: {
            thinkingBudget: 0
          }
        }
      });

      return response.text;
    } catch (err) {
      console.error(err);
      throw new Error("Erro. Provavelmente culpa sua.");
    }
  };

  const handleStart = () => {
    setStep('payment');
    setError(null);
  };

  const handleGeneratePix = async () => {
    setIsPaying(true);
    setError(null);
    try {
      const createPixPayment = httpsCallable(functions, 'createPixPayment');
      const response = await createPixPayment();

      const { qrCodeUrl, copyPasteCode, paymentIntentId } = response.data;

      setPixData({ qrCodeUrl, copyPasteCode, paymentIntentId });

      console.log("PIX gerado com sucesso:", paymentIntentId);
    } catch (err) {
      console.error("Erro ao gerar PIX:", err);
      setError("Erro ao gerar PIX: " + err.message);
    } finally {
      setIsPaying(false);
    }
  };

  // Listener para confirmação de pagamento via Firestore (atualizado pelo Webhook)
  useEffect(() => {
    if (!pixData || !user) return;

    const unsub = onSnapshot(doc(db, 'users', user.email, 'payments', pixData.paymentIntentId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.status === 'succeeded') {
          handlePaymentSuccess();
        }
      }
    });

    return () => unsub();
  }, [pixData, user]);

  const handlePaymentSuccess = async () => {
    setStep('loading');
    setPixData(null);

    try {
      const firstName = user?.displayName?.split(' ')[0] || "Usuário";
      const msg = await fetchMessage(firstName);
      setMessage(msg);
      setStep('result');

      if (user) {
        const userMsgRef = collection(db, 'users', user.email, 'messages');
        await addDoc(userMsgRef, {
          text: msg,
          timestamp: serverTimestamp()
        });
      }
    } catch (err) {
      setError(err.message);
      setStep('result');
      setMessage("Algo deu errado. Provavelmente culpa sua.");
    }
  };

  const reset = () => {
    setStep('start');
    setMessage('');
    setError(null);
  };

  return (
    <>
      {user && (
        <nav className="navbar fade-in">
          <div className="nav-container">
            <div className="user-info">
              <img src={user.photoURL} alt={user.displayName} className="user-avatar" />
              <span>{user.displayName}</span>
            </div>
            <div className="nav-actions">
              <button onClick={fetchHistory} className="icon-button" title="Histórico">
                <History size={20} />
              </button>
              <button onClick={handleLogout} className="icon-button" title="Sair">
                <LogOut size={20} />
              </button>
            </div>
          </div>
        </nav>
      )}

      <div className="app-container">
        <div className="classic-card">
          {error && <p className="error-text">❌ {error}</p>}

          {showHistory ? (
            <div className="fade-in history-container">
              <h2>Histórico do Oráculo</h2>
              <div className="history-list">
                {history.length === 0 ? (
                  <p>Parece que o Oráculo ainda não gastou o tempo dele com você.</p>
                ) : (
                  history.map((item) => (
                    <div key={item.id} className="history-item">
                      <p className="history-text">{item.text}</p>
                      <span className="history-date">
                        {item.displayDate}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <button className="mystery-button back-button" onClick={() => setShowHistory(false)}>
                Voltar
              </button>
            </div>
          ) : (
            <>
              {step === 'auth' && (
                <div className="fade-in">
                  <span className="ornament">✨</span>
                  <h1>Bem-vindo</h1>
                  <p>Para descobrir o que o Oráculo reservou para você, primeiro identifique-se.</p>
                  <button className="mystery-button" onClick={handleLogin}>
                    <LogIn size={18} style={{ marginRight: '8px' }} />
                    Entrar com Google
                  </button>
                </div>
              )}

              {step === 'start' && (
                <div className="fade-in">
                  <span className="ornament">❤ ✨ ❤</span>
                  <h1>Mensagem Encantada</h1>
                  <p>
                    O universo guardou algo especial para iluminar o seu dia.
                    Pronto para receber esse carinho?
                  </p>
                  <button className="mystery-button" onClick={handleStart}>
                    Abrir meu Presente
                  </button>
                </div>
              )}

              {step === 'payment' && (
                <div className="fade-in payment-step">
                  <h1>Contribuição ao Oráculo</h1>
                  {!pixData ? (
                    <>
                      <p>
                        Para o Oráculo dedicar sua vasta inteligência a você,
                        uma pequena oferenda de <strong>R$ 2,00</strong> é necessária.
                        O pagamento via PIX é instantâneo.
                      </p>
                      <button className="mystery-button" onClick={handleGeneratePix} disabled={isPaying}>
                        {isPaying ? 'Gerando...' : 'Gerar PIX de R$ 2,00'}
                      </button>
                    </>
                  ) : (
                    <div className="pix-container">
                      <p className="pix-instruction">Escaneie o QR Code abaixo ou copie o código:</p>
                      <div className="qr-box">
                        <img src={pixData.qrCodeUrl} alt="QR Code PIX" />
                      </div>
                      <div className="pix-code-box">
                        <input
                          type="text"
                          readOnly
                          value={pixData.copyPasteCode}
                          onClick={(e) => e.target.select()}
                        />
                        <button className="icon-button" onClick={() => {
                          navigator.clipboard.writeText(pixData.copyPasteCode);
                          alert("Código copiado!");
                        }} title="Copiar código">
                          <Clipboard size={18} />
                        </button>
                      </div>
                      <div className="waiting-payment">
                        <div className="dot-pulse"></div>
                        <span>Aguardando confirmação...</span>
                      </div>
                      <button className="mystery-button back-button" style={{ marginTop: '1rem', fontSize: '0.8rem' }} onClick={() => setPixData(null)}>
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {step === 'loading' && (
                <div className="loading-container">
                  <div className="scanning-line"></div>
                  <Cloud className="ornament" size={32} />
                  <h2 className="loading-subtext">Preparando sua dose de doçura...</h2>
                  <p>Espalhando pozinho de estrela para você.</p>
                </div>
              )}

              {step === 'result' && (
                <div className="fade-in">
                  <span className="ornament">☠</span>
                  <h1>O Veredito</h1>
                  <div className="result-message">
                    {message.split(' ').map((word, index) => (
                      <span
                        key={index}
                        className="word-reveal"
                        style={{ animationDelay: `${index * 0.08}s` }}
                      >
                        {word}&nbsp;
                      </span>
                    ))}
                  </div>
                  <button className="mystery-button back-button" onClick={reset}>
                    <RefreshCw size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
                    Tentar a sorte novamente
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default App;
