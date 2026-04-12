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
  // 1. 상태 관리 (라이트 모드 기본 설정)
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
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [myHighlights, setMyHighlights] = useState([]); 
  const [groupHighlights, setGroupHighlights] = useState({}); 

  // 2. 하이라이트(별표) 토글 로직
  const toggleHighlight = async () => {
    const dateKey = formatDate(selectedDate);
    const isHighlighted = myHighlights.includes(dateKey);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        highlights: isHighlighted ? arrayRemove(dateKey) : arrayUnion(dateKey)
      });
    } catch (err) { console.error(err); }
  };

  // 3. 그룹원들의 하이라이트 실시간 감시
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

  // 4. 사이드바 리사이징 이벤트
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

  // 5. 내 정보 및 그룹 정보 실시간 구독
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

  // 6. 선택된 대상(나 또는 그룹원)의 일정 구독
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

  // 7. 다가오는 일정 필터링 (오늘 포함 4일간)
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

  // 8. 일정 저장 및 삭제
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

  // 9. 그룹 관리 (발급, 참여, 나가기)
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
        body { margin: 0; overflow: hidden; font-family: 'Inter', sans-serif; }
        .react-calendar { 
          width: 100% !important; border: none !important; border-radius: 20px; padding: 25px; 
          background-color: ${isDarkMode ? '#1e1e1e' : '#fff'} !important;
          color: ${isDarkMode ? '#fff' : '#202124'} !important;
          box-shadow: 0 10px 40px rgba(0,0,0,0.06); 
          font-size: 1.3rem !important;
        }
        .react-calendar__navigation button { font-size: 1.6rem !important; font-weight: 800; color: #1a73e8 !important; }
        .react-calendar__tile { 
          min-height: 120px !important; display: flex; flex-direction: column; align-items: center; padding-top: 10px !important; 
        }
        .react-calendar__tile--now { background: #e8f0fe !important; border-radius: 12px; }
        .calendar-item-tag {
          width: 90%; font-size: 0.85rem; padding: 4px 8px; border-radius: 6px; color: white; margin-top: 4px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center;
        }
        .resizer-bar { width: 6px; cursor: col-resize; background: ${isDarkMode ? '#2c2c2c' : '#eee'}; transition: 0.2s; }
        .resizer-bar:hover { background: #1a73e8; }
        .status-card { padding: 25px; border-radius: 20px; background: ${isDarkMode ? '#1e1e1e' : '#fff'}; border: 1px solid ${isDarkMode ? '#333' : '#eee'}; box-shadow: 0 4px 20px rgba(0,0,0,0.03); }
        .task-item { display: flex; align-items: center; padding: 20px; border-radius: 18px; margin-bottom: 15px; background: ${isDarkMode ? '#252525' : '#fff'}; border: 1px solid ${isDarkMode ? '#383838' : '#f0f0f0'}; box-shadow: 0 4px 12px rgba(0,0,0,0.04); }
        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-thumb { background: #ccc; border-radius: 10px; }
      `}</style>

      {/* 네비게이션 상단바 */}
      <nav style={{...navStyle, backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderBottom: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
        <div style={{fontWeight: '900', color: '#1a73e8', fontSize: '2rem', letterSpacing: '-1px'}}>Smart Scheduler</div>
        <div style={{display: 'flex', gap: '12px', alignItems: 'center'}}>
          <button onClick={() => setIsDarkMode(!isDarkMode)} style={themeBtn}>{isDarkMode ? '☀️ 라이트' : '🌙 다크'}</button>
          <button onClick={() => auth.signOut()} style={logoutBtn}>로그아웃</button>
        </div>
      </nav>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', flexDirection: isMobile ? 'column' : 'row' }}>
        
        {/* 왼쪽 사이드바 (그룹 및 다가오는 일정) */}
        <aside style={{...sidebarStyle, width: isMobile ? '100%' : `${sidebarWidth}px`, backgroundColor: isDarkMode ? '#1a1a1a' : '#fcfcfc', borderRight: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div className="status-card">
            {!groupKey ? (
              <div>
                <p style={{fontWeight: 'bold', marginBottom: '12px', fontSize: '1.1rem'}}>그룹 참여</p>
                <div style={{display: 'flex', gap: '8px', marginBottom: '15px'}}>
                  <input style={{...miniInput, backgroundColor: isDarkMode ? '#121212' : '#fff', color: isDarkMode ? '#fff' : '#000'}} value={inputKey} onChange={(e) => setInputKey(e.target.value)} placeholder="그룹 키 입력" />
                  <button onClick={joinGroup} style={joinBtn}>참여</button>
                </div>
                <button onClick={generateGroupKey} style={primaryBtn}>새 그룹 키 생성</button>
              </div>
            ) : (
              <div>
                <div style={{fontWeight: 'bold', color: '#1a73e8', marginBottom: '15px', fontSize: '1.2rem'}}>👥 그룹: {groupKey}</div>
                {groupMembers.map(m => (
                  <div key={m.uid} style={{...memberBtn, backgroundColor: targetUid === m.uid ? '#1a73e8' : (isDarkMode ? '#252525' : '#f0f0f0'), color: targetUid === m.uid ? '#fff' : (isDarkMode ? '#ccc' : '#333')}} onClick={() => { setTargetUid(m.uid); setTargetName(m.uid === user.uid ? "나" : m.email); }}>
                    {m.email} {m.uid === user.uid && " (나)"}
                  </div>
                ))}
                <button onClick={leaveGroup} style={leaveBtn}>그룹 나가기</button>
              </div>
            )}
          </div>

          <div style={{marginTop: '40px'}}>
            <p style={{fontWeight: '900', fontSize: '1.3rem', marginBottom: '20px'}}>📅 다가오는 일정</p>
            {getUpcomingSchedules().length === 0 ? <p style={{opacity: 0.5}}>일정이 없습니다.</p> : 
              getUpcomingSchedules().map(day => (
                <div key={day.date} style={{marginBottom: '20px'}}>
                  <div style={{fontSize: '0.95rem', fontWeight: 'bold', color: '#1a73e8', marginBottom: '10px'}}>{day.label} ({day.date})</div>
                  {day.items.map(it => (
                    <div key={it.id} style={{background: isDarkMode ? '#252525' : '#fff', padding: '14px', borderRadius: '12px', marginBottom: '8px', borderLeft: `6px solid ${it.color}`, boxShadow: '0 2px 6px rgba(0,0,0,0.05)'}}>
                      <div style={{fontSize: '1.1rem', fontWeight: '600'}}>{it.text}</div>
                    </div>
                  ))}
                </div>
            ))}
          </div>
        </aside>

        {/* 리사이저 바 */}
        <div className="resizer-bar" onMouseDown={() => setIsResizing(true)} />

        {/* 메인 캘린더 영역 */}
        <main style={{flex: 1, padding: '40px', overflowY: 'auto', backgroundColor: isDarkMode ? '#121212' : '#f8f9fa'}}>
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
                  <div style={{fontSize: '1.4rem', height: '24px'}}>{isMyStar ? "⭐" : (isGroupStar ? "✨" : null)}</div>
                  {items.slice(0, 2).map(it => (
                    <div key={it.id} className="calendar-item-tag" style={{backgroundColor: it.color}}>{it.text}</div>
                  ))}
                </div>
              );
            }} 
          />
        </main>

        {/* 오른쪽 일정 관리 패널 */}
        <section style={{...schedulePanel, width: isMobile ? '100%' : '480px', backgroundColor: isDarkMode ? '#1a1a1a' : '#fff', borderLeft: `1px solid ${isDarkMode ? '#333' : '#eee'}`}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '35px'}}>
            <h1 style={{margin: '0', fontSize: '2.4rem', fontWeight: '900', letterSpacing: '-1px'}}>{formatDate(selectedDate)}</h1>
            <button onClick={toggleHighlight} style={{...starBtn, backgroundColor: myHighlights.includes(formatDate(selectedDate)) ? '#fbbc04' : (isDarkMode ? '#333' : '#eee'), color: myHighlights.includes(formatDate(selectedDate)) ? '#fff' : (isDarkMode ? '#fff' : '#666')}}>
               {myHighlights.includes(formatDate(selectedDate)) ? "⭐ 중요" : "☆ 표시"}
            </button>
          </div>
          
          <div style={{display: 'flex', gap: '12px', marginBottom: '40px'}}>
            <input 
              style={{...googleInput, flex: 1, color: isDarkMode ? '#fff' : '#000'}} 
              placeholder={targetUid === user.uid ? "일정 내용을 입력하세요..." : `${targetName}님의 일정 조회 중`} 
              value={memo} onChange={(e) => setMemo(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && saveSchedule()}
              disabled={targetUid !== user.uid}
            />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{width: '50px', height: '54px', cursor: 'pointer', border: 'none', background: 'none'}} disabled={targetUid !== user.uid}/>
            <button onClick={saveSchedule} style={{...addBtn, backgroundColor: targetUid === user.uid ? color : '#ccc', cursor: targetUid === user.uid ? 'pointer' : 'default'}} disabled={targetUid !== user.uid}>저장</button>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
            {daySchedules.length === 0 ? <p style={{textAlign: 'center', marginTop: '50px', opacity: 0.5}}>이날은 일정이 없어요.</p> : 
              daySchedules.map((item) => (
                <div key={item.id} className="task-item" style={{borderLeft: `8px solid ${item.color}`}}>
                  <div style={{flex: 1}}>
                    <div style={{fontSize: '1.3rem', fontWeight: '700', marginBottom: '5px'}}>{item.text}</div>
                    <div style={{fontSize: '0.9rem', opacity: 0.6}}>{item.writer} • {item.time}</div>
                  </div>
                  {targetUid === user.uid && <div style={{cursor:'pointer', fontSize: '1.6rem', padding: '5px'}} onClick={() => deleteSchedule(item)}>🗑️</div>}
                </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// --- 스타일 오브젝트 정의 ---
const containerStyle = { height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' };
const navStyle = { padding: '15px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 100 };
const sidebarStyle = { padding: '30px', overflowY: 'auto', flexShrink: 0 };
const schedulePanel = { padding: '40px', overflowY: 'auto', flexShrink: 0 };

const logoutBtn = { background: '#ea4335', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '12px', cursor: 'pointer', fontWeight: '800', transition: '0.2s' };
const themeBtn = { padding: '12px 20px', borderRadius: '12px', border: 'none', cursor: 'pointer', fontWeight: '800', background: '#333', color: '#fff' };
const memberBtn = { padding: '16px', borderRadius: '15px', cursor: 'pointer', marginBottom: '10px', transition: '0.2s', width: '100%', textAlign: 'left', border: 'none', fontWeight: '600' };

const miniInput = { width: '65%', padding: '12px', borderRadius: '10px', border: '1px solid #ddd', outline: 'none' };
const joinBtn = { width: '32%', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: 'bold' };
const primaryBtn = { width: '100%', padding: '16px', background: '#1a73e8', color: '#fff', border: 'none', borderRadius: '14px', cursor: 'pointer', fontWeight: '800', fontSize: '1rem' };

const googleInput = { padding: '15px', border: 'none', borderBottom: '2.5px solid #1a73e8', outline: 'none', background: 'transparent', fontSize: '1.2rem', fontWeight: '500' };
const addBtn = { padding: '0 25px', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: '800', fontSize: '1rem' };
const starBtn = { padding: '10px 18px', borderRadius: '25px', border: 'none', cursor: 'pointer', fontWeight: '800', fontSize: '0.95rem', transition: '0.2s' };
const leaveBtn = { background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '0.9rem', textDecoration: 'underline', width: '100%', marginTop: '15px', fontWeight: '600' };

export default Main;