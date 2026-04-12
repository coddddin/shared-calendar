import React, { useState, useEffect } from 'react';
import { auth } from './firebase';
import Auth from './Auth';
import Main from './Main';

function App() {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true); // 로딩 상태 추가

  useEffect(() => {
    // 앱이 시작될 때 현재 로그인된 세션을 끊고 싶다면 아래 주석을 해제하세요.
    // auth.signOut(); 

    const unsubscribe = auth.onAuthStateChanged((currentUser) => {
      setUser(currentUser);
      setInitializing(false); // 상태 확인이 끝나면 로딩 종료
    });
    return () => unsubscribe();
  }, []);

  // 상태를 확인하는 동안 잠깐 흰 화면이 뜨는 걸 방지
  if (initializing) return <div style={{textAlign:'center', marginTop:'50px'}}>잠시만 기다려주세요...</div>;

  return (
    <div className="App">
      {!user ? <Auth setUser={setUser} /> : <Main user={user} />}
    </div>
  );
}

export default App;