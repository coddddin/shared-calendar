import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { onSnapshot, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import Main from './Main';

jest.mock('./firebase', () => ({ auth: { signOut: jest.fn() }, db: {} }));
jest.mock('react-calendar', () => ({ value, onClickDay, tileContent }) => {
  const nextDay = new Date();
  nextDay.setDate(nextDay.getDate() + 1);
  return (
    <div data-testid="calendar">
      <span data-testid="selected-calendar-date">{value.toDateString()}</span>
      <button onClick={() => onClickDay(nextDay)}>내일 날짜 선택</button>
      {tileContent({ date: value, view: 'month' })}
    </div>
  );
});
jest.mock('firebase/firestore', () => ({
  doc: (_db, collection, id) => `${collection}/${id}`,
  setDoc: jest.fn(), updateDoc: jest.fn(), onSnapshot: jest.fn(), runTransaction: jest.fn(),
  arrayUnion: (...values) => ({ union: values }),
  arrayRemove: (...values) => ({ remove: values }),
}));

const user = { uid: 'owner', email: 'owner@example.com' };
const formatDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = new Date();
const dateKey = formatDate(today);
const tomorrow = new Date(today);
tomorrow.setDate(tomorrow.getDate() + 1);
const tomorrowKey = formatDate(tomorrow);
const original = { id: 'event-1', text: 'Original meeting', time: '09:00', writer: 'owner', color: '#1a73e8' };
const snapshot = data => ({ exists: () => data !== undefined, data: () => data });
let documents;
let transaction;

beforeEach(() => {
  jest.resetAllMocks();
  documents = {};
  window.alert = jest.fn();
  onSnapshot.mockImplementation((ref, callback) => {
    callback(snapshot(documents[ref]));
    return jest.fn();
  });
  transaction = {
    get: jest.fn(async ref => snapshot(documents[ref])),
    set: jest.fn(), update: jest.fn(), delete: jest.fn(),
  };
  runTransaction.mockImplementation(async (_db, callback) => callback(transaction));
});

afterEach(() => {
  jest.restoreAllMocks();
});

const startEditing = () => {
  fireEvent.click(screen.getByRole('button', { name: `${original.text} 수정` }));
  return screen.getByRole('textbox', { name: '일정 수정 내용' });
};

test('a new user can favorite a date before creating any schedules', async () => {
  render(<Main user={user} />);
  fireEvent.click(screen.getByRole('button', { name: '선택 날짜 즐겨찾기' }));
  await waitFor(() => expect(setDoc).toHaveBeenCalledWith(
    'users/owner', { highlights: { union: [dateKey] } }, { merge: true }
  ));
  expect(updateDoc).not.toHaveBeenCalled();
});

test('creating a group also creates the missing user document in the same transaction', async () => {
  render(<Main user={user} />);
  fireEvent.click(screen.getByRole('button', { name: /그룹.*만들기|그룹.*생성/ }));
  await waitFor(() => expect(transaction.set).toHaveBeenCalledTimes(2));
  const [groupRef, groupData] = transaction.set.mock.calls[0];
  expect(groupRef).toBe(`groups/${groupData.key}`);
  expect(groupData.members).toEqual([{ uid: 'owner', email: 'owner' }]);
  expect(transaction.set).toHaveBeenLastCalledWith('users/owner', { myGroup: groupData.key }, { merge: true });
  expect(setDoc).not.toHaveBeenCalled();
});

test('editing preserves concurrent additions and updates the event in one write', async () => {
  documents['users/owner'] = { schedules: { [dateKey]: [original] } };
  render(<Main user={user} />);
  const input = startEditing();
  expect(input).toHaveValue(original.text);
  fireEvent.change(input, { target: { value: 'Updated meeting' } });
  const concurrentEvent = { ...original, id: 'event-2', text: 'Added in another tab' };
  documents['users/owner'] = { schedules: { [dateKey]: [original, concurrentEvent] } };
  fireEvent.blur(input);
  expect(runTransaction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(() => expect(transaction.update).toHaveBeenCalledWith('users/owner', {
    [`schedules.${dateKey}`]: [{ ...original, text: 'Updated meeting' }, concurrentEvent],
  }));
  expect(transaction.update).toHaveBeenCalledTimes(1);
  expect(updateDoc).not.toHaveBeenCalled();
  expect(await screen.findByText('일정을 수정했습니다.')).toHaveAttribute('role', 'status');
});

test('an event deleted in another tab is not recreated by an old edit form', async () => {
  documents['users/owner'] = { schedules: { [dateKey]: [original] } };
  jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<Main user={user} />);
  const input = startEditing();
  fireEvent.change(input, { target: { value: 'Outdated edit' } });
  documents['users/owner'] = { schedules: { [dateKey]: [] } };
  fireEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/일정을 수정하지 못했습니다/);
  expect(input).toHaveValue('Outdated edit');
  expect(transaction.update).not.toHaveBeenCalled();
  expect(updateDoc).not.toHaveBeenCalled();
});

test('composition Enter does not save and both Escape and Cancel discard edits', () => {
  documents['users/owner'] = { schedules: { [dateKey]: [original] } };
  render(<Main user={user} />);
  let input = startEditing();
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: '한글 일정' } });
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 });
  expect(runTransaction).not.toHaveBeenCalled();
  expect(input).toHaveValue('한글 일정');
  fireEvent.compositionEnd(input);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input).not.toBeInTheDocument();

  input = startEditing();
  expect(input).toHaveValue(original.text);
  fireEvent.change(input, { target: { value: 'Discard this edit' } });
  fireEvent.click(screen.getByRole('button', { name: '취소' }));
  expect(input).not.toBeInTheDocument();
  expect(runTransaction).not.toHaveBeenCalled();
});

test('a pending edit submits once and a failed edit can be retried without retyping', async () => {
  documents['users/owner'] = { schedules: { [dateKey]: [original] } };
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let rejectSave;
  runTransaction.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectSave = reject; }));

  render(<Main user={user} />);
  const input = startEditing();
  fireEvent.change(input, { target: { value: 'Retry this edit' } });
  const save = screen.getByRole('button', { name: '저장' });
  fireEvent.click(save);
  expect(save).toBeDisabled();
  fireEvent.click(save);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(runTransaction).toHaveBeenCalledTimes(1);

  await act(async () => rejectSave(new Error('Write failed')));
  expect(screen.getByRole('alert')).toHaveTextContent(/일정을 수정하지 못했습니다/);
  expect(input).toHaveValue('Retry this edit');
  expect(save).toBeEnabled();
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(await screen.findByText('일정을 수정했습니다.')).toBeInTheDocument();
  expect(runTransaction).toHaveBeenCalledTimes(2);
  expect(transaction.update).toHaveBeenCalledWith('users/owner', {
    [`schedules.${dateKey}`]: [{ ...original, text: 'Retry this edit' }],
  });
});

test('adding a schedule ignores composition Enter and blocks another submit while saving', async () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(window, 'crypto');
  Object.defineProperty(window, 'crypto', {
    configurable: true, value: { randomUUID: () => 'new-event-id' },
  });
  try {
    let completeSave;
    setDoc.mockReturnValueOnce(new Promise(resolve => { completeSave = resolve; }));
    render(<Main user={user} />);
    const input = screen.getByRole('textbox', { name: '새 일정 내용' });
    const add = screen.getByRole('button', { name: '추가' });
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: '회의 준비' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 });
    expect(setDoc).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);

    fireEvent.click(add);
    expect(add).toBeDisabled();
    fireEvent.click(add);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc).toHaveBeenCalledWith('users/owner', {
      schedules: { [dateKey]: { union: [expect.objectContaining({ id: 'new-event-id', text: '회의 준비' })] } },
    }, { merge: true });

    await act(async () => completeSave());
    expect(input).toHaveValue('');
    expect(screen.getByText('일정을 추가했습니다.')).toBeInTheDocument();
  } finally {
    if (originalCrypto) Object.defineProperty(window, 'crypto', originalCrypto);
    else delete window.crypto;
  }
});

test('schedule loading and subscription errors are distinguishable from an empty calendar', async () => {
  const firstUnsubscribe = jest.fn();
  let reportError;
  onSnapshot.mockImplementationOnce((_ref, _onData, onError) => {
    reportError = onError;
    return firstUnsubscribe;
  });
  render(<Main user={user} />);
  expect(screen.getByRole('status')).toHaveTextContent('일정을 불러오는 중입니다.');
  expect(screen.queryByText('일정이 없습니다.')).not.toBeInTheDocument();

  act(() => reportError(new Error('Subscription failed')));
  expect(screen.getByRole('alert')).toHaveTextContent('일정을 불러오지 못했습니다.');
  expect(screen.queryByText('일정이 없습니다.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '일정 다시 시도' }));

  expect(await screen.findByText('일정이 없습니다.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(firstUnsubscribe).toHaveBeenCalledTimes(1);
});

test('the category filter applies to the chosen date, upcoming schedules and calendar tiles', () => {
  const work = { ...original, id: 'event-2', text: 'Work meeting', category: '업무' };
  const nextWork = { ...work, id: 'event-3', text: 'Work tomorrow' };
  const nextPersonal = { ...original, id: 'event-4', text: 'Dinner tomorrow', category: '개인' };
  documents['users/owner'] = { schedules: { [dateKey]: [original, work], [tomorrowKey]: [nextWork, nextPersonal] } };
  render(<Main user={user} />);
  const calendar = within(screen.getByTestId('calendar'));
  expect(calendar.getByText(original.text)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: `${original.text} 수정` })).toBeInTheDocument();
  expect(screen.getByText(nextPersonal.text)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('checkbox', { name: '업무' }));
  expect(screen.queryByText(original.text)).not.toBeInTheDocument();
  expect(screen.queryByText(nextPersonal.text)).not.toBeInTheDocument();
  expect(calendar.getByText(work.text)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: `${work.text} 수정` })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: '곧 다가올 일정' })).getByText(nextWork.text)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: new RegExp(nextWork.text) }));
  expect(calendar.getByTestId('selected-calendar-date')).toHaveTextContent(tomorrow.toDateString());
  expect(screen.getByRole('heading', { name: tomorrowKey })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: `${nextWork.text} 수정` })).toBeInTheDocument();
  expect(screen.queryByText(nextPersonal.text)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '필터 초기화' }));
  expect(screen.getByRole('button', { name: `${nextPersonal.text} 수정` })).toBeInTheDocument();
  expect(calendar.getByText(nextPersonal.text)).toBeInTheDocument();
});

test('date details can be collapsed, reopened and reopened by a date selection', () => {
  documents['users/owner'] = { schedules: { [dateKey]: [original] } };
  render(<Main user={user} />);
  const collapse = screen.getByRole('button', { name: '일정 상세 접기' });
  expect(collapse).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(collapse);
  const expand = screen.getByRole('button', { name: '일정 상세 열기' });
  expect(expand).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('textbox', { name: '새 일정 내용' })).not.toBeInTheDocument();

  fireEvent.click(expand);
  expect(screen.getByRole('textbox', { name: '새 일정 내용' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '일정 상세 접기' }));
  fireEvent.click(screen.getByRole('button', { name: '내일 날짜 선택' }));
  expect(screen.getByRole('button', { name: '일정 상세 접기' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('heading', { name: tomorrowKey })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '새 일정 내용' })).toBeInTheDocument();
});
