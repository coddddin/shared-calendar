import React, { useState, useEffect } from 'react';
import { auth } from './firebase'; 
import { onAuthStateChanged } from 'firebase/auth';
import Login from './Login';
import Main from './Main';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      // Firebase의 browserSessionPersistence를 인증 상태의 기준으로 사용합니다.
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: '#f7f8f5' }}>
        <p role="status" style={{ color: '#356859', fontFamily: 'system-ui, sans-serif', fontSize: 15 }}>캘린더를 준비하고 있어요…</p>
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
