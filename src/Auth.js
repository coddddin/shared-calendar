import React, { useState } from 'react';
import { auth } from './firebase'; 
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  setPersistence,           // 추가: 인증 지속성 설정 함수
  browserSessionPersistence // 추가: 세션 기반 지속성 옵션
} from 'firebase/auth';

const Auth = ({ setUser }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // 회원가입 함수
  const handleSignUp = async () => {
    if (!email || !password) {
      alert("이메일과 비밀번호를 입력해주세요!");
      return;
    }

    setLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      alert("회원가입 성공완료!");
      
      setEmail("");
      setPassword("");
    } catch (err) {
      console.error(err);
      alert("가입 실패: " + err.message);
    } finally {
      setLoading(false); 
    }
  };

  // 로그인 함수 (창 닫을 시 자동 로그아웃 기능 추가)
  const handleLogin = async () => {
    if (!email || !password) {
      alert("이메일과 비밀번호를 입력해주세요.");
      return;
    }

    setLoading(true);
    try {
      // 🔥 핵심: 창을 닫으면 로그아웃되도록 세션 지속성 설정
      await setPersistence(auth, browserSessionPersistence);
      
      const res = await signInWithEmailAndPassword(auth, email, password);
      alert("로그인 성공!");
      setUser(res.user);
    } catch (err) {
      console.error(err);
      alert("로그인 실패: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={containerStyle}>
      <h2>일정 공유 서비스</h2>
      <div style={formStyle}>
        <input 
          type="email" 
          placeholder="이메일" 
          value={email}
          onChange={(e) => setEmail(e.target.value)} 
          style={inputStyle} 
        />
        <input 
          type="password" 
          placeholder="비밀번호" 
          value={password}
          onChange={(e) => setPassword(e.target.value)} 
          style={inputStyle} 
        />
        
        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button onClick={handleLogin} disabled={loading} style={{ ...buttonStyle, backgroundColor: '#007bff' }}>
            {loading ? "대기..." : "로그인"}
          </button>
          <button onClick={handleSignUp} disabled={loading} style={{ ...buttonStyle, backgroundColor: '#28a745' }}>
            {loading ? "처리 중..." : "회원가입"}
          </button>
        </div>
      </div>
    </div>
  );
};

// 스타일 (이전과 동일)
const containerStyle = { maxWidth: '350px', margin: '100px auto', padding: '30px', border: '1px solid #ddd', borderRadius: '12px', textAlign: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' };
const formStyle = { display: 'flex', flexDirection: 'column', gap: '12px' };
const inputStyle = { padding: '12px', borderRadius: '6px', border: '1px solid #ccc', fontSize: '15px' };
const buttonStyle = { padding: '12px', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', flex: 1, fontWeight: 'bold' };

export default Auth;