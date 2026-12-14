import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from './firebase';
import { doc, setDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot, runTransaction } from 'firebase/firestore';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { SchedulerBrand, SchedulerIcon } from './SchedulerIcon';
import './Scheduler.css';

const formatDate = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getMonthStart = date => {
  const start = new Date(date);
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  return start;
};

const colors = ["#1a73e8", "#34a853", "#fbbc04", "#ea4335", "#a142f4"];
const categories = ["기본", "학업", "개인", "업무", "중요"];
const dayFormatter = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' });
const weekdayFormatter = new Intl.DateTimeFormat('ko-KR', { weekday: 'long' });
const navigationUnits = { month: ['달', '연도'], year: ['연도', '10년'], decade: ['10년', '100년'], century: ['100년'] };
const emptyMembers = [];
const emptyDraft = { text: '' };

const getScheduleKey = (item) => item.id != null
  ? `id:${item.id}`
  : JSON.stringify([item.text, item.time, item.writer, item.color, item.category]);

function useCalendarDocument(collection, id) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const matches = result?.id === id && result.attempt === attempt;
  const waiting = { id, attempt, status: id ? 'loading' : 'idle' };
  if (!matches) setResult(waiting);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const unsubscribe = onSnapshot(doc(db, collection, id), snapshot => {
      if (active) setResult({ id, attempt, status: 'ready', data: snapshot.exists() ? snapshot.data() : {} });
    }, error => {
      console.error(error);
      if (active) setResult({ id, attempt, status: 'error' });
    });
    return () => { active = false; unsubscribe(); };
  }, [collection, id, attempt]);

  return { ...(matches ? result : waiting), retry: () => setAttempt(value => value + 1) };
}

function LoadMessage({ status, loadingMessage, errorMessage, retryLabel, retry }) {
  if (status === 'loading') return <p role="status">{loadingMessage}</p>;
  if (status !== 'error') return null;
  return (
    <div className="load-error">
      <p role="alert">{errorMessage}</p>
      <button className="action-button" onClick={retry}>{retryLabel}</button>
    </div>
  );
}

const Main = ({ user }) => {
  // --- 상태 관리 ---
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') === 'dark'); 
  const [inputKey, setInputKey] = useState("");
  const [memberSelection, setMemberSelection] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [activeStartDate, setActiveStartDate] = useState(() => getMonthStart(selectedDate));
  const [calendarView, setCalendarView] = useState('month');
  const [memoDraft, setMemoDraft] = useState(emptyDraft);
  const [color, setColor] = useState("#1a73e8");
  const [sidebarWidth, setSidebarWidth] = useState(224);
  const [isResizing, setIsResizing] = useState(false);
  const [groupHighlights, setGroupHighlights] = useState({});
  const [highlightRetry, setHighlightRetry] = useState(0);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [editDrafts, setEditDrafts] = useState({});
  const [pendingWrites, setPendingWrites] = useState(() => new Set());
  const pendingWritesRef = useRef(new Set());
  const composingInputs = useRef(new WeakSet());
  const [writeFeedback, setWriteFeedback] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("기본");
  const [activeFilters, setActiveFilters] = useState([]);
  const [groupFeedback, setGroupFeedback] = useState(null);
  const [groupBusy, setGroupBusy] = useState(false);

  const myProfile = useCalendarDocument('users', user.uid);
  const groupKey = myProfile.data?.myGroup || '';
  const group = useCalendarDocument('groups', groupKey);
  const groupMembers = group.data?.members || emptyMembers;
  const selectedMember = memberSelection?.groupKey === groupKey
    ? groupMembers.find(member => member.uid === memberSelection.uid)
    : null;
  const targetUid = selectedMember?.uid || user.uid;
  const isOwnCalendar = targetUid === user.uid;
  const targetName = isOwnCalendar ? '내 캘린더' : `${selectedMember.email}의 캘린더`;
  const memberCalendar = useCalendarDocument('users', isOwnCalendar ? '' : targetUid);
  const calendar = isOwnCalendar ? myProfile : memberCalendar;
  const canEdit = isOwnCalendar && calendar.status === 'ready';
  const myHighlights = myProfile.data?.highlights || [];
  const dateKey = formatDate(selectedDate);
  const isToday = dateKey === formatDate(new Date());
  const accountName = user.email?.split('@')[0] || '내 계정';
  const isHighlighted = myHighlights.includes(dateKey);
  const addKey = JSON.stringify([user.uid, dateKey, 'add']);
  const isAdding = pendingWrites.has(addKey);
  const [navigationUnit, navigationJumpUnit] = navigationUnits[calendarView];

  // 테마 저장
  useEffect(() => { localStorage.setItem('theme', isDarkMode ? 'dark' : 'light'); }, [isDarkMode]);

  const schedules = calendar.data?.schedules || {};
  const getVisibleSchedules = key => (schedules[key] || [])
    .filter(item => activeFilters.length === 0 || activeFilters.includes(item.category || '기본'));
  const daySchedules = getVisibleSchedules(dateKey);
  const filteredSchedules = activeFilters.length > 0
    ? Object.keys(schedules).sort().flatMap(date => getVisibleSchedules(date).map(item => ({ date, item })))
    : [];

  const selectDate = date => {
    setSelectedDate(date);
    setActiveStartDate(getMonthStart(date));
    setCalendarView('month');
    setIsPanelOpen(true);
  };
  
  // 하이라이트 토글
  const toggleHighlight = async () => {
    try {
      await setDoc(doc(db, "users", user.uid), {
        highlights: isHighlighted ? arrayRemove(dateKey) : arrayUnion(dateKey)
      }, { merge: true });
    } catch (err) { 
        console.error("즐겨찾기 오류:", err);
        alert("즐겨찾기를 저장하지 못했습니다. 다시 시도해주세요.");
    }
  };

  // 그룹원 하이라이트 감시
  useEffect(() => {
    setGroupHighlights({});
    if (!groupKey || groupMembers.length === 0) return;
    let active = true;
    const unsubs = groupMembers.filter(member => member.uid !== user.uid).map(member =>
      onSnapshot(doc(db, 'users', member.uid), snapshot => {
        if (active) setGroupHighlights(prev => ({
          ...prev, [member.uid]: { groupKey, attempt: highlightRetry, dates: snapshot.exists() ? snapshot.data().highlights || [] : [] },
        }));
      }, error => {
        console.error(error);
        if (active) setGroupHighlights(prev => ({
          ...prev, [member.uid]: { groupKey, attempt: highlightRetry, error: true },
        }));
      })
    );
    return () => { active = false; unsubs.forEach(unsub => unsub()); };
  }, [groupKey, groupMembers, highlightRetry, user.uid]);

  const memberHighlights = groupMembers.map(member => groupHighlights[member.uid])
    .filter(value => value?.groupKey === groupKey && value.attempt === highlightRetry);

  // 리사이징 (PC 전용)
  useEffect(() => {
    const onResize = (e) => { if (isResizing) setSidebarWidth(Math.max(200, Math.min(e.clientX, 320))); };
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

  const getUpcomingSchedules = () => {
    const upcoming = [];
    for (let i = 0; i <= 3; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const key = formatDate(d);
      const list = getVisibleSchedules(key);
      if (list.length > 0) upcoming.push({ date: key, label: i === 0 ? "오늘" : i === 1 ? "내일" : `D-${i}`, items: list });
    }
    return upcoming;
  };
  const upcomingSchedules = getUpcomingSchedules();

  const performScheduleWrite = async (key, successMessage, errorMessage, write) => {
    if (pendingWritesRef.current.has(key)) return;
    pendingWritesRef.current.add(key);
    setPendingWrites(new Set(pendingWritesRef.current));
    setWriteFeedback(null);
    try {
      await write();
      setWriteFeedback({ message: successMessage, error: false });
    } catch (error) {
      console.error(error);
      setWriteFeedback({ message: errorMessage, error: true });
    } finally {
      pendingWritesRef.current.delete(key);
      setPendingWrites(new Set(pendingWritesRef.current));
    }
  };

  const saveSchedule = () => {
    if (!canEdit || !memoDraft.text.trim()) return;
    performScheduleWrite(addKey, '일정을 추가했습니다.', '일정을 저장하지 못했습니다. 다시 시도해주세요.', async () => {
      const schedule = {
        id: crypto.randomUUID(),
        text: memoDraft.text.trim(),
        color,
        category: selectedCategory,
        time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
        writer: user.email.split('@')[0],
      };
      await setDoc(doc(db, 'users', user.uid), { schedules: { [dateKey]: arrayUnion(schedule) } }, { merge: true });
      setMemoDraft(current => current === memoDraft ? emptyDraft : current);
    });
  };

  const deleteSchedule = (item, key) => {
    if (!canEdit || pendingWritesRef.current.has(key) || !window.confirm('삭제하시겠습니까?')) return;
    performScheduleWrite(key, '일정을 삭제했습니다.', '일정을 삭제하지 못했습니다. 다시 시도해주세요.', () =>
      updateDoc(doc(db, 'users', user.uid), { [`schedules.${dateKey}`]: arrayRemove(item) })
    );
  };

  const setEditDraft = (key, text) => setEditDrafts(current => ({ ...current, [key]: { text } }));
  const clearEditDraft = (key, draft) => setEditDrafts(current => {
    if (current[key] !== draft) return current;
    const next = { ...current };
    delete next[key];
    return next;
  });

  const updateSchedule = (oldItem, key, draft) => {
    const text = draft.text.trim();
    if (!canEdit || !text) return;
    performScheduleWrite(key, '일정을 수정했습니다.', '일정을 수정하지 못했습니다. 기존 내용을 확인하고 다시 시도해주세요.', async () => {
      const userRef = doc(db, 'users', user.uid);
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(userRef);
        const schedules = snapshot.exists() ? snapshot.data().schedules?.[dateKey] || [] : [];
        const index = schedules.findIndex(item => getScheduleKey(item) === getScheduleKey(oldItem));
        if (index === -1) throw new Error('이미 삭제된 일정입니다.');
        const updatedSchedules = schedules.map((item, itemIndex) => itemIndex === index ? { ...item, text } : item);
        transaction.update(userRef, { [`schedules.${dateKey}`]: updatedSchedules });
      });
      clearEditDraft(key, draft);
    });
  };

  const scheduleInputEvents = (save, cancel) => ({
    onCompositionStart: event => composingInputs.current.add(event.currentTarget),
    onCompositionEnd: event => composingInputs.current.delete(event.currentTarget),
    onKeyDown: event => {
      if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || composingInputs.current.has(event.currentTarget)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        save();
      } else if (event.key === 'Escape' && cancel) {
        event.preventDefault();
        cancel();
      }
    },
  });

  const generateGroupKey = async () => {
    if (groupBusy) return;
    setGroupBusy(true);
    setGroupFeedback(null);
    const newKey = Math.random().toString(36).substring(2, 8).toUpperCase();
    try {
      await runTransaction(db, async transaction => {
        const groupRef = doc(db, "groups", newKey);
        const userRef = doc(db, "users", user.uid);
        const groupSnap = await transaction.get(groupRef);
        const userSnap = await transaction.get(userRef);
        if (userSnap.exists() && userSnap.data().myGroup) throw new Error("현재 그룹에서 나간 후 새 그룹을 만들어주세요.");
        if (groupSnap.exists()) throw new Error("그룹 키가 중복되었습니다. 다시 시도해주세요.");
        transaction.set(groupRef, { key: newKey, members: [{ uid: user.uid, email: user.email.split('@')[0] }] });
        transaction.set(userRef, { myGroup: newKey }, { merge: true });
      });
      setGroupFeedback({ message: `그룹을 만들었습니다. 참여 키: ${newKey}`, error: false });
    } catch (err) { setGroupFeedback({ message: err.message, error: true }); }
    finally { setGroupBusy(false); }
  };

  const joinGroup = async () => {
    if (groupBusy) return;
    const key = inputKey.trim().toUpperCase();
    if (!key) return;
    setGroupBusy(true);
    setGroupFeedback(null);
    try {
      const groupRef = doc(db, "groups", key);
      await runTransaction(db, async transaction => {
        const userRef = doc(db, "users", user.uid);
        const groupSnap = await transaction.get(groupRef);
        const userSnap = await transaction.get(userRef);
        if (!groupSnap.exists()) throw new Error("없는 키입니다.");
        if (userSnap.exists() && userSnap.data().myGroup && userSnap.data().myGroup !== key) throw new Error("현재 그룹에서 나간 후 다른 그룹에 참여해주세요.");
        const members = groupSnap.data().members || [];
        if (!members.some(member => member.uid === user.uid)) {
          transaction.update(groupRef, { members: arrayUnion({ uid: user.uid, email: user.email.split('@')[0] }) });
        }
        transaction.set(userRef, { myGroup: key }, { merge: true });
      });
      setInputKey("");
      setGroupFeedback({ message: `그룹 ${key}에 참여했습니다.`, error: false });
    } catch (err) { setGroupFeedback({ message: err.message, error: true }); }
    finally { setGroupBusy(false); }
  };

  const leaveGroup = async () => {
    if (!groupKey || !window.confirm("그룹을 나가시겠습니까?")) return;
    try {
      const groupRef = doc(db, "groups", groupKey);
      await runTransaction(db, async transaction => {
        const userRef = doc(db, "users", user.uid);
        const groupSnap = await transaction.get(groupRef);
        const userSnap = await transaction.get(userRef);
        if (userSnap.exists() && userSnap.data().myGroup !== groupKey) throw new Error("그룹 정보가 변경되었습니다. 다시 확인해주세요.");
        if (groupSnap.exists()) {
          const members = groupSnap.data().members || [];
          const remainingMembers = members.filter(member => member.uid !== user.uid);
          if (remainingMembers.length === 0) transaction.delete(groupRef);
          else if (remainingMembers.length !== members.length) transaction.update(groupRef, { members: remainingMembers });
        }
        transaction.set(userRef, { myGroup: "" }, { merge: true });
      });
    } catch (err) { console.error(err); alert("그룹에서 나가지 못했습니다. 다시 시도해주세요."); }
  };

  return (
    <div className="scheduler-theme scheduler-app" data-theme={isDarkMode ? 'dark' : 'light'}>
      <nav className="app-nav" aria-label="주 메뉴">
        <SchedulerBrand />
        <div className="nav-actions">
          <button className="icon-button" aria-label={isDarkMode ? '밝은 테마로 변경' : '어두운 테마로 변경'} onClick={() => setIsDarkMode(!isDarkMode)}>
            <SchedulerIcon name={isDarkMode ? 'sun' : 'moon'} />
          </button>
          <div className="app-account" title={user.email}>
            <span className="account-avatar" aria-hidden="true">{accountName.slice(0, 1).toLocaleUpperCase()}</span>
            <span className="account-name">{accountName}</span>
          </div>
          <button className="logout-button" aria-label="로그아웃" onClick={() => auth.signOut()}>
            <SchedulerIcon name="logout" />
            <span>로그아웃</span>
          </button>
        </div>
      </nav>

      <div className={`main-wrapper${isPanelOpen ? '' : ' panel-closed'}`} style={{ '--sidebar-width': `${sidebarWidth}px` }}>
        <aside className="sidebar-area" aria-label="캘린더 설정">
          <section className="sidebar-section" aria-labelledby="my-calendars-heading">
            <h2 id="my-calendars-heading">캘린더</h2>
            <button className="member-button" aria-pressed={isOwnCalendar} onClick={() => setMemberSelection(null)}>
              <SchedulerIcon name="calendar" />
              <span>내 캘린더</span>
            </button>
          </section>

          <section className="sidebar-section" aria-labelledby="category-filters-heading">
            <h2 id="category-filters-heading"><SchedulerIcon name="filters" />카테고리 필터</h2>
            <div className="filter-options">
              {categories.map(cat => (
                <label className="filter-option" key={cat}>
                  <input
                    type="checkbox"
                    checked={activeFilters.includes(cat)}
                    onChange={() => setActiveFilters(current => current.includes(cat) ? current.filter(value => value !== cat) : [...current, cat])}
                  />
                  <span>{cat}</span>
                </label>
              ))}
            </div>

            {activeFilters.length > 0 && (
              <div className="filter-results">
                <div className="filter-results-heading">
                  {calendar.status === 'ready' && <p>필터 결과 ({filteredSchedules.length})</p>}
                  <button className="text-button" onClick={() => setActiveFilters([])}>필터 초기화</button>
                </div>
                <div className="filter-results-list">
                  {calendar.status === 'ready' && filteredSchedules.length === 0 && (
                    <p className="schedule-note">선택한 카테고리에 해당하는 일정이 없습니다.</p>
                  )}
                  {filteredSchedules.map(({ date, item }) => (
                    <button
                      key={JSON.stringify([date, getScheduleKey(item)])}
                      className="filter-result"
                      style={{ '--event-color': item.color }}
                      onClick={() => {
                        const [year, month, day] = date.split('-').map(Number);
                        selectDate(new Date(year, month - 1, day));
                      }}
                    >
                      <time dateTime={date}>{date}</time>
                      <span>{item.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="sidebar-section sidebar-group" aria-labelledby="group-heading">
            <h2 id="group-heading"><SchedulerIcon name="users" />공유 그룹</h2>
            {myProfile.status === 'ready' && !groupKey && (
              <div className="group-form">
                <p className="schedule-note">참여 키로 그룹에 들어가 일정을 함께 보세요.</p>
                <div className="group-join">
                  <input className="field-control" aria-label="그룹 참여 키" value={inputKey} onChange={e => setInputKey(e.target.value)} placeholder="참여 키 입력" />
                  <button className="action-button" onClick={joinGroup} disabled={groupBusy || !inputKey.trim()}>{groupBusy ? '처리 중…' : '참여'}</button>
                </div>
                <button className="group-create action-button" onClick={generateGroupKey} disabled={groupBusy}>
                  <SchedulerIcon name="plus" />{groupBusy ? '처리 중…' : '새 그룹 만들기'}
                </button>
              </div>
            )}
            {groupKey && (
              <>
                <div className="group-key"><span>참여 키</span><strong>{groupKey}</strong></div>
                <LoadMessage
                  status={group.status}
                  loadingMessage="그룹 정보를 불러오는 중입니다."
                  errorMessage="그룹 정보를 불러오지 못했습니다."
                  retryLabel="그룹 다시 시도"
                  retry={group.retry}
                />
                {group.status === 'ready' && groupMembers.length === 0 && <p className="schedule-note">그룹원이 없습니다.</p>}
                {groupMembers.filter(member => member.uid !== user.uid).map(member => (
                  <button
                    key={member.uid}
                    aria-pressed={targetUid === member.uid}
                    className="member-button"
                    onClick={() => setMemberSelection({ uid: member.uid, groupKey })}
                  >
                    <SchedulerIcon name="user" />
                    <span>{member.email}</span>
                  </button>
                ))}
                {memberHighlights.some(value => value.error) && (
                  <LoadMessage
                    status="error"
                    errorMessage="일부 그룹원의 즐겨찾기를 불러오지 못했습니다."
                    retryLabel="즐겨찾기 다시 시도"
                    retry={() => setHighlightRetry(attempt => attempt + 1)}
                  />
                )}
                <button className="text-button danger-button" onClick={leaveGroup}>그룹 나가기</button>
              </>
            )}
            {groupFeedback && <p role={groupFeedback.error ? 'alert' : 'status'} className={groupFeedback.error ? 'write-error' : 'write-success'}>{groupFeedback.message}</p>}
          </section>
        </aside>

        <div
          className={`resizer-bar${isResizing ? ' resizer-active' : ''}`}
          role="separator"
          aria-label="사이드바 너비 조절"
          aria-orientation="vertical"
          aria-valuemin={200}
          aria-valuemax={320}
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              setSidebarWidth(width => Math.max(200, Math.min(320, width + (e.key === 'ArrowRight' ? 10 : -10))));
            }
          }}
          onMouseDown={() => setIsResizing(true)}
        />

        <main className="calendar-area">
          <div className="calendar-toolbar">
            <h1>{targetName}</h1>
            <div className="calendar-actions">
              <button className="action-button" onClick={() => selectDate(new Date())}>오늘</button>
              <button className="action-button details-toggle" aria-expanded={isPanelOpen} aria-controls="schedule-panel" onClick={() => setIsPanelOpen(open => !open)}>
                <SchedulerIcon name="panel" />
                <span>일정 상세 {isPanelOpen ? '접기' : '열기'}</span>
              </button>
            </div>
          </div>
          <LoadMessage
            status={calendar.status}
            loadingMessage="일정을 불러오는 중입니다."
            errorMessage="일정을 불러오지 못했습니다."
            retryLabel="일정 다시 시도"
            retry={calendar.retry}
          />
          <Calendar
            locale="ko-KR"
            activeStartDate={activeStartDate}
            onActiveStartDateChange={({ activeStartDate: start }) => setActiveStartDate(start)}
            view={calendarView}
            onViewChange={({ view }) => setCalendarView(view)}
            onClickDay={selectDate}
            value={selectedDate}
            formatDay={(_locale, date) => date.getDate().toString()}
            prev2Label={<SchedulerIcon name="doubleLeft" />}
            prevLabel={<SchedulerIcon name="left" />}
            nextLabel={<SchedulerIcon name="right" />}
            next2Label={<SchedulerIcon name="doubleRight" />}
            prev2AriaLabel={navigationJumpUnit && `이전 ${navigationJumpUnit}`}
            prevAriaLabel={`이전 ${navigationUnit}`}
            nextAriaLabel={`다음 ${navigationUnit}`}
            next2AriaLabel={navigationJumpUnit && `다음 ${navigationJumpUnit}`}
            tileContent={({ date, view }) => {
              if (view !== 'month') return null;
              const tileDateKey = formatDate(date);
              const items = getVisibleSchedules(tileDateKey);
              const isMyStar = myHighlights.includes(tileDateKey);
              const isGroupStar = memberHighlights.some(value => value.dates?.includes(tileDateKey));
              return (
                <div className="calendar-tile-content">
                  {(isMyStar || isGroupStar) && (
                    <span className={`calendar-star${isMyStar ? ' is-own' : ''}`} aria-label={isMyStar ? '내 즐겨찾기' : '그룹원 즐겨찾기'} role="img">
                      <SchedulerIcon name="star" />
                    </span>
                  )}
                  {items.slice(0, 2).map(item => (
                    <div key={getScheduleKey(item)} className="calendar-item-tag" style={{ '--event-color': item.color }}>
                      {item.text}
                    </div>
                  ))}
                  {items.length > 2 && <span className="calendar-overflow">+{items.length - 2}개</span>}
                </div>
              );
            }}
          />
        </main>

        <section id="schedule-panel" className="schedule-panel" aria-labelledby="schedule-date" hidden={!isPanelOpen}>
          {isPanelOpen && (
            <>
              <div className="schedule-panel-header">
                <div>
                  <p className="panel-eyebrow">선택한 날짜</p>
                  <h2 id="schedule-date" aria-label={dateKey}><time dateTime={dateKey}>{dayFormatter.format(selectedDate)}</time></h2>
                  <p className="schedule-weekday">{weekdayFormatter.format(selectedDate)}{isToday && <span>오늘</span>}</p>
                </div>
                <button
                  className="icon-button favorite-button"
                  aria-label="선택 날짜 즐겨찾기"
                  aria-pressed={isHighlighted}
                  onClick={toggleHighlight}
                  disabled={myProfile.status !== 'ready'}
                >
                  <SchedulerIcon name="star" />
                </button>
              </div>

              {canEdit && (
                <div className="schedule-composer">
                  <label htmlFor="new-schedule" className="field-label">새 일정</label>
                  <input
                    id="new-schedule"
                    className="field-control"
                    aria-label="새 일정 내용"
                    aria-describedby="schedule-sharing-note"
                    placeholder="일정 이름을 입력하세요"
                    value={memoDraft.text}
                    onChange={event => setMemoDraft({ text: event.target.value })}
                    {...scheduleInputEvents(saveSchedule)}
                  />
                  <div className="composer-actions">
                    <select
                      className="field-control category-select"
                      aria-label="새 일정 카테고리"
                      value={selectedCategory}
                      onChange={event => setSelectedCategory(event.target.value)}
                    >
                      {categories.map(cat => <option key={cat}>{cat}</option>)}
                    </select>
                    <div className="schedule-colors" role="group" aria-label="일정 색상">
                      {colors.map(c => (
                        <button key={c} aria-label={`일정 색상 ${c}`} aria-pressed={color === c} className="color-dot" style={{ '--event-color': c }} onClick={() => setColor(c)} />
                      ))}
                    </div>
                    <button
                      className="primary-button schedule-add"
                      onClick={saveSchedule}
                      disabled={isAdding || !memoDraft.text.trim()}
                      aria-busy={isAdding}
                    >
                      추가
                    </button>
                  </div>
                  <p id="schedule-sharing-note" className="schedule-note">
                    {groupKey ? '같은 그룹의 구성원에게 일정이 공유됩니다.' : '그룹에 참여하면 구성원이 내 일정을 볼 수 있습니다.'}
                  </p>
                </div>
              )}

              {writeFeedback && (
                <p className={writeFeedback.error ? 'write-error' : 'write-success'} role={writeFeedback.error ? 'alert' : 'status'}>
                  {writeFeedback.message}
                </p>
              )}
              {calendar.status === 'ready' && (
                <>
                  <div className="day-schedules">
                    {daySchedules.length === 0 && (
                      <div className="day-empty">
                        <span className="empty-calendar-icon"><SchedulerIcon name="calendar" /></span>
                        <p className="schedule-note">
                          {schedules[dateKey]?.length ? '선택한 카테고리에 해당하는 일정이 없습니다.' : '일정이 없습니다.'}
                        </p>
                      </div>
                    )}
                    {daySchedules.map(item => {
                      const key = JSON.stringify([targetUid, dateKey, getScheduleKey(item)]);
                      const draft = editDrafts[key];
                      const isPending = pendingWrites.has(key);
                      const save = () => updateSchedule(item, key, draft);
                      const cancel = () => {
                        if (!pendingWritesRef.current.has(key)) clearEditDraft(key, draft);
                      };
                      return (
                        <div key={key} className="task-item" style={{ '--event-color': item.color }}>
                          {draft ? (
                            <>
                              <input
                                aria-label="일정 수정 내용"
                                className="field-control"
                                value={draft.text}
                                onChange={event => setEditDraft(key, event.target.value)}
                                {...scheduleInputEvents(save, cancel)}
                                autoFocus
                                readOnly={isPending}
                              />
                              <div className="task-actions">
                                <button className="action-button" disabled={isPending || !draft.text.trim()} aria-busy={isPending} onClick={save}>저장</button>
                                <button className="action-button" disabled={isPending} onClick={cancel}>취소</button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="task-title">{item.text}</div>
                              <div className="schedule-meta">
                                {item.writer && <span>작성자 {item.writer}</span>}
                                {item.writer && item.time && <span> · </span>}
                                {item.time && <span>작성 시각 {item.time}</span>}
                              </div>
                              {canEdit && (
                                <div className="task-actions">
                                  <button className="text-button" aria-label={`${item.text} 수정`} disabled={isPending} onClick={() => setEditDraft(key, item.text)}>수정</button>
                                  <button className="text-button danger-button" aria-label={`${item.text} 삭제`} disabled={isPending} aria-busy={isPending} onClick={() => deleteSchedule(item, key)}>삭제</button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <section className="upcoming-schedules" aria-labelledby="upcoming-schedules-heading">
                    <h3 id="upcoming-schedules-heading"><SchedulerIcon name="clock" />곧 다가올 일정</h3>
                    {upcomingSchedules.length === 0 && <p className="schedule-note">다가올 일정이 없습니다.</p>}
                    {upcomingSchedules.map(day => (
                      <div key={day.date} className="upcoming-day">
                        <p><span>{day.label}</span><time dateTime={day.date}>{day.date}</time></p>
                        {day.items.map(item => (
                          <div key={getScheduleKey(item)} className="upcoming-item" style={{ '--event-color': item.color }}>
                            <strong>{item.text}</strong>
                          </div>
                        ))}
                      </div>
                    ))}
                  </section>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default Main;
