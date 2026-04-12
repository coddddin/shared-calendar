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
      });
    } catch (err) { console.error(err); }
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
    const onResize = (e) => { if (isResizing) setSidebarWidth(Math.max(280, Math.min(e.clientX, 600))); };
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

  // 내 정보 및 그룹 구독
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

  // 일정 구독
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
        body { margin: 0; padding: 0; font-family: 'Inter', sans-serif; overflow-x: hidden; }
        
        /* 반응형 메인 레이아웃 */
        .main-wrapper { display: flex; flex: 1; height: calc(100vh - 70px); overflow: hidden; }

        @media (max-width: 1024px) {
          .main-wrapper { flex-direction: column; overflow-y: auto; height: auto; }
          .resizer-bar { display: none; }
          .sidebar-area { width: 100% !important; height: auto !important; border-right: none !important; border-bottom: 1px solid #eee; }
          .calendar-area { width: 100% !important; padding: 20px !important; }
          .schedule-panel { width: 100% !important; border-left: none !important; border-top: 1px solid #eee; height: auto !important; }
        }

        /* 캘린더 스타일 모바일 대응 */
        .react-calendar { 
          width: 100% !important; border: none !important; border-radius: 20px; padding: 15px; 
          background-color: ${isDarkMode ? '#1e1e1e' : '#fff'} !important;
          color: ${isDarkMode ? '#fff' : '#202124'} !important;
          box-shadow: 0 10px 40px rgba(0,0,0,0.06); 
        }
        .react-calendar__tile { min-height: 80px !important; font-size: 0.9rem; }
        @media (min-width: 1025px) { .react-calendar__tile { min-height: 120px !important; } }

        .calendar-item-tag {
          width: 95%; font-size: 0.7rem; padding: 2px 4px; border-radius: 4px; color: white; margin-top: 2px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
        }
        .resizer-bar { width: 6px; cursor: col-resize; background: ${isDarkMode ? '#2c2c2c' : '#eee'}; }
        .resizer-bar:hover { background: #1a73e8; }
        
        .status-card { padding: 20px; border-radius: 20px; background: ${isDarkMode ? '#1e1e1e' : '#fff'}; border: 1px solid ${isDarkMode ? '#333' : '#eee'}; }
        .task-item { display: flex; align-items: center; padding: 15px; border-radius: 15px; margin-bottom: 10px; background: ${isDarkMode ? '#252525' : '#fff'}; border: 1px solid ${isDarkMode ? '#383838' : '#f0f0f0'}; }
        
        /* 스크롤바 커스텀 */
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-thumb { background: #ccc; border-radius: 10px; }
      `}</style>

      {/* 네비게이션 상단바 */}
      <nav style={{...navStyle, backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderBottom: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
        <div style={{fontWeight: '900', color: '#1a73e8', fontSize: '1.5rem'}}>Smart Scheduler</div>
        <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} style={themeBtn}>{isDarkMode ? '☀️' : '🌙'}</button>
          <button onClick={() => auth.signOut()} style={logoutBtn}>로그아웃</button>
        </div>
      </nav>

      <div className="main-wrapper">
        {/* 왼쪽 사이드바 */}
        <aside className="sidebar-area" style={{...sidebarStyle, width: `${sidebarWidth}px`, backgroundColor: isDarkMode ? '#1a1a1a' : '#fcfcfc', borderRight: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div className="status-card">
            {!groupKey ? (
              <div>
                <p style={{fontWeight: 'bold', marginBottom: '10px'}}>그룹 참여</p>
                <div style={{display: 'flex', gap: '5px', marginBottom: '10px'}}>
                  <input style={{...miniInput, flex: 1, backgroundColor: isDarkMode ? '#121212' : '#fff', color: isDarkMode ? '#fff' : '#000'}} value={inputKey} onChange={(e) => setInputKey(e.target.value)} placeholder="키 입력" />
                  <button onClick={joinGroup} style={joinBtn}>참여</button>
                </div>
                <button onClick={generateGroupKey} style={primaryBtn}>새 그룹 생성</button>
              </div>
            ) : (
              <div>
                <div style={{fontWeight: 'bold', color: '#1a73e8', marginBottom: '10px'}}>👥 그룹: {groupKey}</div>
                {groupMembers.map(m => (
                  <div key={m.uid} style={{...memberBtn, backgroundColor: targetUid === m.uid ? '#1a73e8' : (isDarkMode ? '#252525' : '#f0f0f0'), color: targetUid === m.uid ? '#fff' : (isDarkMode ? '#ccc' : '#333')}} onClick={() => { setTargetUid(m.uid); setTargetName(m.uid === user.uid ? "나" : m.email); }}>
                    {m.email} {m.uid === user.uid && " (나)"}
                  </div>
                ))}
                <button onClick={leaveGroup} style={leaveBtn}>그룹 나가기</button>
              </div>
            )}
          </div>

          <div style={{marginTop: '30px'}}>
            <p style={{fontWeight: '900', fontSize: '1.1rem', marginBottom: '15px'}}>📅 다가오는 일정</p>
            {getUpcomingSchedules().length === 0 ? <p style={{opacity: 0.5, fontSize: '0.9rem'}}>일정이 없습니다.</p> : 
              getUpcomingSchedules().map(day => (
                <div key={day.date} style={{marginBottom: '15px'}}>
                  <div style={{fontSize: '0.8rem', fontWeight: 'bold', color: '#1a73e8', marginBottom: '5px'}}>{day.label} ({day.date})</div>
                  {day.items.map(it => (
                    <div key={it.id} style={{background: isDarkMode ? '#252525' : '#fff', padding: '10px', borderRadius: '10px', marginBottom: '5px', borderLeft: `4px solid ${it.color}`, fontSize: '0.9rem'}}>
                      <strong>{it.text}</strong>
                    </div>
                  ))}
                </div>
            ))}
          </div>
        </aside>

        <div className="resizer-bar" onMouseDown={() => setIsResizing(true)} />

        {/* 중앙 캘린더 */}
        <main className="calendar-area" style={{flex: 1, padding: '30px', overflowY: 'auto'}}>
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
                  <div style={{fontSize: '1rem', height: '18px'}}>{isMyStar ? "⭐" : (isGroupStar ? "✨" : null)}</div>
                  {items.slice(0, 2).map(it => (
                    <div key={it.id} className="calendar-item-tag" style={{backgroundColor: it.color}}>{it.text}</div>
                  ))}
                </div>
              );
            }} 
          />
        </main>

        {/* 오른쪽 패널 */}
        <section className="schedule-panel" style={{...schedulePanel, width: '400px', backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderLeft: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px'}}>
            <h2 style={{margin: '0', fontSize: '1.5rem', fontWeight: '900'}}>{formatDate(selectedDate)}</h2>
            <button onClick={toggleHighlight} style={{...starBtn, backgroundColor: myHighlights.includes(formatDate(selectedDate)) ? '#fbbc04' : (isDarkMode ? '#333' : '#eee'), color: myHighlights.includes(formatDate(selectedDate)) ? '#fff' : (isDarkMode ? '#fff' : '#666')}}>
               {myHighlights.includes(formatDate(selectedDate)) ? "⭐" : "☆"}
            </button>
          </div>
          
          <div style={{display: 'flex', gap: '8px', marginBottom: '25px'}}>
            <input 
              style={{...googleInput, flex: 1, color: isDarkMode ? '#fff' : '#000'}} 
              placeholder={targetUid === user.uid ? "일정 입력..." : `${targetName} 일정`} 
              value={memo} onChange={(e) => setMemo(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && saveSchedule()}
              disabled={targetUid !== user.uid}
            />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{width: '40px', height: '45px', border: 'none', background: 'none'}} disabled={targetUid !== user.uid}/>
            <button onClick={saveSchedule} style={{...addBtn, backgroundColor: targetUid === user.uid ? color : '#ccc'}} disabled={targetUid !== user.uid}>추가</button>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
            {daySchedules.length === 0 ? <p style={{textAlign: 'center', opacity: 0.5}}>일정이 없습니다.</p> : 
              daySchedules.map((item) => (
                <div key={item.id} className="task-item" style={{borderLeft: `5px solid ${item.color}`}}>
                  <div style={{flex: 1}}>
                    <div style={{fontSize: '1rem', fontWeight: '700'}}>{item.text}</div>
                    <div style={{fontSize: '0.8rem', opacity: 0.6}}>{item.writer} | {item.time}</div>
                  </div>
                  {targetUid === user.uid && <div style={{cursor:'pointer', fontSize: '1.2rem'}} onClick={() => deleteSchedule(item)}>🗑️</div>}
                </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// 스타일 오브젝트 (반응형 대응을 위해 일부 수정)
const containerStyle = { height: '100vh', display: 'flex', flexDirection: 'column' };
const navStyle = { padding: '10px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 100 };
const sidebarStyle = { padding: '20px', overflowY: 'auto' };
const schedulePanel = { padding: '20px', overflowY: 'auto' };

const logoutBtn = { background: '#ea4335', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' };
const themeBtn = { padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', background: '#333', color: '#fff' };
const memberBtn = { padding: '12px', borderRadius: '10px', cursor: 'pointer', marginBottom: '8px', width: '100%', textAlign: 'left', border: 'none', fontWeight: '600', fontSize: '0.9rem' };
const miniInput = { padding: '10px', borderRadius: '8px', border: '1px solid #ddd', outline: 'none' };
const joinBtn = { padding: '0 15px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold' };
const primaryBtn = { width: '100%', padding: '12px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 'bold' };
const googleInput = { padding: '10px', border: 'none', borderBottom: '2px solid #1a73e8', outline: 'none', background: 'transparent', fontSize: '1rem' };
const addBtn = { padding: '0 15px', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold' };
const starBtn = { padding: '5px 12px', borderRadius: '20px', border: 'none', cursor: 'pointer', fontWeight: 'bold' };
const leaveBtn = { background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '0.8rem', width: '100%', marginTop: '10px' };

export default Main;