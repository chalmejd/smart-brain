import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';

// The moving background needs a real canvas
jest.mock('particles-bg', () => () => null);

const user = { id: 7, name: 'Ann', email: 'ann@x.com', entries: '3', joined: '' };
const face = { left_col: 0.1, top_row: 0.2, right_col: 0.6, bottom_row: 0.7 };
const faces = (...boxes) => ({ outputs: [{ data: boxes.length ? { regions: boxes.map(b => ({ region_info: { bounding_box: b } })) } : {} }] });

const reply = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 400, json: () => Promise.resolve(body) });

// Answers each request by the end of its address. Detection is caught whether
// it goes to Clarifai or to the API.
let answers;
beforeEach(() => {
  answers = { signin: () => reply(user), detect: () => reply(faces(face)), image: () => reply('4') };
  global.fetch = jest.fn(url => {
    if (/clarifai|\/imageurl$/.test(url)) return answers.detect();
    return answers[url.split('/').pop()]();
  });
});

const signIn = async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText(/Ann, your entry count/);
};
const detect = async url => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: url } });
  await act(async () => { fireEvent.click(screen.getByText('Detect')); });
};
const box = () => document.querySelector('.bounding-box');
const calls = pattern => global.fetch.mock.calls.filter(([url]) => pattern.test(url)).length;

test('a wrong password shows a message', async () => {
  answers.signin = () => reply('Incorrect Username or Password', false);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Incorrect Username or Password')).toBeInTheDocument();
});

test('an unreachable server shows a message', async () => {
  answers.signin = () => Promise.reject(new Error('offline'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText(/could not reach the server/i)).toBeInTheDocument();
});

test('signing out goes to the sign in page', async () => {
  await signIn();
  fireEvent.click(screen.getByText('Sign Out'));
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
});

test('the face box is placed in percent, so it fits before the picture has loaded', async () => {
  await signIn();
  await detect('https://x/a.jpg');
  await waitFor(() => expect(box()).toHaveStyle({ left: '10%', top: '20%', right: '40%', bottom: '30%' }));
  expect(await screen.findByText('4')).toBeInTheDocument();
});

test('a picture without a face drops the old box and says so', async () => {
  await signIn();
  await detect('https://x/a.jpg');
  await waitFor(() => expect(box()).toBeInTheDocument());
  answers.detect = () => reply(faces());
  await detect('https://x/b.jpg');
  await waitFor(() => expect(box()).not.toBeInTheDocument());
  expect(screen.getByText(/no face found/i)).toBeInTheDocument();
});

test('a failed detection shows a message and is not counted', async () => {
  await signIn();
  answers.detect = () => reply('Unable to detect faces', false);
  await detect('https://x/a.jpg');
  expect(await screen.findByText(/could not check this picture/i)).toBeInTheDocument();
  expect(calls(/\/image$/)).toBe(0);
});

test('a slow answer for an earlier picture does not draw on the new one', async () => {
  await signIn();
  let finishFirst;
  answers.detect = () => new Promise(resolve => { finishFirst = () => resolve(reply(faces(face))); });
  await detect('https://x/a.jpg');
  answers.detect = () => reply(faces({ ...face, left_col: 0.3 }));
  await detect('https://x/b.jpg');
  await act(async () => { finishFirst(); });
  expect(box()).toHaveStyle({ left: '30%' });
});

test('the browser never talks to Clarifai itself', async () => {
  await signIn();
  await detect('https://x/a.jpg');
  expect(calls(/clarifai/)).toBe(0);
  expect(calls(/\/imageurl$/)).toBe(1);
});
