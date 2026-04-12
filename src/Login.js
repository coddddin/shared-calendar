import React, { useState } from 'react';
import { auth } from './firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  setPersistence, 
  browserSessionPersistence 
} from 'firebase/auth';

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isRegister, setIsRegister] = useState(false);

  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      // 1. 브라우저 세션 지속성 설정 (기본 보안)
      await setPersistence(auth, browserSessionPersistence);

      if (isRegister) {
        // 회원가입
        await createUserWithEmailAndPassword(auth, email, password);
        alert("회원가입 성공! 다시 로그인해주세요.");
        await signOut(auth);
        setEmail("");
        setPassword("");
        setIsRegister(false);
      } else {
        // [중요] 로그인 시도 직전에 세션 플래그를 먼저 심음 (App.js 튕김 방지)
        sessionStorage.setItem('is_active', 'true');
        
        // 로그인 실행
        await signInWithEmailAndPassword(auth, email, password);
        alert("로그인 성공!");
      }
    } catch (err) {
      // 로그인 실패 시에는 플래그 다시 삭제
      sessionStorage.removeItem('is_active');
      console.error(err);
      alert("오류: " + err.message);
    }
  };

  return (
    <div style={loginPage}>
      <style>{`
        * { box-sizing: border-box; font-family: 'Inter', sans-serif; }
        body { margin: 0; background: #f0f2f5; overflow: hidden; }
        input:focus { border-color: #1a73e8 !important; outline: none; box-shadow: 0 0 0 4px rgba(26,115,232,0.1); }
      `}</style>
      
      <div style={loginCard}>
        <div style={logoArea}>
          <div style={logoIcon}>📅</div>
          <h1 style={logoTitle}>Smart Scheduler</h1>
          <p style={logoSub}>
            {isRegister ? "새로운 계정을 생성하세요" : "계정에 로그인하여 일정을 관리하세요"}
          </p>
        </div>
        
        <form onSubmit={handleAuth} style={formStyle}>
          <div style={inputGroup}>
            <label style={labelStyle}>이메일 주소</label>
            <input type="email" style={inputStyle} placeholder="example@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div style={inputGroup}>
            <label style={labelStyle}>비밀번호</label>
            <input type="password" style={inputStyle} placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button type="submit" style={submitBtn}>{isRegister ? "회원가입 완료" : "로그인"}</button>
        </form>

        <div style={divider}>또는</div>

        <button onClick={() => { setIsRegister(!isRegister); setEmail(""); setPassword(""); }} style={toggleBtn}>
          {isRegister ? "이미 계정이 있으신가요? 로그인" : "신규 사용자이신가요? 회원가입"}
        </button>
      </div>
    </div>
  );
};

// --- 스타일 (전체 동일) ---
const loginPage = { height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' };
const loginCard = { width: '100%', maxWidth: '420px', padding: '40px', background: '#fff', borderRadius: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', textAlign: 'center' };
const logoArea = { marginBottom: '32px' };
const logoIcon = { fontSize: '3.5rem', marginBottom: '10px' };
const logoTitle = { fontSize: '2rem', fontWeight: '800', color: '#1a1a1a', margin: '0' };
const logoSub = { color: '#666', marginTop: '8px', fontSize: '1rem', lineHeight: '1.4' };
const formStyle = { display: 'flex', flexDirection: 'column', gap: '20px' };
const inputGroup = { textAlign: 'left' };
const labelStyle = { display: 'block', fontSize: '0.9rem', fontWeight: '600', color: '#444', marginBottom: '8px' };
const inputStyle = { width: '100%', padding: '14px', borderRadius: '12px', border: '1px solid #ddd', fontSize: '1rem', transition: '0.2s' };
const submitBtn = { padding: '16px', borderRadius: '12px', border: 'none', background: '#1a73e8', color: '#fff', fontWeight: 'bold', fontSize: '1rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(26,115,232,0.3)', transition: '0.2s' };
const divider = { margin: '24px 0', color: '#999', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center' };
const toggleBtn = { background: 'none', border: 'none', color: '#1a73e8', cursor: 'pointer', fontSize: '0.95rem', fontWeight: '600' };

export default Login;