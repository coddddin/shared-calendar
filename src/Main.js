import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { doc, setDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, getDoc, deleteDoc } from 'firebase/firestore';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';

// --- 날짜 포맷 함수 ---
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

  // 1. 내 정보 및 그룹 키 감시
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

  // 2. 그룹 멤버 리스트 감시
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

  // 3. 일정 실시간 감시 (전체 및 선택 날짜)
  useEffect(() => {
    const unsub = onSnapshot(doc(db, "users", targetUid), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const schedulesMap = data.schedules || {};
        setAllSchedules(schedulesMap); 

        const dateKey = formatDate(selectedDate);
        const rawList = schedulesMap[dateKey] || [];
        setDaySchedules(rawList.map(item => ({
          ...item,
          id: item.id || Math.random()
        })));
      } else {
        setAllSchedules({});
        setDaySchedules([]);
      }
    });
    return () => unsub();
  }, [selectedDate, targetUid]);

  // --- 일정 삭제 함수 ---
  const deleteSchedule = async (item) => {
    if (targetUid !== user.uid) return;
    if (!window.confirm("이 일정을 삭제하시겠습니까?")) return;

    const dateKey = formatDate(selectedDate);
    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, {
        [`schedules.${dateKey}`]: arrayRemove(item)
      });
    } catch (err) {
      console.error("삭제 실패:", err);
    }
  };

  // --- [정밀 수정] 그룹 나가기 (객체 매칭 최적화) ---
  const leaveGroup = async () => {
    if (!groupKey) return;
    if (!window.confirm("그룹을 나가시겠습니까? 2명 이하인 경우 그룹이 삭제됩니다.")) return;

    try {
      const groupRef = doc(db, "groups", groupKey);
      const groupSnap = await getDoc(groupRef);

      if (groupSnap.exists()) {
        const members = groupSnap.data().members || [];
        
        // 중요: DB에 저장된 내 객체를 정확히 찾음 (주소값이 아닌 데이터 값 매칭을 위해)
        const myInfoInGroup = members.find(m => m.uid === user.uid);

        // 1. 멤버가 나 포함 2명 이하라면 (내가 나가면 1명 이하)
        if (members.length <= 2) {
          const otherMember = members.find(m => m.uid !== user.uid);
          if (otherMember) {
            // 상대방 유저 정보의 myGroup 초기화
            await updateDoc(doc(db, "users", otherMember.uid), { myGroup: "" });
          }
          // 그룹 문서 자체를 삭제 (폭파)
          await deleteDoc(groupRef); 
        } 
        // 2. 3명 이상이라면 내 정보를 정확히 조준해서 제거
        else if (myInfoInGroup) {
          await updateDoc(groupRef, {
            members: arrayRemove(myInfoInGroup)
          });
        }
      }

      // 3. 내 유저 정보에서 그룹 키 제거
      await updateDoc(doc(db, "users", user.uid), { myGroup: "" });
      alert("그룹에서 퇴장했습니다.");
    } catch (err) {
      console.error("그룹 탈퇴 에러:", err);
      alert("탈퇴 처리 중 오류가 발생했습니다.");
    }
  };

  // --- 달력 하이라이트 점 렌더링 ---
  const renderTileContent = ({ date, view }) => {
    if (view === 'month') {
      const dateKey = formatDate(date);
      const hasSchedule = allSchedules[dateKey] && allSchedules[dateKey].length > 0;
      if (hasSchedule) {
        return (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '5px' }}>
            <div style={{ width: '8px', height: '8px', backgroundColor: color, borderRadius: '50%' }} />
          </div>
        );
      }
    }
    return null;
  };

  // 리사이징 로직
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

  return (
    <div style={containerStyle}>
      <style>{`
        body { font-size: 1.5rem !important; }
        .react-calendar { width: 100% !important; border: none !important; font-size: 1.2rem !important; }
        .react-calendar__tile { 
          min-height: 100px !important; 
          display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding-top: 15px !important;
        }
        .has-event { font-weight: bold; color: #1a73e8; }
        .resizer-bar { width: 8px; cursor: col-resize; background: #f0f0f0; transition: 0.2s; }
        .resizer-bar:hover { background: #1a73e8; }
        .member-btn { padding: 12px; border: 1px solid #eee; border-radius: 10px; cursor: pointer; text-align: left; transition: 0.2s; font-size: 1rem; margin-bottom: 5px; }
        .member-btn:hover { background-color: #f0f7ff; border-color: #1a73e8; }
        .delete-btn { opacity: 0; color: #ea4335; cursor: pointer; transition: 0.2s; padding: 5px; font-size: 1.2rem; }
        .task-card:hover .delete-btn { opacity: 1; }
      `}</style>

      <nav style={navStyle}>
        <div style={{fontWeight: 'bold', color: '#1a73e8', fontSize: '1.8rem'}}>Smart Scheduler</div>
        <button onClick={() => auth.signOut()} style={logoutBtn}>로그아웃</button>
      </nav>

      <div style={mainLayout}>
        <aside style={{ ...sidebarStyle, width: `${sidebarWidth}px` }}>
          {!groupKey ? (
            <div style={statusCard}>
              <div style={{marginBottom: '20px'}}>
                <p style={{fontSize: '0.9rem', color: '#666', marginBottom: '8px'}}>기존 그룹 참여</p>
                <div style={{display: 'flex', gap: '5px'}}>
                  <input style={miniInput} placeholder="KEY" value={inputKey} onChange={(e) => setInputKey(e.target.value)} />
                  <button onClick={joinGroup} style={joinBtn}>참여</button>
                </div>
              </div>
              <div style={{borderTop: '1px solid #eee', paddingTop: '15px'}}>
                <p style={{fontSize: '0.9rem', color: '#666', marginBottom: '8px'}}>새로운 그룹 만들기</p>
                <button onClick={generateGroupKey} style={primaryBtn}>그룹 키 발급</button>
              </div>
            </div>
          ) : (
            <div style={statusCard}>
              <div style={{fontWeight: 'bold', color: '#1a73e8', marginBottom: '15px'}}>👥 그룹 모드 ({groupKey})</div>
              <div style={{maxHeight: '300px', overflowY: 'auto'}}>
                {groupMembers.map(m => (
                  <div key={m.uid} className="member-btn" 
                    style={{ backgroundColor: targetUid === m.uid ? '#e8f0fe' : '#fff', borderColor: targetUid === m.uid ? '#1a73e8' : '#eee' }}
                    onClick={() => { setTargetUid(m.uid); setTargetName(m.uid === user.uid ? "나" : m.email); }}>
                    {m.email} {m.uid === user.uid && "(나)"}
                  </div>
                ))}
              </div>
              {/* 수정된 함수 연결 */}
              <button onClick={leaveGroup} style={leaveBtn}>그룹 나가기</button>
            </div>
          )}
          <div style={{marginTop: '20px'}}>
             <p style={{fontSize: '0.9rem', color: '#666', marginBottom: '8px'}}>테마 색상</p>
             <input type="color" value={color} onChange={(e) => setColor(e.target.value)} 
               style={{width: '100%', height: '40px', border: '1px solid #ddd', borderRadius: '8px', cursor: 'pointer'}} />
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

        <section style={schedulePanel}>
          <div style={{marginBottom: '20px'}}>
            <h2 style={{margin: '0', fontSize: '1.6rem'}}>{formatDate(selectedDate)}</h2>
            <p style={{color: '#1a73e8', fontWeight: 'bold', marginTop: '5px'}}>{targetName}의 일정</p>
          </div>
          <div style={{display: 'flex', gap: '10px', marginBottom: '30px'}}>
            <input 
              style={{...googleInput, borderBottom: `3px solid ${color}`}} 
              placeholder={targetUid === user.uid ? "일정을 입력하세요" : "조회 전용 모드입니다"} 
              disabled={targetUid !== user.uid}
              value={memo} onChange={(e) => setMemo(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && saveSchedule()}
            />
            {targetUid === user.uid && <button onClick={saveSchedule} style={{...addBtn, backgroundColor: color}}>저장</button>}
          </div>
          <div style={listContainer}>
            {daySchedules.length > 0 ? daySchedules.map((item) => (
              <div key={item.id} className="task-card" style={{...taskItem, borderLeft: `8px solid ${item.color}`}}>
                <div style={{flex: 1}}>
                  <div style={itemContentStyle}>{item.text}</div>
                  <div style={itemMetaStyle}><span>{item.writer}</span> • <span>{item.time}</span></div>
                </div>
                {targetUid === user.uid && (
                  <div className="delete-btn" onClick={() => deleteSchedule(item)}>🗑️</div>
                )}
              </div>
            )) : <div style={{textAlign: 'center', color: '#ccc', marginTop: '40px'}}>일정이 없습니다.</div>}
          </div>
        </section>
      </div>
    </div>
  );
};

// 스타일 변수들
const miniInput = { width: '60%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', fontSize: '0.9rem', textTransform: 'uppercase' };
const joinBtn = { width: '35%', backgroundColor: '#fff', color: '#1a73e8', border: '1px solid #1a73e8', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' };
const containerStyle = { height: '100vh', display: 'flex', flexDirection: 'column' };
const navStyle = { padding: '15px 30px', borderBottom: '1px solid #eee', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff' };
const logoutBtn = { background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '1rem' };
const mainLayout = { display: 'flex', flex: 1, overflow: 'hidden' };
const sidebarStyle = { padding: '25px', flexShrink: 0, backgroundColor: '#fff' };
const calendarWrapper = { flex: 3, padding: '30px', overflowY: 'auto' };
const schedulePanel = { flex: 2, padding: '30px', borderLeft: '1px solid #eee', backgroundColor: '#fcfcfc', minWidth: '400px', overflowY: 'auto' };
const statusCard = { padding: '15px', backgroundColor: '#f8f9fa', borderRadius: '15px', border: '1px solid #eee' };
const primaryBtn = { width: '100%', padding: '12px', backgroundColor: '#1a73e8', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' };
const googleInput = { flex: 1, padding: '12px', border: 'none', outline: 'none', fontSize: '1.3rem', background: 'transparent' };
const addBtn = { padding: '12px 20px', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' };
const taskItem = { display: 'flex', alignItems: 'center', padding: '15px', backgroundColor: '#fff', borderRadius: '12px', marginBottom: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' };
const itemContentStyle = { fontSize: '1.2rem', color: '#3c4043', marginBottom: '5px' };
const itemMetaStyle = { fontSize: '0.8rem', color: '#80868b' };
const listContainer = { display: 'flex', flexDirection: 'column' };
const leaveBtn = { marginTop: '15px', background: 'none', border: 'none', color: '#ea4335', cursor: 'pointer', fontSize: '0.8rem', width: '100%', textDecoration: 'underline' };

export default Main;