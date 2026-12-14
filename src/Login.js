import React, { useRef, useState } from 'react';
import { auth } from './firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  setPersistence, 
  browserSessionPersistence 
} from 'firebase/auth';
import { SchedulerBrand, SchedulerIcon } from './SchedulerIcon';
import './Scheduler.css';

const previewEvents = {
  2: { text: '자료 정리', kind: 'personal' },
  4: { text: '팀 회의', kind: 'work' },
  8: { text: '프로젝트 킥오프', kind: 'work' },
  10: { text: '스터디', kind: 'study' },
  12: { text: '저녁 약속', kind: 'personal' },
};

function LoginCalendarPreview() {
  return (
    <div className="login-calendar" aria-hidden="true">
      <div className="login-calendar-header">
        <span><SchedulerIcon name="calendar" />2026년 6월</span>
        <span className="login-calendar-arrows"><SchedulerIcon name="left" /><SchedulerIcon name="right" /></span>
      </div>
      <div className="login-calendar-grid">
        {['월', '화', '수', '목', '금', '토', '일'].map(day => <span key={day} className="login-calendar-weekday">{day}</span>)}
        {Array.from({ length: 14 }, (_, index) => {
          const day = index + 1;
          const event = previewEvents[day];
          return (
            <div className="login-calendar-day" key={day}>
              <span className={day === 10 ? 'preview-day-selected' : undefined}>{day}</span>
              {event && <span className={`login-calendar-event ${event.kind}`}>{event.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isRegister, setIsRegister] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  const handleAuth = async (e) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setIsSubmitting(true);
    setError('');
    try {
      await setPersistence(auth, browserSessionPersistence);

      if (isRegister) {
        // 가입 성공 시 Firebase 인증 상태 변경으로 바로 달력을 표시합니다.
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      const messages = {
        'auth/invalid-email': '올바른 이메일 주소를 입력해주세요.',
        'auth/invalid-credential': '이메일 또는 비밀번호를 확인해주세요.',
        'auth/user-not-found': '이메일 또는 비밀번호를 확인해주세요.',
        'auth/wrong-password': '이메일 또는 비밀번호를 확인해주세요.',
        'auth/email-already-in-use': '이미 가입된 이메일입니다. 로그인해주세요.',
        'auth/weak-password': '비밀번호는 6자 이상 입력해주세요.',
        'auth/too-many-requests': '요청이 많습니다. 잠시 후 다시 시도해주세요.',
        'auth/network-request-failed': '인터넷 연결을 확인한 후 다시 시도해주세요.',
        'auth/user-disabled': '사용이 중지된 계정입니다. 관리자에게 문의해주세요.',
      };
      setError(messages[err.code] || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <main className="scheduler-theme login-page" data-theme={localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'}>
      <div className="login-account">
        <SchedulerBrand />
        <div className="login-card">
          <h1>{isRegister ? '계정을 만들어볼까요?' : '다시 만나 반가워요'}</h1>
          <p className="login-intro">{isRegister ? '이메일로 가입하고 첫 일정을 추가해보세요.' : '로그인하고 오늘의 일정을 확인하세요.'}</p>
          <form onSubmit={handleAuth} className="login-form" aria-busy={isSubmitting}>
            <div>
              <label htmlFor="auth-email" className="field-label">이메일 주소</label>
              <input id="auth-email" className="field-control" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="example@email.com" value={email} onChange={e => setEmail(e.target.value)} disabled={isSubmitting} required />
            </div>
            <div>
              <label htmlFor="auth-password" className="field-label">비밀번호</label>
              <input id="auth-password" className="field-control" name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 6 : undefined} aria-describedby={isRegister ? 'password-help' : undefined} placeholder="비밀번호 입력" value={password} onChange={e => setPassword(e.target.value)} disabled={isSubmitting} required />
              {isRegister && <p id="password-help" className="schedule-note">6자 이상 입력해주세요. 가입 후 바로 달력으로 이동합니다.</p>}
            </div>
            {error && <p role="alert" className="login-error">{error}</p>}
            <button type="submit" className="primary-button login-submit" disabled={isSubmitting}>
              {isSubmitting ? '처리 중...' : isRegister ? '회원가입' : '로그인'}
              {!isSubmitting && <SchedulerIcon name="arrow" />}
            </button>
          </form>

          <button type="button" className="login-toggle" disabled={isSubmitting} onClick={() => { setIsRegister(!isRegister); setPassword(''); setError(''); }}>
            <span>{isRegister ? '이미 계정이 있으신가요?' : '신규 사용자이신가요?'}</span>{' '}
            <strong>{isRegister ? '로그인' : '회원가입'}</strong>
          </button>
        </div>
      </div>
      <div className="login-feature">
        <div className="login-feature-content">
          <h2>함께 보는 달력,<br />한결 쉬운 일정 관리</h2>
          <p>내 일정과 그룹 일정을 한 곳에서 확인하세요.</p>
          <LoginCalendarPreview />
        </div>
      </div>
    </main>
  );
};

export default Login;
