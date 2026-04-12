import React, { useState, useEffect } from 'react';
import { auth } from './firebase'; 
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Login from './Login';
import Main from './Main';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      // 탭이나 창을 닫으면 사라지는 sessionStorage 확인
      const isSessionActive = sessionStorage.getItem('is_active');

      if (currentUser) {
        // 인증 정보는 있는데 세션 플래그가 없다면 브라우저를 껐다 킨 것으로 간주
        if (!isSessionActive) {
          signOut(auth);
          setUser(null);
        } else {
          setUser(currentUser);
        }
      } else {
        setUser(null);
      }
      
      // 상태 판단 후 로딩 해제
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#f0f2f5' }}>
        <h2 style={{ color: '#1a73e8', fontFamily: 'Inter, sans-serif' }}>보안 세션 확인 중...</h2>
      </div>
    );
  }

  return (
    <div className="App">
      {user ? <Main user={user} /> : <Login />}
    </div>
  );
}

export default App;