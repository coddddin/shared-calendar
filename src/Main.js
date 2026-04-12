import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { doc, setDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, getDoc, deleteDoc } from 'firebase/firestore';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';

const formatDate = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const Main = ({ user }) => {
  const [isDarkMode, setIsDarkMode] = useState(false); 
  const [groupKey, setGroupKey] = useState("");
  const [inputKey, setInputKey] = useState("");
  const [groupMembers, setGroupMembers] = useState([]); 
  const [targetUid, setTargetUid] = useState(user.uid); 
  const [targetName, setTargetName] = useState("나");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [memo, setMemo] = useState("");
  const [color, setColor] = useState("#1a73e8");
  const [daySchedules, setDaySchedules] = useState([]);
  const [allSchedules, setAllSchedules] = useState({}); 
  const [sidebarWidth, setSidebarWidth] = useState(350); 
  const [isResizing, setIsResizing] = useState(false);
  const [myHighlights, setMyHighlights] = useState([]); 
  const [groupHighlights, setGroupHighlights] = useState({}); 

  // 하이라이트 토글
  const toggleHighlight = async () => {
    const dateKey = formatDate(selectedDate);
    const isHighlighted = myHighlights.includes(dateKey);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        highlights: isHighlighted ? arrayRemove(dateKey) : arrayUnion(dateKey)
      }, { merge: true });
      console.log("즐겨찾기 성공:", dateKey);
    } catch (err) { 
        console.error("즐겨찾기 오류 발생:", err);
        alert("즐겨찾기 저장 실패: " + err.message);
    }
  };

  // 그룹원 하이라이트 감시
  useEffect(() => {
    if (!groupKey || groupMembers.length === 0) return;
    const unsubs = groupMembers.map(member => {
      return onSnapshot(doc(db, "users", member.uid), (docSnap) => {
        if (docSnap.exists()) {
          setGroupHighlights(prev => ({ ...prev, [member.uid]: docSnap.data().highlights || [] }));
        }
      });
    });
    return () => unsubs.forEach(unsub => unsub());
  }, [groupKey, groupMembers]);

  // 리사이징 (PC 전용)
  useEffect(() => {
    const onResize = (e) => { if (isResizing) setSidebarWidth(Math.max(250, Math.min(e.clientX, 500))); };
    const stopResizing = () => setIsResizing(false);
    if (isResizing) {
      window.addEventListener('mousemove', onResize);
      window.addEventListener('mouseup', stopResizing);
    }
    return () => {
      window.removeEventListener('mousemove', onResize);
      window.removeEventListener('mouseup', stopResizing);
    };
  }, [isResizing]);

  // 데이터 구독 (Firebase)
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setGroupKey(data.myGroup || "");
        setMyHighlights(data.highlights || []);
        if (!data.myGroup) { setTargetUid(user.uid); setTargetName("나"); }
      }
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!groupKey) { setGroupMembers([]); return; }
    const unsub = onSnapshot(doc(db, "groups", groupKey), (docSnap) => {
      if (docSnap.exists()) { setGroupMembers(docSnap.data().members || []); }
    });
    return () => unsub();
  }, [groupKey]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "users", targetUid), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const schedulesMap = data.schedules || {};
        setAllSchedules(schedulesMap); 
        const dateKey = formatDate(selectedDate);
        setDaySchedules((schedulesMap[dateKey] || []).map(item => ({ ...item, id: item.id || Math.random() })));
      } else { setAllSchedules({}); setDaySchedules([]); }
    });
    return () => unsub();
  }, [selectedDate, targetUid]);

  const getUpcomingSchedules = () => {
    const upcoming = [];
    for (let i = 0; i <= 3; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const key = formatDate(d);
      const list = allSchedules[key] || [];
      if (list.length > 0) upcoming.push({ date: key, label: i === 0 ? "오늘" : i === 1 ? "내일" : `D-${i}`, items: list });
    }
    return upcoming;
  };

  const saveSchedule = async () => {
    if (!memo) return;
    const dateKey = formatDate(selectedDate);
    const nowTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const scheduleObj = { id: Date.now(), text: memo, color: color, time: nowTime, writer: user.email.split('@')[0] };
    try {
      await setDoc(doc(db, "users", user.uid), { schedules: { [dateKey]: arrayUnion(scheduleObj) } }, { merge: true });
      setMemo("");
    } catch (err) { console.error(err); }
  };

  const deleteSchedule = async (item) => {
    if (targetUid !== user.uid || !window.confirm("삭제하시겠습니까?")) return;
    const dateKey = formatDate(selectedDate);
    try {
      await updateDoc(doc(db, "users", user.uid), { [`schedules.${dateKey}`]: arrayRemove(item) });
    } catch (err) { console.error(err); }
  };

  const generateGroupKey = async () => {
    const newKey = Math.random().toString(36).substring(2, 8).toUpperCase();
    try {
      await setDoc(doc(db, "groups", newKey), { key: newKey, members: [{ uid: user.uid, email: user.email.split('@')[0] }] });
      await updateDoc(doc(db, "users", user.uid), { myGroup: newKey });
      alert(`그룹 키: ${newKey}`);
    } catch (err) { alert(err.message); }
  };

  const joinGroup = async () => {
    const key = inputKey.trim().toUpperCase();
    if (!key) return;
    try {
      const groupRef = doc(db, "groups", key);
      const groupSnap = await getDoc(groupRef);
      if (!groupSnap.exists()) return alert("없는 키입니다.");
      await updateDoc(groupRef, { members: arrayUnion({ uid: user.uid, email: user.email.split('@')[0] }) });
      await updateDoc(doc(db, "users", user.uid), { myGroup: key });
      setInputKey("");
    } catch (err) { alert(err.message); }
  };

  const leaveGroup = async () => {
    if (!groupKey || !window.confirm("그룹을 나가시겠습니까?")) return;
    try {
      const groupRef = doc(db, "groups", groupKey);
      const groupSnap = await getDoc(groupRef);
      if (groupSnap.exists()) {
        const members = groupSnap.data().members || [];
        const myInfo = members.find(m => m.uid === user.uid);
        if (members.length <= 2) {
          const other = members.find(m => m.uid !== user.uid);
          if (other) await updateDoc(doc(db, "users", other.uid), { myGroup: "" });
          await deleteDoc(groupRef); 
        } else if (myInfo) await updateDoc(groupRef, { members: arrayRemove(myInfo) });
      }
      await updateDoc(doc(db, "users", user.uid), { myGroup: "" });
    } catch (err) { console.error(err); }
  };

  return (
    <div style={{...containerStyle, backgroundColor: isDarkMode ? '#121212' : '#f8f9fa', color: isDarkMode ? '#e0e0e0' : '#202124'}}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; font-family: 'Inter', sans-serif; overflow-x: hidden; width: 100vw; }
        
        .main-wrapper { display: flex; flex: 1; height: calc(100vh - 80px); overflow: hidden; width: 100%; }

        @media (max-width: 1024px) {
          .main-wrapper { flex-direction: column; height: auto !important; overflow-y: auto !important; }
          .sidebar-area, .calendar-area, .schedule-panel { width: 100% !important; height: auto !important; border: none !important; }
          .resizer-bar { display: none; }
        }

        /* 캘린더 반응형 확대 */
        .react-calendar { 
          width: 100% !important; max-width: 100%; border: none !important; border-radius: 30px; padding: 20px; 
          background-color: ${isDarkMode ? '#1e1e1e' : '#fff'} !important;
          color: ${isDarkMode ? '#fff' : '#202124'} !important;
          box-shadow: 0 10px 50px rgba(0,0,0,0.08); 
          font-size: clamp(1rem, 4vw, 1.5rem) !important; 
        }
        .react-calendar__tile { min-height: 100px !important; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 10px 5px !important; }
        .react-calendar__navigation button { font-size: 1.5rem !important; }

        .calendar-item-tag {
          width: 90%; font-size: 0.8rem; padding: 3px 5px; border-radius: 5px; color: white; margin-top: 3px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; font-weight: bold;
        }

        .status-card { padding: 25px; border-radius: 25px; background: ${isDarkMode ? '#1e1e1e' : '#fff'}; border: 1px solid ${isDarkMode ? '#333' : '#eee'}; width: 100%; }
        .task-item { display: flex; align-items: center; padding: 20px; border-radius: 20px; margin-bottom: 15px; background: ${isDarkMode ? '#252525' : '#fff'}; border: 1px solid ${isDarkMode ? '#383838' : '#f0f0f0'}; width: 100%; }
      `}</style>

      {/* 네비게이션 */}
      <nav style={{...navStyle, backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderBottom: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
        <div style={{fontWeight: '900', color: '#1a73e8', fontSize: 'clamp(1.2rem, 5vw, 1.8rem)'}}>Smart Scheduler</div>
        <div style={{display: 'flex', gap: '10px'}}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} style={themeBtn}>{isDarkMode ? '☀️' : '🌙'}</button>
          <button onClick={() => auth.signOut()} style={logoutBtn}>로그아웃</button>
        </div>
      </nav>

      <div className="main-wrapper">
        <aside className="sidebar-area" style={{...sidebarStyle, width: `${sidebarWidth}px`, backgroundColor: isDarkMode ? '#1a1a1a' : '#fcfcfc', borderRight: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div className="status-card">
            {!groupKey ? (
              <div style={{width: '100%'}}>
                <p style={{fontWeight: 'bold', fontSize: '1.2rem', marginBottom: '15px'}}>그룹 참여</p>
                <div style={{display: 'flex', gap: '8px', marginBottom: '15px', width: '100%'}}>
                  <input style={{...miniInput, flex: 1, minWidth: 0, backgroundColor: isDarkMode ? '#121212' : '#fff', color: isDarkMode ? '#fff' : '#000'}} value={inputKey} onChange={(e) => setInputKey(e.target.value)} placeholder="키 입력" />
                  <button onClick={joinGroup} style={joinBtn}>참여</button>
                </div>
                <button onClick={generateGroupKey} style={primaryBtn}>새 그룹 생성</button>
              </div>
            ) : (
              <div>
                <div style={{fontWeight: 'bold', color: '#1a73e8', marginBottom: '20px', fontSize: '1.2rem'}}>👥 {groupKey}</div>
                {groupMembers.map(m => (
                  <div key={m.uid} style={{...memberBtn, backgroundColor: targetUid === m.uid ? '#1a73e8' : (isDarkMode ? '#252525' : '#f0f0f0'), color: targetUid === m.uid ? '#fff' : (isDarkMode ? '#ccc' : '#333')}} onClick={() => { setTargetUid(m.uid); setTargetName(m.uid === user.uid ? "나" : m.email); }}>
                    {m.email} {m.uid === user.uid && " (나)"}
                  </div>
                ))}
                <button onClick={leaveGroup} style={leaveBtn}>그룹 나가기</button>
              </div>
            )}
          </div>
        </aside>

        <div className="resizer-bar" onMouseDown={() => setIsResizing(true)} />

        <main className="calendar-area" style={{flex: 1, padding: 'clamp(10px, 3vw, 30px)', overflowY: 'auto'}}>
          <Calendar 
            onChange={setSelectedDate} 
            value={selectedDate} 
            tileContent={({date, view}) => {
              if (view !== 'month') return null;
              const dateKey = formatDate(date);
              const items = allSchedules[dateKey] || [];
              const isMyStar = myHighlights.includes(dateKey);
              const isGroupStar = Object.values(groupHighlights).some(h => h.includes(dateKey));
              return (
                <div style={{width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
                  <div style={{fontSize: '1.2rem', height: '20px'}}>{isMyStar ? "⭐" : (isGroupStar ? "✨" : null)}</div>
                  {items.slice(0, 2).map(it => (
                    <div key={it.id} className="calendar-item-tag" style={{backgroundColor: it.color}}>{it.text}</div>
                  ))}
                </div>
              );
            }} 
          />
        </main>

        <section className="schedule-panel" style={{...schedulePanel, width: '450px', backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderLeft: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px'}}>
            <h2 style={{margin: '0', fontSize: 'clamp(1.5rem, 6vw, 2rem)', fontWeight: '900'}}>{formatDate(selectedDate)}</h2>
            <button onClick={toggleHighlight} style={{...starBtn, backgroundColor: myHighlights.includes(formatDate(selectedDate)) ? '#fbbc04' : (isDarkMode ? '#333' : '#eee'), color: myHighlights.includes(formatDate(selectedDate)) ? '#fff' : (isDarkMode ? '#fff' : '#666')}}>
               {myHighlights.includes(formatDate(selectedDate)) ? "⭐" : "☆"}
            </button>
          </div>
          
          <div style={{display: 'flex', gap: '10px', marginBottom: '30px', width: '100%'}}>
            <input 
              style={{...googleInput, flex: 1, minWidth: 0, color: isDarkMode ? '#fff' : '#000'}} 
              placeholder={targetUid === user.uid ? "할 일 추가..." : `${targetName}의 일정`} 
              value={memo} onChange={(e) => setMemo(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && saveSchedule()}
              disabled={targetUid !== user.uid}
            />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{width: '50px', height: '55px', border: 'none', background: 'none'}} disabled={targetUid !== user.uid}/>
            <button onClick={saveSchedule} style={{...addBtn, backgroundColor: targetUid === user.uid ? color : '#ccc'}} disabled={targetUid !== user.uid}>확인</button>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: '15px'}}>
            {daySchedules.length === 0 ? <p style={{textAlign: 'center', opacity: 0.5, fontSize: '1.2rem'}}>일정이 없습니다.</p> : 
              daySchedules.map((item) => (
                <div key={item.id} className="task-item" style={{borderLeft: `8px solid ${item.color}`}}>
                  <div style={{flex: 1, minWidth: 0}}>
                    <div style={{fontSize: '1.3rem', fontWeight: '800', marginBottom: '5px', overflowWrap: 'anywhere'}}>{item.text}</div>
                    <div style={{fontSize: '0.9rem', opacity: 0.6}}>{item.writer} | {item.time}</div>
                  </div>
                  {targetUid === user.uid && <div style={{cursor:'pointer', fontSize: '1.8rem', marginLeft: '10px'}} onClick={() => deleteSchedule(item)}>🗑️</div>}
                </div>
            ))}
          </div>

          <div style={{marginTop: '50px', borderTop: `2px solid ${isDarkMode ? '#333' : '#eee'}`, paddingTop: '30px'}}>
             <p style={{fontWeight: '900', fontSize: '1.4rem', marginBottom: '20px'}}>📅 곧 다가올 일정</p>
             {getUpcomingSchedules().length === 0 ? <p style={{opacity: 0.5, fontSize: '1.1rem'}}>없음</p> : 
               getUpcomingSchedules().map(day => (
                 <div key={day.date} style={{marginBottom: '20px'}}>
                   <div style={{fontSize: '1rem', fontWeight: 'bold', color: '#1a73e8', marginBottom: '8px'}}>{day.label} ({day.date})</div>
                   {day.items.map(it => (
                     <div key={it.id} style={{background: isDarkMode ? '#252525' : '#f9f9f9', padding: '18px', borderRadius: '15px', marginBottom: '8px', borderLeft: `6px solid ${it.color}`, fontSize: '1.1rem', overflowWrap: 'anywhere'}}>
                       <strong>{it.text}</strong>
                     </div>
                   ))}
                 </div>
             ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// 스타일 상수 (전반적으로 크기 유지하되 유연하게 수정)
const containerStyle = { minHeight: '100vh', display: 'flex', flexDirection: 'column' };
const navStyle = { height: '80px', padding: '0 5%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 100 };
const sidebarStyle = { padding: '25px', overflowY: 'auto' };
const schedulePanel = { padding: '30px', overflowY: 'auto' };

const logoutBtn = { background: '#ea4335', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '10px', cursor: 'pointer', fontWeight: 'bold', fontSize: '1rem' };
const themeBtn = { padding: '10px 15px', borderRadius: '10px', border: 'none', cursor: 'pointer', background: '#333', color: '#fff', fontSize: '1.2rem' };
const memberBtn = { padding: '18px', borderRadius: '15px', cursor: 'pointer', marginBottom: '10px', width: '100%', textAlign: 'left', border: 'none', fontWeight: 'bold', fontSize: '1.1rem' };
const miniInput = { padding: '15px', borderRadius: '12px', border: '1px solid #ddd', outline: 'none', fontSize: '1.1rem' };
const joinBtn = { padding: '0 20px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 'bold', fontSize: '1.1rem' };
const primaryBtn = { width: '100%', padding: '18px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '15px', fontWeight: 'bold', fontSize: '1.2rem' };
const googleInput = { padding: '12px', border: 'none', borderBottom: '3px solid #1a73e8', outline: 'none', background: 'transparent', fontSize: '1.4rem' };
const addBtn = { padding: '0 25px', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 'bold', fontSize: '1.2rem' };
const starBtn = { 
  padding: '15px 25px', // 터치하기 쉽게 영역 대폭 확대
  borderRadius: '40px', 
  border: 'none', 
  cursor: 'pointer', 
  fontSize: '2rem', 
  zIndex: 10, // 다른 요소보다 위에 오도록 설정
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  touchAction: 'manipulation', // 모바일 더블탭 줌 방지 및 반응 속도 향상
  boxShadow: '0 4px 10px rgba(0,0,0,0.1)' // 버튼인 걸 확실히 알 수 있게 그림자 추가
};
const leaveBtn = { background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '1rem', width: '100%', marginTop: '15px' };

export default Main;