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
  const [sidebarWidth, setSidebarWidth] = useState(320);
  const [isResizing, setIsResizing] = useState(false);

  // --- 반응형 상태 추가 ---
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const myGroup = data.myGroup || "";
        setGroupKey(myGroup);
        if (!myGroup) {
          setTargetUid(user.uid);
          setTargetName("나");
        }
      }
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!groupKey) {
      setGroupMembers([]);
      return;
    }
    const unsub = onSnapshot(doc(db, "groups", groupKey), (docSnap) => {
      if (docSnap.exists()) {
        setGroupMembers(docSnap.data().members || []);
      }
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
        const rawList = schedulesMap[dateKey] || [];
        setDaySchedules(rawList.map(item => ({ ...item, id: item.id || Math.random() })));
      } else {
        setAllSchedules({});
        setDaySchedules([]);
      }
    });
    return () => unsub();
  }, [selectedDate, targetUid]);

  const deleteSchedule = async (item) => {
    if (targetUid !== user.uid) return;
    if (!window.confirm("이 일정을 삭제하시겠습니까?")) return;
    const dateKey = formatDate(selectedDate);
    try {
      await updateDoc(doc(db, "users", user.uid), { [`schedules.${dateKey}`]: arrayRemove(item) });
    } catch (err) { console.error("삭제 실패:", err); }
  };

  const leaveGroup = async () => {
    if (!groupKey) return;
    if (!window.confirm("그룹을 나가시겠습니까? 2명 이하인 경우 그룹이 삭제됩니다.")) return;
    try {
      const groupRef = doc(db, "groups", groupKey);
      const groupSnap = await getDoc(groupRef);
      if (groupSnap.exists()) {
        const members = groupSnap.data().members || [];
        const myInfoInGroup = members.find(m => m.uid === user.uid);
        if (members.length <= 2) {
          const otherMember = members.find(m => m.uid !== user.uid);
          if (otherMember) await updateDoc(doc(db, "users", otherMember.uid), { myGroup: "" });
          await deleteDoc(groupRef); 
        } else if (myInfoInGroup) {
          await updateDoc(groupRef, { members: arrayRemove(myInfoInGroup) });
        }
      }
      await updateDoc(doc(db, "users", user.uid), { myGroup: "" });
      alert("그룹에서 퇴장했습니다.");
    } catch (err) { console.error(err); }
  };

  const renderTileContent = ({ date, view }) => {
    if (view === 'month') {
      const dateKey = formatDate(date);
      if (allSchedules[dateKey]?.length > 0) {
        return (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '5px' }}>
            <div style={{ width: '8px', height: '8px', backgroundColor: color, borderRadius: '50%' }} />
          </div>
        );
      }
    }
    return null;
  };

  useEffect(() => {
    const onResize = (e) => { if (isResizing) setSidebarWidth(Math.max(250, Math.min(e.clientX, 600))); };
    const stopResizing = () => setIsResizing(false);
    if (isResizing) { window.addEventListener('mousemove', onResize); window.addEventListener('mouseup', stopResizing); }
    return () => { window.removeEventListener('mousemove', onResize); window.removeEventListener('mouseup', stopResizing); };
  }, [isResizing]);

  const generateGroupKey = async () => {
    const newKey = Math.random().toString(36).substring(2, 8).toUpperCase();
    try {
      await setDoc(doc(db, "groups", newKey), { key: newKey, members: [{ uid: user.uid, email: user.email.split('@')[0] }] });
      await updateDoc(doc(db, "users", user.uid), { myGroup: newKey });
      alert(`그룹 생성: ${newKey}`);
    } catch (err) { alert(err.message); }
  };

  const joinGroup = async () => {
    const key = inputKey.trim().toUpperCase();
    if (!key) return;
    try {
      const groupRef = doc(db, "groups", key);
      const groupSnap = await getDoc(groupRef);
      if (!groupSnap.exists()) { alert("없는 키입니다."); return; }
      await updateDoc(groupRef, { members: arrayUnion({ uid: user.uid, email: user.email.split('@')[0] }) });
      await updateDoc(doc(db, "users", user.uid), { myGroup: key });
      setInputKey("");
    } catch (err) { alert(err.message); }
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

  // --- 레이아웃 스타일 동적 처리 ---
  const dynamicMainLayout = {
    ...mainLayout,
    flexDirection: isMobile ? 'column' : 'row',
    overflow: isMobile ? 'auto' : 'hidden'
  };

  const dynamicSidebarStyle = {
    ...sidebarStyle,
    width: isMobile ? '100%' : `${sidebarWidth}px`,
    borderBottom: isMobile ? '1px solid #eee' : 'none'
  };

  const dynamicSchedulePanel = {
    ...schedulePanel,
    width: isMobile ? '100%' : 'auto',
    minWidth: isMobile ? '100%' : '400px',
    borderLeft: isMobile ? 'none' : '1px solid #eee',
    borderTop: isMobile ? '1px solid #eee' : 'none'
  };

  return (
    <div style={containerStyle}>
      <style>{`
        body { font-size: 1.2rem !important; margin: 0; }
        .react-calendar { width: 100% !important; border: none !important; font-size: 1rem !important; }
        .react-calendar__tile { 
          min-height: ${isMobile ? '70px' : '100px'} !important; 
          display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding-top: 10px !important;
        }
        .resizer-bar { width: 8px; cursor: col-resize; background: #f0f0f0; display: ${isMobile ? 'none' : 'block'}; }
        .resizer-bar:hover { background: #1a73e8; }
        .member-btn { padding: 12px; border: 1px solid #eee; border-radius: 10px; cursor: pointer; font-size: 0.9rem; margin-bottom: 5px; }
        .delete-btn { opacity: ${isMobile ? '1' : '0'}; color: #ea4335; cursor: pointer; padding: 5px; font-size: 1.2rem; }
        .task-card:hover .delete-btn { opacity: 1; }
        
        @media (max-width: 768px) {
          nav { padding: 10px 20px !important; }
          h2 { font-size: 1.3rem !important; }
        }
      `}</style>

      <nav style={navStyle}>
        <div style={{fontWeight: 'bold', color: '#1a73e8', fontSize: isMobile ? '1.4rem' : '1.8rem'}}>Smart Scheduler</div>
        <button onClick={() => auth.signOut()} style={logoutBtn}>로그아웃</button>
      </nav>

      <div style={dynamicMainLayout}>
        <aside style={dynamicSidebarStyle}>
          {!groupKey ? (
            <div style={statusCard}>
              <div style={{marginBottom: '20px'}}>
                <p style={{fontSize: '0.8rem', color: '#666', marginBottom: '8px'}}>기존 그룹 참여</p>
                <div style={{display: 'flex', gap: '5px'}}>
                  <input style={miniInput} placeholder="KEY" value={inputKey} onChange={(e) => setInputKey(e.target.value)} />
                  <button onClick={joinGroup} style={joinBtn}>참여</button>
                </div>
              </div>
              <div style={{borderTop: '1px solid #eee', paddingTop: '15px'}}>
                <button onClick={generateGroupKey} style={primaryBtn}>새 그룹 키 발급</button>
              </div>
            </div>
          ) : (
            <div style={statusCard}>
              <div style={{fontWeight: 'bold', color: '#1a73e8', marginBottom: '10px', fontSize: '0.9rem'}}>👥 그룹: {groupKey}</div>
              <div style={{maxHeight: '150px', overflowY: 'auto'}}>
                {groupMembers.map(m => (
                  <div key={m.uid} className="member-btn" 
                    style={{ backgroundColor: targetUid === m.uid ? '#e8f0fe' : '#fff', borderColor: targetUid === m.uid ? '#1a73e8' : '#eee' }}
                    onClick={() => { setTargetUid(m.uid); setTargetName(m.uid === user.uid ? "나" : m.email); }}>
                    {m.email} {m.uid === user.uid && "(나)"}
                  </div>
                ))}
              </div>
              <button onClick={leaveGroup} style={leaveBtn}>그룹 나가기</button>
            </div>
          )}
          <div style={{marginTop: '15px'}}>
             <p style={{fontSize: '0.8rem', color: '#666', marginBottom: '5px'}}>테마 색상</p>
             <input type="color" value={color} onChange={(e) => setColor(e.target.value)} 
               style={{width: '100%', height: '35px', border: '1px solid #ddd', borderRadius: '8px', cursor: 'pointer'}} />
          </div>
        </aside>

        <div className="resizer-bar" onMouseDown={() => setIsResizing(true)} />

        <main style={calendarWrapper}>
          <Calendar 
            onChange={setSelectedDate} 
            value={selectedDate} 
            tileContent={renderTileContent}
            tileClassName={({ date }) => allSchedules[formatDate(date)]?.length > 0 ? 'has-event' : null} 
          />
        </main>

        <section style={dynamicSchedulePanel}>
          <div style={{marginBottom: '15px'}}>
            <h2 style={{margin: '0'}}>{formatDate(selectedDate)}</h2>
            <p style={{color: '#1a73e8', fontWeight: 'bold', fontSize: '0.9rem'}}>{targetName}의 일정</p>
          </div>
          <div style={{display: 'flex', gap: '10px', marginBottom: '20px'}}>
            <input 
              style={{...googleInput, borderBottom: `2px solid ${color}`, fontSize: '1.1rem'}} 
              placeholder={targetUid === user.uid ? "일정 입력" : "조회 전용"} 
              disabled={targetUid !== user.uid}
              value={memo} onChange={(e) => setMemo(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && saveSchedule()}
            />
            {targetUid === user.uid && <button onClick={saveSchedule} style={{...addBtn, backgroundColor: color}}>저장</button>}
          </div>
          <div style={listContainer}>
            {daySchedules.length > 0 ? daySchedules.map((item) => (
              <div key={item.id} className="task-card" style={{...taskItem, padding: '12px', borderLeft: `6px solid ${item.color}`}}>
                <div style={{flex: 1}}>
                  <div style={{...itemContentStyle, fontSize: '1.1rem'}}>{item.text}</div>
                  <div style={itemMetaStyle}>{item.writer} • {item.time}</div>
                </div>
                {targetUid === user.uid && <div className="delete-btn" onClick={() => deleteSchedule(item)}>🗑️</div>}
              </div>
            )) : <div style={{textAlign: 'center', color: '#ccc', marginTop: '20px', fontSize: '0.9rem'}}>일정이 없습니다.</div>}
          </div>
        </section>
      </div>
    </div>
  );
};

// --- 기존 스타일 변수 유지 및 소폭 조정 ---
const miniInput = { width: '60%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', fontSize: '0.9rem' };
const joinBtn = { width: '35%', backgroundColor: '#fff', color: '#1a73e8', border: '1px solid #1a73e8', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.8rem' };
const containerStyle = { minHeight: '100vh', display: 'flex', flexDirection: 'column' };
const navStyle = { padding: '15px 30px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff' };
const logoutBtn = { background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '0.9rem' };
const mainLayout = { display: 'flex', flex: 1 };
const sidebarStyle = { padding: '20px', flexShrink: 0, backgroundColor: '#fff', boxSizing: 'border-box' };
const calendarWrapper = { flex: 3, padding: '20px', overflowY: 'visible' };
const schedulePanel = { flex: 2, padding: '20px', backgroundColor: '#fcfcfc', overflowY: 'auto', boxSizing: 'border-box' };
const statusCard = { padding: '12px', backgroundColor: '#f8f9fa', borderRadius: '15px', border: '1px solid #eee' };
const primaryBtn = { width: '100%', padding: '10px', backgroundColor: '#1a73e8', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' };
const googleInput = { flex: 1, padding: '8px', border: 'none', outline: 'none', background: 'transparent' };
const addBtn = { padding: '10px 15px', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' };
const taskItem = { display: 'flex', alignItems: 'center', backgroundColor: '#fff', borderRadius: '10px', marginBottom: '10px', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' };
const itemContentStyle = { color: '#3c4043', marginBottom: '3px' };
const itemMetaStyle = { fontSize: '0.75rem', color: '#80868b' };
const listContainer = { display: 'flex', flexDirection: 'column' };
const leaveBtn = { marginTop: '10px', background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '0.75rem', width: '100%', textDecoration: 'underline' };

export default Main;