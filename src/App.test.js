import { act, render, screen } from '@testing-library/react';
import { onAuthStateChanged } from 'firebase/auth';
import App from './App';

jest.mock('./firebase', () => ({ auth: {} }));
jest.mock('firebase/auth', () => ({ onAuthStateChanged: jest.fn() }));
jest.mock('./Login', () => () => <div>로그인 화면</div>);
jest.mock('./Main', () => ({ user }) => <div>달력: {user.email}</div>);

let notifyAuth;
let unsubscribe;

beforeEach(() => {
  sessionStorage.clear();
  unsubscribe = jest.fn();
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuth = callback;
    return unsubscribe;
  });
});

test('인증 확인이 끝나기 전에는 로그인 화면을 노출하지 않는다', () => {
  render(<App />);
  expect(screen.queryByText('로그인 화면')).not.toBeInTheDocument();
  act(() => notifyAuth(null));
  expect(screen.getByText('로그인 화면')).toBeInTheDocument();
});

test('별도 세션 플래그 없이도 Firebase의 복원된 사용자를 표시한다', () => {
  render(<App />);
  act(() => notifyAuth({ uid: 'test-user', email: 'test@example.com' }));
  expect(screen.getByText('달력: test@example.com')).toBeInTheDocument();
  act(() => notifyAuth(null));
  expect(screen.getByText('로그인 화면')).toBeInTheDocument();
});

test('앱을 닫으면 인증 구독을 해제한다', () => {
  const { unmount } = render(<App />);
  unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
});
