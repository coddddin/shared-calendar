import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createUserWithEmailAndPassword, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import Login from './Login';

jest.mock('./firebase', () => ({ auth: {} }));
jest.mock('firebase/auth', () => ({
  browserSessionPersistence: 'session',
  setPersistence: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  setPersistence.mockResolvedValue(undefined);
  signInWithEmailAndPassword.mockResolvedValue({});
  createUserWithEmailAndPassword.mockResolvedValue({});
});

function fillCredentials() {
  fireEvent.change(screen.getByLabelText('이메일 주소'), { target: { value: 'test@example.com' } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'password123' } });
}

test('로그인 요청 중 중복 제출을 막고 오류 후 다시 시도할 수 있다', async () => {
  let rejectLogin;
  signInWithEmailAndPassword.mockImplementation(() => new Promise((_resolve, reject) => { rejectLogin = reject; }));
  render(<Login />);
  fillCredentials();
  fireEvent.click(screen.getByRole('button', { name: '로그인', exact: true }));
  await waitFor(() => expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('button', { name: '처리 중...' })).toBeDisabled();
  fireEvent.submit(screen.getByLabelText('비밀번호').closest('form'));
  expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);
  rejectLogin({ code: 'auth/invalid-credential' });
  expect(await screen.findByRole('alert')).toHaveTextContent('이메일 또는 비밀번호를 확인해주세요.');
  expect(screen.getByRole('button', { name: '로그인', exact: true })).toBeEnabled();
});

test('가입 모드에서 계정을 생성하고 로그인 API를 중복 호출하지 않는다', async () => {
  render(<Login />);
  fireEvent.click(screen.getByRole('button', { name: '신규 사용자이신가요? 회원가입' }));
  fillCredentials();
  fireEvent.click(screen.getByRole('button', { name: '회원가입', exact: true }));
  await waitFor(() => expect(createUserWithEmailAndPassword).toHaveBeenCalledWith({}, 'test@example.com', 'password123'));
  expect(setPersistence).toHaveBeenCalledWith({}, 'session');
  expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
});
